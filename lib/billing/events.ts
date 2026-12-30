// What each Stripe event does. Everything is idempotent: the database refuses a second copy of any payment, refund
// or subscription, so a retried or duplicated event changes nothing. Subscriptions are re-read from Stripe on every
// event, so events arriving out of order still end in the right state.
//
// The Stripe account may be shared with David's other businesses. An event is ours only if it leads to one of our
// agreements, services (metadata service=<slug>), products or ledger entries; anything else is acknowledged and ignored.
import type { StripeCall, StripeObject } from './stripe.js';
import { parseStripe, type PaidOrder } from '../products/webhooks.js';

export interface Deps {
  /** supabase.rpc, unwrapped: throws on error so Stripe retries. */
  rpc: (fn: string, args: Record<string, unknown>) => Promise<any>;
  stripe: StripeCall;
  notify: (subject: string, body: string) => Promise<unknown>;
  fulfil: (order: PaidOrder, livemode: boolean) => Promise<string>;
  /** Name of a service we sell, for a Payment Link tagged with metadata service=<slug>. */
  serviceName: (slug: unknown) => string | null;
}

export const HANDLED = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
  'invoice.paid',
  'invoice.payment_failed',
  'charge.refunded',
  'charge.dispute.created',
  'charge.dispute.funds_withdrawn',
  'charge.dispute.funds_reinstated',
  'radar.early_fraud_warning.created',
] as const;

const day = (unix: number) => new Date(unix * 1000).toISOString().slice(0, 10);
const ts = (unix: unknown) => (typeof unix === 'number' ? new Date(unix * 1000).toISOString() : null);
const idOf = (v: unknown): string | null => (typeof v === 'string' ? v : ((v as StripeObject | null)?.id ?? null));
const major = (minor: unknown) => Math.round(Number(minor ?? 0)) / 100;
const UUID = /^[0-9a-f-]{36}$/i;

/** Recurring items only, as a monthly amount. */
export function monthlyAmount(sub: StripeObject): number {
  const perMonth = { day: 365 / 12, week: 52 / 12, month: 1, year: 1 / 12 } as Record<string, number>;
  const total = (sub.items?.data ?? []).reduce((sum: number, it: StripeObject) => {
    const r = it.price?.recurring;
    return r ? sum + (Number(it.price.unit_amount ?? 0) * Number(it.quantity ?? 1) * (perMonth[r.interval] ?? 0)) / Number(r.interval_count || 1) : sum;
  }, 0);
  return Math.round(total) / 100;
}

export function subscriptionRow(sub: StripeObject): Record<string, unknown> {
  const agreement = sub.metadata?.aiff_agreement;
  return {
    agreement_id: UUID.test(agreement ?? '') ? agreement : '',
    provider_ref: sub.id,
    customer_ref: idOf(sub.customer),
    livemode: Boolean(sub.livemode),
    status: sub.status,
    paused: Boolean(sub.pause_collection),
    monthly_amount: monthlyAmount(sub),
    currency: String(sub.currency ?? '').toUpperCase(),
    current_period_end: ts(sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end),
    // Newer API versions use cancel_at for "ends on a date", with the flag left false.
    cancel_at_period_end: Boolean(sub.cancel_at_period_end || sub.cancel_at),
    started_at: ts(sub.start_date),
    ended_at: ts(sub.ended_at),
  };
}

type Synced = { known: boolean; status?: string; previous?: string | null; service?: string | null };

/**
 * Saves a subscription's current state if it is ours: through an agreement, or because it was bought through a Payment
 * Link tagged with metadata service=<slug>. Stripe copies a link's metadata to the checkout session, not to the
 * subscription, so the session is looked up when needed. A tag on the subscription itself works too.
 */
