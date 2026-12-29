// Billing, CRM and dashboard rules, run against the real migrations. All names, ids and amounts are fake test data.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { checkoutParams, loadTerms, snapshot, termsApproved, agreementLinkOk, agreementUrl, type Agreement, type ServiceTerms } from '../lib/billing/agreement.ts';
import { agreementPage } from '../api/agreement.ts';
import { handleStripeEvent, monthlyAmount, type Deps } from '../lib/billing/events.ts';
import { encodeForm } from '../lib/billing/stripe.ts';
import { commercialMarkdown } from '../lib/ops/summary.mjs';
import { migratedDb } from './helpers/pg.ts';

let h: Awaited<ReturnType<typeof migratedDb>>;
before(async () => { h = await migratedDb(); }, { timeout: 120_000 });
after(() => h.db.close());

const NOW = Math.floor(Date.now() / 1000);
const TERMS: ServiceTerms = { version: 'test-1', status: 'approved', approvedBy: 'Owner', approvedDate: '2027-01-01', intro: 'Intro.', sections: [{ heading: 'H', paragraphs: ['P'] }] };

/** A pretend Stripe: whatever is in `state` is what the API returns. */
function fakeStripe() {
  const state = { subs: {} as Record<string, any>, sessions: {} as Record<string, string>, subSessions: {} as Record<string, any>, invoices: {} as Record<string, string> };
  const notes: string[] = [];
  const orders: any[] = [];
  const d: Deps = {
    rpc: (f, a) => h.rpc(f, a),
    stripe: async (_m, path, params: any) => {
      if (path.startsWith('subscriptions/')) return state.subs[path.slice(14)] ?? Promise.reject(new Error('no such subscription'));
      if (path === 'checkout/sessions' && params.subscription) return { data: state.subSessions[params.subscription] ? [state.subSessions[params.subscription]] : [] };
      if (path === 'checkout/sessions') return { data: state.sessions[params.payment_intent] ? [{ id: state.sessions[params.payment_intent] }] : [] };
      if (path === 'invoice_payments') return { data: state.invoices[params.payment.payment_intent] ? [{ invoice: state.invoices[params.payment.payment_intent] }] : [] };
      throw new Error(`unexpected ${path}`);
    },
    notify: async (s) => void notes.push(s),
    fulfil: async (o) => (orders.push(o), 'delivered'),
    serviceName: (s) => (({ 'ai-operations-audit': 'AI Operations Audit', 'ai-operations-retainer': 'AI Operations Retainer' }) as Record<string, string>)[String(s)] ?? null,
  };
  return { state, notes, orders, d };
}
const ev = (type: string, object: any, livemode = true) => ({ id: `evt_${Math.random()}`, type, livemode, created: NOW, data: { object } });
const sub = (id: string, agreement: string, over: any = {}) => ({
  id, customer: 'cus_1', livemode: true, status: 'active', currency: 'gbp', metadata: { aiff_agreement: agreement }, start_date: NOW,
  items: { data: [{ quantity: 1, current_period_end: NOW + 2_600_000, price: { unit_amount: 30000, recurring: { interval: 'month', interval_count: 1 } } }] }, ...over,
});
async function newAgreement(billing: 'monthly' | 'one_off', amount: number, fee = 0): Promise<{ id: string; lead: string }> {
  const lead = (await h.one(`insert into leads (name, email, consent_basis) values ('Test', $1, 'inbound_enquiry') returning id`, [`t${Math.random()}@example.test`])).id;
  const id = (await h.one(`insert into service_agreements (lead_id, service_slug, billing, amount, onboarding_fee, scope, support_allowance) values ($1, 'x', $2, $3, $4, $5, 'TEST allowance') returning id`, [lead, billing, amount, fee, 'A test scope that is long enough to pass the check.'])).id;
  return { id, lead };
}
const accept = async (id: string) => { await h.rpc('send_agreement', { p_id: id, p_days: 14 }); assert.equal(await h.rpc('accept_agreement', { p_id: id, p_name: 'T', p_terms: 'test-1', p_snapshot: { a: 1 } }), true); };
const dash = () => h.rpc('commercial_dashboard');

