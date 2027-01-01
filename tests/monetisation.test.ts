import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newConfirmToken, hashToken, sign, verify, downloadUrl, verifyDownload, preferencesUrl, CONFIRM_TTL_DAYS } from '../lib/newsletter/tokens.ts';
import { planSubscribe, planConfirm, cleanPrefs } from '../lib/newsletter/optin.ts';
import { resolveGo, clickPage, type Affiliate } from '../lib/affiliates/registry.ts';
import { validateRegistry, slugsUsed, runAffiliates } from '../scripts/checks/affiliates.mjs';
import { toConversions, parseCsv } from '../scripts/affiliates/import-conversions.mjs';
import { apply, fetchList } from '../scripts/newsletter/sync-suppressions.mjs';
import { maskEmail } from '../api/preferences.ts';
import { confirmPage } from '../api/confirm.ts';

const KEY = 'test-key-not-secret';

test('confirm token lifecycle: random, stored hashed, 7-day expiry, single use, then invalid', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const a = newConfirmToken(now);
  const b = newConfirmToken(now);
  assert.notEqual(a.token, b.token);
  assert.equal(a.hash, hashToken(a.token));
  assert.notEqual(a.hash, a.token);
  assert.equal(new Date(a.expiresAt).getTime() - now.getTime(), CONFIRM_TTL_DAYS * 86_400_000);
  const row = { id: 'x', status: 'pending' as const, welcome_sent: false, confirm_token_hash: a.hash, confirm_expires_at: a.expiresAt };
  assert.deepEqual(planConfirm(row, now), { ok: true, firstTime: true });
  assert.deepEqual(planConfirm(row, new Date(now.getTime() + 8 * 86_400_000)), { ok: false, reason: 'expired' });
  // After use the row is active with no token: the same link no longer works.
  assert.deepEqual(planConfirm({ ...row, status: 'active', confirm_token_hash: null }, now), { ok: false, reason: 'invalid' });
  assert.deepEqual(planConfirm(null, now), { ok: false, reason: 'invalid' });
  assert.deepEqual(planConfirm({ ...row, welcome_sent: true }, now), { ok: true, firstTime: false });
});

test('re-subscribing is idempotent and never needs or leaks anything', () => {
  assert.deepEqual(planSubscribe(null, true), { action: 'pending', sendConfirm: true });
  assert.deepEqual(planSubscribe({ id: 'x', status: 'active' }, true), { action: 'noop' });
  assert.deepEqual(planSubscribe({ id: 'x', status: 'pending' }, true), { action: 'pending', sendConfirm: true });
  for (const status of ['unsubscribed', 'bounced', 'complained', 'suppressed'] as const) assert.equal(planSubscribe({ id: 'x', status }, true).action, 'pending');
  assert.deepEqual(planSubscribe({ id: 'x', status: 'unsubscribed' }, false), { action: 'active-now' });
});

test('signed links: preferences and expiring downloads', () => {
  const id = '6f1c2b3a-1111-4222-8333-944455556666';
  assert.ok(verify('prefs', id, sign('prefs', id, KEY), KEY));
  assert.ok(!verify('prefs', id, sign('prefs', id, 'other'), KEY));
  assert.ok(!verify('dl', id, sign('prefs', id, KEY), KEY)); // purposes don't mix
  assert.match(preferencesUrl(id, KEY), /\/preferences\/\?s=6f1c.*&t=[\w-]{32}$/);
  const now = new Date('2026-12-17T12:00:00Z');
  const q = new URL(downloadUrl('starter-kit', id, now, 7, KEY)).searchParams;
  assert.deepEqual(verifyDownload(q, now, KEY), { magnet: 'starter-kit', subscriberId: id });
  assert.equal(verifyDownload(q, new Date(now.getTime() + 8 * 86_400_000), KEY), null);
  q.set('m', 'other-kit');
  assert.equal(verifyDownload(q, now, KEY), null);
});