async function syncSubscription(d: Deps, id: string): Promise<Synced> {
  const sub = await d.stripe('GET', `subscriptions/${id}`);
  const row = subscriptionRow(sub);
  let r = (await d.rpc('upsert_subscription', { p: row })) as Synced;
  if (!r.known && !row.agreement_id) {
    const ours = (slug: unknown) => (d.serviceName(slug) ? (slug as string) : null);
    const slug = ours(sub.metadata?.service) ?? ours((await d.stripe('GET', 'checkout/sessions', { subscription: id, limit: 1 })).data?.[0]?.metadata?.service);
    if (slug) {
      r = (await d.rpc('upsert_subscription', { p: { ...row, service_slug: slug } })) as Synced;
      // Fail, so that Stripe retries, rather than lose a paying customer.
      if (!r.known) throw new Error('payment-link subscription not saved: is migration 009 applied?');
    }
  }
  const started = r.status === 'active' || r.status === 'trialing';
  if (r.service && started && (!r.previous || r.previous === 'incomplete')) {
    await d.notify(`New subscriber: ${d.serviceName(r.service) ?? r.service}`, `${Number(row.monthly_amount).toFixed(2)} ${row.currency} a month${row.livemode ? '' : ' (TEST MODE)'}, bought through the Payment Link.\nSubscription: ${id}\nThe buyer’s details are in Stripe.\nNext: add them as a lead at stage “won” and confirm the scope in writing before starting work.`);
  }
  return r;
}

const invoiceSubscription = (inv: StripeObject) => idOf(inv.parent?.subscription_details?.subscription ?? inv.subscription);

/** Every id a payment may be in the ledger under: the payment itself, its checkout session, or its invoice. */
async function paymentRefs(d: Deps, paymentIntent: string): Promise<string[]> {
  const [sessions, invoices] = await Promise.all([
    d.stripe('GET', 'checkout/sessions', { payment_intent: paymentIntent, limit: 5 }),
    d.stripe('GET', 'invoice_payments', { payment: { type: 'payment_intent', payment_intent: paymentIntent }, limit: 5 }),
  ]);
  return [paymentIntent, ...(sessions.data ?? []).map((s: StripeObject) => s.id), ...(invoices.data ?? []).map((p: StripeObject) => idOf(p.invoice))].filter(Boolean) as string[];
}