test('no acceptance without an open offer; the offer and the acceptance then can’t change', async () => {
  const { id } = await newAgreement('monthly', 300);
  assert.equal(await h.rpc('accept_agreement', { p_id: id, p_name: 'T', p_terms: 'v', p_snapshot: {} }), false); // still a draft
  await accept(id);
  await assert.rejects(h.db.query(`update service_agreements set amount = 1 where id = $1`, [id]), /has been sent/);
  await assert.rejects(h.db.query(`update service_agreements set accepted_name = 'X' where id = $1`, [id]), /acceptance record/);
  const expired = await newAgreement('monthly', 300);
  await h.rpc('send_agreement', { p_id: expired.id, p_days: 1 });
  await h.db.query(`update service_agreements set expires_at = now() - interval '1 minute' where id = $1`, [expired.id]);
  assert.equal(await h.rpc('accept_agreement', { p_id: expired.id, p_name: 'T', p_terms: 'v', p_snapshot: {} }), false);
  await assert.rejects(h.db.query(`insert into service_agreements (lead_id, service_slug, billing, amount, scope) select id, 'x', 'monthly', 300, repeat('x', 50) from leads limit 1`), /agreements_monthly_allowance/);
});

test('subscription life: start, renewal, duplicate, failed payment, recovery, refund, cancellation', async () => {
  const { id, lead } = await newAgreement('monthly', 300, 200);
  await accept(id);
  const { state, notes, d } = fakeStripe();
  const before = await dash();
  state.subs.sub_1 = sub('sub_1', id);
  // The invoice arrives BEFORE the checkout event: it must still be recorded.
  const inv = (n: number, lines: any[]) => ({ id: `in_${n}`, currency: 'gbp', amount_paid: lines.reduce((s, l) => s + l.amount, 0), parent: { subscription_details: { subscription: 'sub_1' } }, lines: { data: lines } });
  const monthly = { amount: 30000, parent: { subscription_item_details: { subscription: 'sub_1' } } };
  const first = ev('invoice.paid', inv(1, [monthly, { amount: 20000, parent: { invoice_item_details: {} } }]));
  assert.equal(await handleStripeEvent(first, d), 'payment recorded');
  assert.equal(await handleStripeEvent(first, d), 'payment recorded'); // replayed: nothing is added twice
  assert.equal(await handleStripeEvent(ev('checkout.session.completed', { id: 'cs_1', mode: 'subscription', payment_status: 'paid', subscription: 'sub_1', metadata: { aiff_agreement: id } }), d), 'subscription recorded');
  let r = await dash();
  assert.equal(r.mrr.active - before.mrr.active, 300); // the £200 onboarding fee is not MRR
  assert.equal(r.confirmed_revenue.subscription.all_time, 300);
  assert.equal(r.confirmed_revenue.service.all_time, 200);
  assert.equal((await h.one(`select stage from leads where id = $1`, [lead])).stage, 'won');
  assert.equal((await h.one(`select status from service_agreements where id = $1`, [id])).status, 'active');

  await handleStripeEvent(ev('invoice.paid', inv(2, [monthly])), d);
  assert.equal((await dash()).confirmed_revenue.subscription.all_time, 600);
  assert.equal((await dash()).mrr.active, r.mrr.active); // a renewal is revenue, not new MRR

  state.subs.sub_1 = sub('sub_1', id, { status: 'past_due' });
  await handleStripeEvent(ev('invoice.payment_failed', { ...inv(3, [monthly]), amount_paid: 0, attempt_count: 1 }), d);
  r = await dash();
  assert.deepEqual([r.mrr.active, r.mrr.at_risk_past_due], [before.mrr.active, 300]);
  state.subs.sub_1 = sub('sub_1', id);
  await handleStripeEvent(ev('invoice.paid', inv(3, [monthly])), d);
  assert.equal((await dash()).mrr.at_risk_past_due, 0);

  state.invoices.pi_2 = 'in_2';
  const refund = (n: number) => ev('charge.refunded', { id: 'ch_2', payment_intent: 'pi_2', amount_refunded: n });
  await handleStripeEvent(refund(10000), d);
  await handleStripeEvent(refund(25000), d); // a second partial refund: Stripe sends the running total
  assert.equal((await dash()).refunds_and_chargebacks.refunds_all_time, 250);
  state.invoices.pi_3 = 'in_3';
  await handleStripeEvent(ev('charge.dispute.funds_withdrawn', { id: 'dp_1', payment_intent: 'pi_3', amount: 30000 }), d);
  assert.equal((await dash()).refunds_and_chargebacks.chargebacks_all_time, 300);
  await handleStripeEvent(ev('charge.dispute.funds_reinstated', { id: 'dp_1', payment_intent: 'pi_3', amount: 30000 }), d);
  assert.equal((await dash()).refunds_and_chargebacks.chargebacks_all_time, 0);

  state.subs.sub_1 = sub('sub_1', id, { cancel_at: NOW + 1000 });
  await handleStripeEvent(ev('customer.subscription.updated', { id: 'sub_1' }), d);
  assert.equal((await dash()).mrr.cancelling_at_period_end, 300);
  state.subs.sub_1 = sub('sub_1', id, { status: 'canceled', ended_at: NOW });
  await handleStripeEvent(ev('customer.subscription.deleted', { id: 'sub_1' }), d);
  r = await dash();
  assert.deepEqual([r.mrr.active, r.mrr.new_30d, r.mrr.lost_30d], [before.mrr.active, 300, 300]);
  assert.equal((await h.one(`select status from service_agreements where id = $1`, [id])).status, 'ended');
  assert.ok(notes.includes('A subscription payment failed') && notes.includes('A subscription has ended'));
});

