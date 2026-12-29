// POST /api/stripe-webhook/: subscriptions, one-off services, product orders, refunds and disputes.
// The signature is checked on the raw body before anything else. Each event id is handled once (stripe_events).
// Needs STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and migration 008 (009 for Payment Link subscriptions); without them it answers an error and Stripe retries.
// Turning the service_billing flag off stops NEW checkouts only: events for existing customers are always processed.
import { adminClient } from '../lib/newsletter/supabase.js';
import { env } from '../lib/newsletter/env.js';
import { notifyAdmin } from '../lib/newsletter/sendgrid.js';
import { HANDLED, handleStripeEvent } from '../lib/billing/events.js';
import { stripeCall, stripeLive, stripeReady } from '../lib/billing/stripe.js';
import { fulfilOrder } from '../lib/products/fulfil.js';
import { verifyStripe } from '../lib/products/webhooks.js';
import { serviceBySlug } from '../lib/services/catalog.js';

const reply = (status: number, body = '') => new Response(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request): Promise<Response> {
  if (!stripeReady()) return reply(503, 'not configured');
  const raw = await request.text();
  if (raw.length > 512_000) return reply(413);
  if (!verifyStripe(raw, request.headers.get('stripe-signature'), env('STRIPE_WEBHOOK_SECRET'))) return reply(400, 'bad signature');
  let event: Record<string, any>;
  try {
    event = JSON.parse(raw);
  } catch {
    return reply(400, 'bad json');
  }
  if (Boolean(event.livemode) !== stripeLive()) return reply(200, 'ignored: wrong mode');
  if (!(HANDLED as readonly string[]).includes(event.type)) return reply(200, 'ignored: event type');

  const supabase = adminClient();
  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) throw new Error(`${fn}: ${error.message}`);
    return data;
  };
  try {
    const claim = await rpc('claim_stripe_event', { p_id: event.id, p_type: event.type, p_livemode: Boolean(event.livemode) });
    if (claim === 'done') return reply(200, 'duplicate');
    if (claim === 'busy') return reply(409, 'in progress');
  } catch (err) {
    console.error('stripe-webhook: event log unavailable:', err instanceof Error ? err.message : err);
    return reply(503);
  }
  try {
    const outcome = await handleStripeEvent(event, {
      rpc,
      stripe: stripeCall,
      // A failed notification must not make Stripe replay a payment that is already recorded.
      notify: (s, b) => notifyAdmin(s, b).catch((e) => console.error('stripe-webhook: notification failed:', e instanceof Error ? e.message : e)),
      fulfil: (order, live) => fulfilOrder(supabase, order, live),
      serviceName: (slug) => serviceBySlug(slug)?.name ?? null,
    });
    await rpc('finish_stripe_event', { p_id: event.id, p_ok: true, p_outcome: outcome });
    return reply(200, outcome);
  } catch (err) {
    const why = err instanceof Error ? err.message : 'failed';
    console.error(`stripe-webhook ${event.type} failed:`, why);
    await rpc('finish_stripe_event', { p_id: event.id, p_ok: false, p_outcome: why }).catch(() => {});
    return reply(500);
  }
}