/** Returns a short outcome for the event log. Throws to make Stripe retry. */
export async function handleStripeEvent(event: StripeObject, d: Deps): Promise<string> {
  const o = event.data?.object ?? {};
  const live = Boolean(event.livemode);
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const agreement = o.metadata?.aiff_agreement;
      if (UUID.test(agreement ?? '')) {
        if (o.mode === 'subscription') {
          const sub = idOf(o.subscription);
          return sub && (await syncSubscription(d, sub)).known ? 'subscription recorded' : 'ignored: unknown agreement';
        }
        if (o.payment_status !== 'paid') return 'waiting for payment';
        if (!(await d.rpc('complete_one_off', { p_agreement: agreement, p_livemode: live }))) return 'ignored: unknown agreement';
        const added = await d.rpc('record_stripe_revenue', { p_stream: 'service', p_ref: o.id, p_description: d.serviceName(o.metadata?.service) ?? 'Service', p_amount: major(o.amount_total), p_currency: String(o.currency).toUpperCase(), p_date: day(event.created), p_livemode: live });
        if (added) await d.notify('Payment received for a service', `A service agreement was paid: ${major(o.amount_total).toFixed(2)} ${String(o.currency).toUpperCase()}.\nAgreement: ${agreement}\nNext: send the intake (see docs/GROK-HANDOVER.md, Onboarding).`);
        return 'one-off service recorded';
      }
      if (o.mode === 'subscription') {
        const sub = idOf(o.subscription);
        return sub && (await syncSubscription(d, sub)).known ? 'subscription recorded' : 'ignored: not ours';
      }
      // A Payment Link for one of our services, tagged in Stripe with metadata service=<slug>.
      const name = o.mode === 'payment' ? d.serviceName(o.metadata?.service) : null;
      if (name) {
        if (o.payment_status !== 'paid') return 'waiting for payment';
        const added = await d.rpc('record_stripe_revenue', { p_stream: 'service', p_ref: o.id, p_description: name, p_amount: major(o.amount_total), p_currency: String(o.currency).toUpperCase(), p_date: day(event.created), p_livemode: live });
        if (added) await d.notify(`Payment received: ${name}`, 'Paid through a Payment Link. The buyer’s details are in Stripe. Add them as a lead at stage “won” and send the intake.');
        return 'payment link recorded';
      }
      const order = parseStripe({ type: 'checkout.session.completed', data: { object: o } });
      return order ? d.fulfil(order, live) : 'ignored: not ours';
    }
    case 'checkout.session.async_payment_failed':
      if (!UUID.test(o.metadata?.aiff_agreement ?? '')) return 'ignored: not ours';
      await d.notify('A service payment failed', `The bank payment for agreement ${o.metadata.aiff_agreement} did not go through. The customer can pay again from their agreement link.`);
      return 'notified';
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed': {
      const r = await syncSubscription(d, o.id);
      if (!r.known) return 'ignored: not ours';
      if (r.status === 'canceled' && r.previous !== 'canceled') await d.notify('A subscription has ended', `Subscription ${o.id} is cancelled. Close access and record the reason on the lead.`);
      return `subscription ${r.status}`;
    }
    case 'invoice.paid':
    case 'invoice.payment_failed': {
      const sub = invoiceSubscription(o);
      if (!sub || !(await syncSubscription(d, sub)).known) return 'ignored: not ours';
      const paid = event.type === 'invoice.paid';
      if (paid && Number(o.amount_paid) <= 0) return 'nothing paid';
      await d.rpc('mark_subscription_payment', { p_ref: sub, p_paid: paid });
      if (!paid) {
        await d.notify('A subscription payment failed', `Subscription ${sub}: attempt ${o.attempt_count ?? '?'} failed.${o.next_payment_attempt ? ` Stripe will retry on ${day(o.next_payment_attempt)}.` : ' Stripe has no further retry planned.'}`);
        return 'payment failure recorded';
      }
      // The onboarding fee is one-off work, so it never counts as subscription revenue.
      const oneOff = (o.lines?.data ?? []).filter((l: StripeObject) => !l.subscription && !l.parent?.subscription_item_details?.subscription).reduce((s: number, l: StripeObject) => s + Number(l.amount ?? 0), 0);
      const setup = Math.min(oneOff, Number(o.amount_paid));
      const base = { p_currency: String(o.currency).toUpperCase(), p_date: day(event.created), p_livemode: live };
      const added = await d.rpc('record_stripe_revenue', { ...base, p_stream: 'subscription', p_ref: o.id, p_description: 'AI Operations Retainer: monthly payment', p_amount: major(Number(o.amount_paid) - setup) });
      if (setup > 0) await d.rpc('record_stripe_revenue', { ...base, p_stream: 'service', p_ref: `${o.id}:onboarding`, p_description: 'AI Operations Retainer: onboarding fee', p_amount: major(setup) });
      if (added) await d.notify('Subscription payment received', `${major(o.amount_paid).toFixed(2)} ${base.p_currency} for subscription ${sub}.`);
      return 'payment recorded';
    }
    case 'charge.refunded': {
      const pi = idOf(o.payment_intent);
      if (!pi) return 'ignored: no payment intent';
      const ok = await d.rpc('record_stripe_adjustment', { p_refs: await paymentRefs(d, pi), p_ref: `refund:${o.id}`, p_kind: 'refund', p_amount: major(o.amount_refunded), p_date: day(event.created) });
      return ok ? 'refund recorded' : 'ignored: not ours';
    }
    case 'charge.dispute.created':
    case 'charge.dispute.funds_withdrawn':
    case 'charge.dispute.funds_reinstated': {
      const pi = idOf(o.payment_intent);
      if (!pi) return 'ignored: no payment intent';
      const refs = await paymentRefs(d, pi);
      if (event.type === 'charge.dispute.created') {
        if (!(await d.rpc('is_our_payment', { p_refs: refs }))) return 'ignored: not ours';
        await d.notify('A payment has been disputed', `Dispute ${o.id} (${o.reason ?? 'no reason given'}). Evidence is due${o.evidence_details?.due_by ? ` by ${day(o.evidence_details.due_by)}` : ' soon'}: respond in the Stripe dashboard.`);
        return 'notified';
      }
      const back = event.type === 'charge.dispute.funds_reinstated';
      const ok = await d.rpc('record_stripe_adjustment', { p_refs: refs, p_ref: `${back ? 'dispute-won' : 'dispute'}:${o.id}`, p_kind: back ? 'chargeback_reversed' : 'chargeback', p_amount: major(o.amount), p_date: day(event.created) });
      return ok ? 'dispute recorded' : 'ignored: not ours';
    }
    case 'radar.early_fraud_warning.created': {
      const pi = idOf(o.payment_intent);
      if (!pi || !(await d.rpc('is_our_payment', { p_refs: await paymentRefs(d, pi) }))) return 'ignored: not ours';
      await d.notify('Early fraud warning', `The card issuer flagged payment ${pi} as possible fraud. Review it in Stripe before doing more work.`);
      return 'notified';
    }
    default:
      return 'ignored: event type';
  }
}