test('preferences accept only known booleans; emails are masked', () => {
  assert.deepEqual(cleanPrefs({ weekly: true, digest: 'yes', offers: true, admin: true }), { weekly: true, digest: false, offers: true });
  assert.deepEqual(cleanPrefs(null), { weekly: false, digest: false, offers: false });
  assert.equal(maskEmail('jane@example.com'), 'j•••@example.com');
  assert.ok(confirmPage('abc"><script>').includes('abc&quot;&gt;&lt;script&gt;'));
});

const AFF: Affiliate[] = [
  { slug: 'tool-a', name: 'A', destinationUrl: 'https://a.example/?ref=1', programme: 'P', network: 'N', status: 'active', addedDate: '2026-12-17', disclosureRequired: true },
  { slug: 'tool-b', name: 'B', destinationUrl: 'https://b.example/', programme: 'P', network: 'N', status: 'paused', addedDate: '2026-12-17', disclosureRequired: true, fallbackPath: '/tools/tool-b/' },
];

test('/go/: registry decides, never the URL; paused and unknown are safe', () => {
  assert.deepEqual(resolveGo('tool-a', AFF), { location: 'https://a.example/?ref=1', count: true, affiliate: AFF[0] });
  assert.equal(resolveGo('tool-b', AFF).location, '/tools/tool-b/');
  assert.equal(resolveGo('tool-b', AFF).count, false);
  for (const bad of ['nope', 'https://evil.example', '//evil.example', '../admin', '']) assert.deepEqual(resolveGo(bad, AFF), { location: '/', count: false });
  assert.equal(clickPage('https://aifounderfiles.com/tools/x/?utm=1', 'aifounderfiles.com'), '/tools/x/');
  assert.equal(clickPage('https://elsewhere.example/a', 'aifounderfiles.com'), '');
  assert.equal(clickPage(null, 'aifounderfiles.com'), '');
});

test('affiliate registry and usage checks', () => {
  assert.deepEqual(validateRegistry(AFF), []);
  assert.ok(validateRegistry([{ ...AFF[0], destinationUrl: 'http://x' }]).some((p: string) => /https/.test(p)));
  assert.ok(validateRegistry([AFF[0], AFF[0]]).some((p: string) => /duplicate/.test(p)));
  assert.ok(validateRegistry([{ ...AFF[0], disclosureRequired: false }]).some((p: string) => /disclosure/.test(p)));
  const item = { collection: 'blog', slug: 'p', public: true, data: {}, body: 'Try <AffiliateLink slug="tool-a">A</AffiliateLink> or [B](/go/tool-b/) or [C](/go/tool-c/).' };
  assert.deepEqual(slugsUsed(item).sort(), ['tool-a', 'tool-b', 'tool-c']);
  const problems = runAffiliates(AFF, [item]);
  assert.equal(problems.length, 2); // tool-b paused, tool-c unknown
});

test('conversion import: copies a network report exactly, rejects bad rows', () => {
  const rows = toConversions('date,slug,orders,revenue,currency,note\n2026-12-01,tool-a,2,"40.50",gbp,"from ""dash"""\n', 'Network X');
  assert.deepEqual(rows, [{ date: '2026-12-01', slug: 'tool-a', programme: 'Network X', orders: 2, revenue: 40.5, currency: 'GBP', source: 'network-report', note: 'from "dash"' }]);
  assert.throws(() => toConversions('date,slug,orders,revenue,currency\n01/12/2026,a,1,1,GBP\n', 'X'), /YYYY-MM-DD/);
  assert.throws(() => toConversions('date,slug,orders,revenue\n', 'X'), /currency/);
  assert.equal(parseCsv('a,b\r\n1,2\r\n').length, 2);
});

test('suppression sync: batches of 500, counts what changed, reads paged lists', async () => {
  const calls: number[] = [];
  const n = await apply(Array.from({ length: 1200 }, (_, i) => `u${i}@example.test`), 'bounced', async (emails: string[]) => (calls.push(emails.length), 1));
  assert.deepEqual(calls, [500, 500, 200]);
  assert.equal(n, 3);
  const pages = [Array.from({ length: 500 }, (_, i) => ({ email: `A${i}@x.test` })), [{ email: 'Z@x.test' }]];
  const r = await fetchList('suppression/bounces', { key: 'k', fetchImpl: (async () => new Response(JSON.stringify(pages.shift()))) as unknown as typeof fetch });
  assert.equal(r.emails!.length, 501);
  assert.equal(r.emails![500], 'z@x.test');
  const denied = await fetchList('suppression/bounces', { key: 'k', fetchImpl: (async () => new Response('', { status: 403 })) as unknown as typeof fetch });
  assert.deepEqual(denied, { emails: null, error: 'no read access (403)' });
});