test('MRR never counts trials, unpaid, 100%-discounted, paused or test-mode subscriptions', async () => {
  const { state, d } = fakeStripe();
  const base = (await dash()).mrr.active;
  const start = async (sid: string, over: any, invoice?: any, live = true) => {
    const { id } = await newAgreement('monthly', 300);
    await accept(id);
    state.subs[sid] = sub(sid, id, { livemode: live, ...over });
    await handleStripeEvent(ev('customer.subscription.created', { id: sid }, live), d);
    if (invoice != null) await handleStripeEvent(ev('invoice.paid', { id: `in_${sid}`, currency: 'gbp', amount_paid: invoice, parent: { subscription_details: { subscription: sid } } }, live), d);
  };
  await start('sub_trial', { status: 'trialing' }, 0);
  await start('sub_unpaid', { status: 'incomplete' });
  await start('sub_free', {}, 0);
  await start('sub_paused', { pause_collection: { behavior: 'void' } }, 30000);
  const ledger = (await h.one(`select count(*)::int c from revenue_entries`)).c;
  await start('sub_test', {}, 30000, false);
  assert.equal((await dash()).mrr.active, base);
  assert.equal((await h.one(`select count(*)::int c from revenue_entries`)).c, ledger); // test money never reaches the ledger
});

test('events from other businesses on the same Stripe account are ignored', async () => {
  const { state, orders, d } = fakeStripe();
  state.subs.sub_other = { ...sub('sub_other', ''), metadata: {} };
  assert.match(await handleStripeEvent(ev('customer.subscription.created', { id: 'sub_other' }), d), /ignored/);
  assert.match(await handleStripeEvent(ev('invoice.paid', { id: 'in_o', amount_paid: 5000, currency: 'gbp', subscription: 'sub_other' }), d), /ignored/);
  assert.match(await handleStripeEvent(ev('checkout.session.completed', { id: 'cs_o', mode: 'payment', payment_status: 'paid', amount_total: 999, currency: 'gbp', metadata: {} }), d), /ignored/);
  assert.match(await handleStripeEvent(ev('charge.refunded', { id: 'ch_o', payment_intent: 'pi_o', amount_refunded: 999 }), d), /ignored/);
  assert.match(await handleStripeEvent(ev('charge.dispute.created', { id: 'dp_o', payment_intent: 'pi_o' }), d), /ignored/);
  assert.equal(orders.length, 0);
});