import { checkEnquiry } from '../lib/ops/enquiry.ts';
import { ENQUIRY_TIERS, OFFERED_TIERS, SERVICES, SERVICE_TIERS, formatPrice, serviceAction, tierPrice } from '../src/lib/services.ts';
import { present, THRESHOLDS } from '../lib/ops/public-metrics.ts';
import { verifyStripe, verifyLemonSqueezy, parseStripe, parseLemonSqueezy } from '../lib/products/webhooks.ts';
import { productBySlug } from '../lib/products/catalog.ts';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('enquiries: honeypot and too-fast posts are spam; fields are capped', () => {
  const now = 1_000_000_000;
  const ok = { type: 'sponsorship', name: 'Jane', email: 'Jane@Example.com', company: '', message: 'We would like to sponsor the newsletter.', started: now - 10_000 };
  assert.deepEqual(checkEnquiry(ok, now), { ok: true, value: { type: 'sponsorship', name: 'Jane', email: 'jane@example.com', company: null, message: ok.message } });
  assert.deepEqual(checkEnquiry({ ...ok, website: 'x' }, now), { ok: false, spam: true });
  assert.deepEqual(checkEnquiry({ ...ok, started: now - 1000 }, now), { ok: false, spam: true });
  assert.deepEqual(checkEnquiry({ ...ok, started: undefined }, now), { ok: false, spam: true });
  assert.equal((checkEnquiry({ ...ok, message: 'short' }, now) as { error: string }).error.includes('20'), true);
  assert.equal(checkEnquiry({ ...ok, type: 'admin' }, now).ok && (checkEnquiry({ ...ok, type: 'admin' }, now) as { value: { type: string } }).value.type, 'general');
});

test('enquiries: a known service tier heads the message; unknown ones are ignored', () => {
  const now = 1_000_000_000;
  const base = { type: 'general', name: 'Jane', email: 'jane@example.com', message: 'I would like to know more.', started: now - 10_000 };
  const r = checkEnquiry({ ...base, service: 'ai-workflow-build' }, now);
  assert.ok(r.ok);
  assert.equal(r.service, 'AI Workflow Build');
  assert.equal(r.value.message, 'Service: AI Workflow Build\n\nI would like to know more.');
  assert.ok(!('service' in r.value)); // the row is inserted as is, and the table has no such column
  const unknown = checkEnquiry({ ...base, service: 'free-money' }, now);
  assert.ok(unknown.ok && unknown.service === undefined && unknown.value.message === base.message);
});

test('services: the Audit and Build are on sale, the Retainer is for Build customers, and no button goes straight to checkout', () => {
  assert.equal(SERVICES.currency, 'GBP');
  assert.deepEqual(SERVICE_TIERS.map((t) => formatPrice(t.price)), ['£99', '£249', '£1,250', '£5,000', '£300']);
  assert.deepEqual(SERVICE_TIERS.filter((t) => t.recommended).map((t) => t.slug), ['ai-workflow-build']);
  for (const t of SERVICE_TIERS) assert.doesNotThrow(() => serviceAction(t));
  assert.deepEqual(serviceAction({ slug: 'x', checkoutUrl: '' }), { href: '/services/consultation/?service=x', label: 'Ask about this' });
  assert.equal(SERVICES.directCheckout, false); // everything is paid for after scope and terms
  assert.deepEqual(OFFERED_TIERS.map((t) => t.slug), ['ai-operations-audit', 'ai-workflow-build']);
  assert.deepEqual(ENQUIRY_TIERS.map((t) => t.slug), ['ai-operations-audit', 'ai-workflow-build', 'ai-operations-retainer']);
  assert.deepEqual(SERVICE_TIERS.filter((t) => t.offer).map((t) => [t.slug, t.offer]), [['ai-marketing-teardown', 'withdrawn'], ['full-ai-operations-partnership', 'withdrawn'], ['ai-operations-retainer', 'after-build']]);
  for (const t of SERVICE_TIERS) assert.equal(serviceAction(t).label, 'Ask about this');
  assert.equal(tierPrice(SERVICE_TIERS[4]), '£300/month');
  assert.deepEqual(serviceAction({ slug: 'x', checkoutUrl: 'https://pay.example/x' }, true), { href: 'https://pay.example/x', label: 'Book this' });
  assert.throws(() => serviceAction({ slug: 'x', checkoutUrl: 'http://pay.example/x' }));
});

test('public metrics: exact above the threshold, "early" below, never padded', () => {
  assert.deepEqual(present(99, THRESHOLDS.subscribers, '2026-12-17'), { early: true, asOf: '2026-12-17' });
  assert.deepEqual(present(100, THRESHOLDS.subscribers, '2026-12-17'), { value: 100, asOf: '2026-12-17' });
  assert.deepEqual(present(null, 100, '2026-12-17'), { unavailable: true });
});

test('webhook signatures: Stripe (with tolerance) and Lemon Squeezy', () => {
  const body = JSON.stringify({ type: 'checkout.session.completed' });
  const t = 1_700_000_000;
  const sig = createHmac('sha256', 'whsec').update(`${t}.${body}`).digest('hex');
  assert.ok(verifyStripe(body, `t=${t},v1=${sig}`, 'whsec', t * 1000));
  assert.ok(!verifyStripe(body, `t=${t},v1=${sig}`, 'whsec', (t + 600) * 1000)); // replayed too late
  assert.ok(!verifyStripe(body + ' ', `t=${t},v1=${sig}`, 'whsec', t * 1000));
  assert.ok(!verifyStripe(body, null, 'whsec'));
  assert.ok(!verifyStripe(body, `t=${t},v1=${sig}`, '', t * 1000));
  const ls = createHmac('sha256', 'lsk').update(body).digest('hex');
  assert.ok(verifyLemonSqueezy(body, ls, 'lsk'));
  assert.ok(!verifyLemonSqueezy(body, ls, 'other'));
});

test('webhook parsing: only paid orders with a product, amounts in major units', () => {
  const stripe = { type: 'checkout.session.completed', data: { object: { id: 'cs_1', payment_status: 'paid', amount_total: 1900, currency: 'gbp', metadata: { product: 'starter-kit' }, customer_details: { email: 'A@B.test' } } } };
  assert.deepEqual(parseStripe(stripe), { provider: 'stripe', providerRef: 'cs_1', productSlug: 'starter-kit', email: 'a@b.test', amount: 19, currency: 'GBP' });
  assert.equal(parseStripe({ ...stripe, data: { object: { ...stripe.data.object, payment_status: 'unpaid' } } }), null);
  assert.equal(parseStripe({ ...stripe, type: 'charge.refunded' }), null);
  const lemon = { meta: { event_name: 'order_created', custom_data: { product: 'starter-kit' } }, data: { id: '42', attributes: { status: 'paid', total: 1900, currency: 'GBP', user_email: 'a@b.test' } } };
  assert.deepEqual(parseLemonSqueezy(lemon), { provider: 'lemonsqueezy', providerRef: '42', productSlug: 'starter-kit', email: 'a@b.test', amount: 19, currency: 'GBP' });
  assert.equal(parseLemonSqueezy({ ...lemon, meta: { ...lemon.meta, custom_data: { product: '../x' } } }), null);
});

test('product catalog reads frontmatter and refuses odd slugs', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiff-prod-'));
  fs.writeFileSync(path.join(dir, 'kit.md'), '---\ntitle: Kit\nstatus: on-sale\ndeliveryFile: kit/kit.pdf\n---\n');
  assert.deepEqual(productBySlug('kit', dir), { slug: 'kit', title: 'Kit', status: 'on-sale', deliveryFile: 'kit/kit.pdf' });
  assert.equal(productBySlug('../kit', dir), null);
  assert.equal(productBySlug('missing', dir), null);
});