test('one-off services: agreements and tagged payment links are recorded once, only when paid', async () => {
  const { d } = fakeStripe();
  const { id } = await newAgreement('one_off', 1250);
  await accept(id);
  const was = (await dash()).confirmed_revenue.service?.all_time ?? 0;
  const s = { id: 'cs_b', mode: 'payment', payment_status: 'unpaid', amount_total: 125000, currency: 'gbp', metadata: { aiff_agreement: id, service: 'ai-workflow-build' } };
  assert.equal(await handleStripeEvent(ev('checkout.session.completed', s), d), 'waiting for payment');
  await handleStripeEvent(ev('checkout.session.async_payment_succeeded', { ...s, payment_status: 'paid' }), d);
  await handleStripeEvent(ev('checkout.session.async_payment_succeeded', { ...s, payment_status: 'paid' }), d);
  await handleStripeEvent(ev('checkout.session.completed', { id: 'cs_l', mode: 'payment', payment_status: 'paid', amount_total: 24900, currency: 'gbp', metadata: { service: 'ai-operations-audit' } }), d);
  const r = await dash();
  assert.equal(r.confirmed_revenue.service.all_time - was, 1499);
});

test('retainer bought through the Payment Link: recorded and emailed once, whichever event comes first', async () => {
  const { state, notes, d } = fakeStripe();
  const was = await dash();
  const revenue = (r: any) => r.confirmed_revenue.subscription?.all_time ?? 0;
  const session = (sid: string) => ({ id: `cs_${sid}`, mode: 'subscription', payment_status: 'paid', subscription: sid, metadata: { service: 'ai-operations-retainer' } });
  const invoice = (sid: string, n = 1) => ({ id: `in_${sid}_${n}`, currency: 'gbp', amount_paid: 30000, parent: { subscription_details: { subscription: sid } } });
  const joined = () => notes.filter((n) => n === 'New subscriber: AI Operations Retainer').length;

  state.subs.sub_l1 = sub('sub_l1', '', { metadata: {}, status: 'incomplete' });
  state.subSessions.sub_l1 = session('sub_l1');
  assert.equal(await handleStripeEvent(ev('customer.subscription.created', { id: 'sub_l1' }), d), 'subscription incomplete');
  assert.equal(joined(), 0); // not paid yet
  state.subs.sub_l1 = sub('sub_l1', '', { metadata: {} });
  assert.equal(await handleStripeEvent(ev('invoice.paid', invoice('sub_l1')), d), 'payment recorded');
  assert.equal(await handleStripeEvent(ev('checkout.session.completed', session('sub_l1')), d), 'subscription recorded');
  await handleStripeEvent(ev('invoice.paid', invoice('sub_l1')), d); // replayed
  await handleStripeEvent(ev('invoice.paid', invoice('sub_l1', 2)), d); // renewal
  assert.equal(joined(), 1);
  assert.equal(notes.filter((n) => n === 'Subscription payment received').length, 2);
  let r = await dash();
  assert.deepEqual([r.mrr.active - was.mrr.active, revenue(r) - revenue(was)], [300, 600]);
  assert.deepEqual(await h.one(`select agreement_id, service_slug from subscriptions where provider_ref = 'sub_l1'`), { agreement_id: null, service_slug: 'ai-operations-retainer' });

  // Tagged by hand on the subscription itself, for a sale made before the link was tagged.
  state.subs.sub_l2 = sub('sub_l2', '', { metadata: { service: 'ai-operations-retainer' } });
  assert.equal(await handleStripeEvent(ev('customer.subscription.updated', { id: 'sub_l2' }), d), 'subscription active');
  assert.equal(joined(), 2);

  // Another business's tag, and a missing migration: the first is ignored, the second fails so that Stripe retries.
  state.subs.sub_l3 = sub('sub_l3', '', { metadata: { service: 'somebody-else' } });
  assert.match(await handleStripeEvent(ev('checkout.session.completed', { ...session('sub_l3'), metadata: {} }), d), /ignored/);
  state.subs.sub_l4 = sub('sub_l4', '', { metadata: { service: 'ai-operations-retainer' } });
  await assert.rejects(handleStripeEvent(ev('customer.subscription.created', { id: 'sub_l4' }), { ...d, rpc: async () => ({ known: false }) }), /migration 009/);

  for (const sid of ['sub_l1', 'sub_l2']) {
    state.subs[sid] = { ...state.subs[sid], status: 'canceled', ended_at: NOW };
    await handleStripeEvent(ev('customer.subscription.deleted', { id: sid }), d);
  }
  r = await dash();
  assert.equal(r.mrr.active, was.mrr.active);
  assert.equal(notes.filter((n) => n === 'A subscription has ended').length, 2);
});

test('each Stripe event is claimed once; a failure can be retried', async () => {
  const a = { p_id: 'evt_x', p_type: 't', p_livemode: true };
  assert.equal(await h.rpc('claim_stripe_event', a), 'go');
  assert.equal(await h.rpc('claim_stripe_event', a), 'busy');
  await h.rpc('finish_stripe_event', { p_id: 'evt_x', p_ok: false, p_outcome: 'boom' });
  assert.equal(await h.rpc('claim_stripe_event', a), 'go');
  await h.rpc('finish_stripe_event', { p_id: 'evt_x', p_ok: true, p_outcome: 'ok' });
  assert.equal(await h.rpc('claim_stripe_event', a), 'done');
});

test('CRM: lawful basis, suppression, lost reasons, merging enquiries and erasure', async () => {
  const ins = (cols: string, vals: string) => h.one(`insert into leads (name, ${cols}) values ('L', ${vals}) returning id`);
  await assert.rejects(ins('email, business_type, consent_basis, consent_evidence', `'s@example.test', 'sole_trader', 'corporate_b2b', 'website'`), /leads_b2b_is_corporate/);
  await assert.rejects(ins('stage', `'lost'`), /leads_lost_needs_reason/);
  const cold = await ins('email', `'cold@example.test'`);
  const out = (id: string) => h.db.query(`insert into lead_events (lead_id, kind, direction, summary) values ($1, 'email', 'outbound', 'hello')`, [id]);
  await assert.rejects(out(cold.id), /no lawful basis/);
  const corp = await ins('email, business_type, consent_basis, consent_evidence', `'info@corp.example', 'limited_company', 'corporate_b2b', 'Published on their website'`);
  await out(corp.id);
  await h.db.exec(`insert into contact_suppressions (address, reason) values ('@corp.example', 'opt_out')`);
  await assert.rejects(out(corp.id), /opted out/);
  assert.match((await h.one(`select outreach from v_leads where id = $1`, [corp.id])).outreach, /suppressed/);

  const p = { name: 'Jo', email: 'Jo@Example.test', source: 'website:/services/consultation/', service_slug: 'ai-operations-retainer', qualification: { budget: 'monthly' } };
  const a = await h.rpc('capture_lead', { p });
  assert.equal(await h.rpc('capture_lead', { p: { ...p, qualification: { outcome: 'x' } } }), a); // same person, same open lead
  assert.deepEqual((await h.one(`select qualification from leads where id = $1`, [a])).qualification, { budget: 'monthly', outcome: 'x' });
  assert.equal(await h.rpc('erase_lead', { p_lead: a }), 'deleted');
  const { lead } = await newAgreement('one_off', 249);
  assert.equal(await h.rpc('erase_lead', { p_lead: lead }), 'anonymised');
  assert.equal((await h.one(`select email from leads where id = $1`, [lead])).email, null);
});

test('affiliate links and sponsor prices need evidence before they can go live', async () => {
  await assert.rejects(h.db.query(`update affiliate_programmes set link_enabled = true where slug = 'kit'`), /programmes_enabled_needs_approval/);
  await h.db.query(`update affiliate_programmes set approval_status = 'approved', approved_url = 'https://example.com/?ref=test', last_verified_on = current_date, link_enabled = true where slug = 'kit'`);
  await assert.rejects(h.db.query(`insert into sponsorship_packages (slug, name, description, price, availability) values ('slot', 'S', 'D', 100, 'available')`), /packages_available_needs_evidence/);
});

test('the dashboard keeps confirmed, pending and forecast apart, and says when data is missing', async () => {
  await h.db.exec(`insert into revenue_entries (date, stream, description, gross, status) values (current_date, 'affiliate', 'TEST', 40, 'expected'), (current_date, 'other', 'TEST', 10, 'paid')`);
  await h.db.exec(`insert into leads (name, stage, estimated_value, value_basis) values ('P', 'proposal', 5000, 'one_off'), ('Q', 'qualified', 300, 'monthly')`);
  const r = await dash();
  assert.equal(r.confirmed_revenue.affiliate, undefined);
  assert.equal(r.pending_not_counted.affiliate_expected, 40);
  assert.ok(r.pipeline_forecast_not_revenue.open_one_off >= 5000 && r.target.active_mrr === r.mrr.active);
  assert.match(r.search_console.unavailable, /No Search Console data/);
  const md = commercialMarkdown(r, '2026-W52');
  assert.match(md, /Search Console: unavailable/);
  assert.ok(!/undefined|NaN|null/.test(md), md);
});

test('terms gate: drafts and unfinished terms can’t be accepted or charged', () => {
  assert.equal(termsApproved(TERMS), true);
  assert.equal(termsApproved({ ...TERMS, status: 'draft' }), false);
  assert.equal(termsApproved({ ...TERMS, approvedBy: '' }), false);
  assert.equal(termsApproved({ ...TERMS, sections: [{ heading: 'Refunds', paragraphs: ['[OWNER TO DECIDE]'] }] }), false);
  const repo = loadTerms()!;
  if (repo.status !== 'approved') assert.equal(termsApproved(repo), false);
});

const AG: Agreement = { id: '6f1c2b3a-1111-4222-8333-944455556666', service_slug: 's', billing: 'monthly', amount: 300, onboarding_fee: 150.1, currency: 'GBP', scope: '<b>Scope</b>', excluded: null, support_allowance: 'A', status: 'sent', expires_at: '2027-02-01T00:00:00Z', accepted_at: null, checkout_session_id: null, lead_name: 'Jo "x"', lead_email: 'jo@example.test', lead_company: null, customer_ref: null, subscription_status: null };

test('checkout: exact amounts in pence, monthly recurring plus a one-off fee, nothing hard-coded', () => {
  const p = checkoutParams(AG, 'AI Operations Retainer') as any;
  assert.equal(p.mode, 'subscription');
  assert.deepEqual(p.line_items.map((l: any) => [l.price_data.unit_amount, l.price_data.recurring?.interval]), [[30000, 'month'], [15010, undefined]]);
  assert.equal(p.subscription_data.metadata.aiff_agreement, AG.id);
  assert.ok(!('payment_method_types' in p) && !('automatic_tax' in p));
  const one = checkoutParams({ ...AG, billing: 'one_off', onboarding_fee: 0 }, 'X') as any;
  assert.equal(one.mode, 'payment');
  assert.equal(one.payment_intent_data.metadata.aiff_agreement, AG.id);
  assert.deepEqual(encodeForm({ a: { b: [{ c: 1 }] }, d: undefined }), ['a%5Bb%5D%5B0%5D%5Bc%5D=1']);
  assert.equal(monthlyAmount({ items: { data: [{ quantity: 1, price: { unit_amount: 360000, recurring: { interval: 'year', interval_count: 1 } } }] } }), 300);
});

test('agreement page: signed link, escaped text, terms and total shown before the button', () => {
  const sig = new URL(agreementUrl(AG.id)).searchParams.get('t')!;
  assert.ok(agreementLinkOk(AG.id, sig));
  assert.ok(!agreementLinkOk(AG.id, 'x'.repeat(32)));
  const html = agreementPage(AG, sig, 'Service', TERMS, true);
  assert.ok(html.includes('&lt;b&gt;Scope') && !html.includes('<b>Scope'));
  assert.ok(html.indexOf('Service terms (version test-1)') < html.indexOf('Accept and continue'));
  assert.ok(html.includes('First payment: £450.10'));
  assert.ok(!agreementPage(AG, sig, 'Service', null, false).includes('type="submit"'));
  assert.equal(snapshot(AG, TERMS).terms.version, 'test-1');
});
