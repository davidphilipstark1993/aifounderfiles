// Records API rules, consultation form, calculator, advert relevance and affiliate overrides. Fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RESOURCES, dbError, saveRecord, validate } from '../lib/ops/records.ts';
import { checkEnquiry, enquirySource } from '../lib/ops/enquiry.ts';
import { calculate, DEFAULTS } from '../src/lib/calculator.ts';
import { relevantHere } from '../lib/ads/shared.ts';
import { applyProgramme, resolveGo } from '../lib/affiliates/registry.ts';
import { GET, PATCH, POST } from '../api/ops/records.ts';
import { POST as webhook } from '../api/stripe-webhook.ts';
import { shingles, findDuplicates } from '../scripts/checks/duplicates.mjs';
import { migratedDb } from './helpers/pg.ts';

test('records: unknown fields, bad values and fixed fields are refused', () => {
  const v = (type: string, body: Record<string, unknown>, creating = true) => validate(RESOURCES[type], body, creating);
  assert.ok(!v('leads', { name: 'A', is_admin: true }).ok);
  assert.ok(!v('leads', {}).ok);
  assert.ok(!v('affiliates', { slug: 'x', merchant: 'X', approved_url: 'http://x.example' }).ok);
  assert.ok(!v('affiliates', { slug: 'y' }, false).ok); // slug is fixed
  assert.ok(!v('agreements', { status: 'active' }, false).ok); // only Stripe can activate
  assert.ok(!v('ads', { placements: ['nowhere'] }, false).ok);
  assert.deepEqual(v('leads', { name: ' A ', email: 'A@Example.test' }), { ok: true, value: { name: 'A', email: 'a@example.test' } });
});

test('records: every table, view and field exists in the migrated database', { timeout: 120_000 }, async () => {
  const { db } = await migratedDb();
  for (const [type, r] of Object.entries(RESOURCES)) {
    const cols = new Set((await db.query<{ column_name: string }>(`select column_name from information_schema.columns where table_name = $1`, [r.table])).rows.map((x) => x.column_name));
    for (const f of [...Object.keys(r.fields), 'id', ...r.filters]) if (!(type === 'summaries' && f === 'id')) assert.ok(cols.has(f), `${type}.${f}`);
    await db.query(`select * from ${r.view ?? r.table} order by ${r.order[0]} limit 1`);
  }
  // The undo script leaves a database the migration can be applied to again.
  await db.exec(fs.readFileSync('supabase/migrations/down/008_revenue_crm.sql', 'utf8'));
  await db.exec(fs.readFileSync('supabase/migrations/008_revenue_crm.sql', 'utf8'));
  await db.exec(fs.readFileSync('supabase/migrations/008_revenue_crm.sql', 'utf8'));
  for (const t of ['leads', 'service_agreements', 'subscriptions', 'stripe_events', 'commercial_summaries']) {
    assert.equal((await db.query<{ r: boolean }>(`select relrowsecurity r from pg_class where relname = $1`, [t])).rows[0].r, true, `${t} has RLS`);
    assert.equal((await db.query<{ a: boolean }>(`select has_table_privilege('anon', 'public.${t}', 'select') a`)).rows[0].a, false, `${t} is closed to anon`);
  }
  await db.close();
});

test('records: agreements can’t undercut the published price; database refusals are explained', async () => {
  const [status, body] = await saveRecord({} as never, 'agreements', { lead_id: '6f1c2b3a-1111-4222-8333-944455556666', service_slug: 'ai-operations-retainer', billing: 'monthly', amount: 100, scope: 'x'.repeat(50) }, true);
  assert.equal(status, 422);
  assert.match(String(body.error), /starts at £300/);
  assert.match(String(dbError({ code: '23514', message: 'violates check constraint "programmes_enabled_needs_approval"' })[1].error), /approved_url/);
  assert.equal(dbError({ code: 'PGRST205', message: '' })[0], 503);
});

test('records: a Founding Client is one £300 retainer agreement with no setup fee', async () => {
  const { one } = await migratedDb();
  const lead = await one(`insert into leads (name, email, source) values ('Test', 'founding@example.test', 'test') returning id`);
  const body = { lead_id: lead.id, service_slug: 'ai-operations-retainer', billing: 'monthly', amount: 300, onboarding_fee: 0, scope: 'Free setup of one workflow, then monitoring and fixes. Three-month minimum.', support_allowance: 'One workflow' };
  // Stands in for Supabase: writes the row that saveRecord passes on, so the database's own rules apply too.
  const supabase = { from: () => ({ insert: (v: Record<string, unknown>) => ({ select: async () => ({ error: null, data: [await one(`insert into service_agreements (${Object.keys(v).join(', ')}) values (${Object.keys(v).map((_, i) => `$${i + 1}`).join(', ')}) returning *`, Object.values(v))] }) }) }) };
  const [status, saved] = await saveRecord(supabase as never, 'agreements', body, true);
  assert.equal(status, 201, JSON.stringify(saved));
  assert.deepEqual([Number((saved.record as any).amount), Number((saved.record as any).onboarding_fee)], [300, 0]);
});

test('records and webhook endpoints refuse anonymous callers', async () => {
  const url = 'https://x.test/api/ops/records/?type=leads';
  assert.equal((await GET(new Request(url))).status, 401);
  assert.equal((await POST(new Request(url, { method: 'POST', body: '{}' }))).status, 401);
  assert.equal((await PATCH(new Request(url, { method: 'PATCH', body: '{}' }))).status, 401);
  assert.equal((await GET(new Request('https://x.test/api/ops/records/?type=constructor'))).status, 400);
  assert.equal((await webhook(new Request('https://x.test/', { method: 'POST', body: '{}' }))).status, 503); // no keys set
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'rk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x' });
  assert.equal((await webhook(new Request('https://x.test/', { method: 'POST', body: '{}', headers: { 'stripe-signature': 't=1,v1=00' } }))).status, 400);
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
});

test('consultation form: answers reach the message and the lead; plain messages create no lead', () => {
  const now = 1_000_000_000_000;
  const base = { name: 'Jo', email: 'jo@example.test', started: now - 10_000, page: '/services/consultation/', from: 'calculator' };
  const c = checkEnquiry({ ...base, message: 'We fix boilers in two towns.', processes: 'Chasing quotes', budget: 'monthly', timing: 'nonsense', site: 'example.co.uk', service: 'ai-operations-retainer' }, now) as any;
  assert.ok(c.ok);
  assert.match(c.value.message, /Service: AI Operations Retainer[\s\S]*Repetitive processes: Chasing quotes[\s\S]*Budget: A monthly budget/);
  assert.equal(c.lead.source, 'website:/services/consultation/?from=calculator');
  assert.deepEqual(c.lead.qualification, { processes: 'Chasing quotes', budget: 'monthly' });
  assert.equal((checkEnquiry({ ...base, message: 'There is a typo in file 4, second line.' }, now) as any).lead, undefined);
  // The teardown form has no message box: the website and market are the message.
  const t = checkEnquiry({ ...base, page: '/teardown/', from: '', site: 'a.co', market: 'Kitchens', service: 'ai-marketing-teardown' }, now) as any;
  assert.ok(t.ok);
  assert.equal(t.value.message, 'Service: AI Marketing Teardown\n\nWebsite: https://a.co/\nMarket: Kitchens');
  assert.equal(t.lead.website, 'https://a.co/');
  assert.equal(t.lead.source, 'website:/teardown/');
  assert.deepEqual(t.lead.qualification, { market: 'Kitchens' });
  assert.equal(enquirySource({ page: 'https://evil.test/', from: '<x>' }), 'website:/contact/');
});

test('calculator: ranges, upkeep and losses are shown honestly', () => {
  const r = calculate([{ name: 'a', timesPerWeek: 10, minutesEach: 6 }, { name: 'b', timesPerWeek: 60, minutesEach: 10 }, { name: 'c', timesPerWeek: 0, minutesEach: 5 }], { ...DEFAULTS, lowPct: 50, highPct: 20, upkeepHours: 2, hourlyValue: 10, toolCost: 30 });
  assert.equal(r.ranked[0].name, 'b');
  assert.equal(r.ranked.length, 2);
  assert.ok(Math.abs(r.hoursPerMonth - 47.667) < 0.01);
  assert.ok(Math.abs(r.freed[0] - 7.533) < 0.01 && r.freed[0] < r.freed[1]); // swapped percentages are put right
  assert.ok(calculate([{ name: 'a', timesPerWeek: 1, minutesEach: 5 }], DEFAULTS).net[1] < 0); // a loss is shown as a loss
  assert.deepEqual(calculate([{ name: 'a', timesPerWeek: NaN, minutesEach: 5 }], DEFAULTS).net, [0, 0]);
});

test('adverts: sister sites only on the signed-up page; everything else is unaffected', () => {
  const house = (u: string) => ({ ad_type: 'house' as const, destination_url: u });
  assert.equal(relevantHere(house('https://sister.example/'), 'sitewide'), false);
  assert.equal(relevantHere(house('https://sister.example/'), 'subscribed'), true);
  assert.equal(relevantHere(house('https://aifounderfiles.com/services/'), 'sitewide'), true);
  assert.equal(relevantHere(house('https://aifounderfiles.com.evil.test/'), 'sitewide'), false);
});

test('affiliate overrides: only an approved, enabled https link goes out; no record changes nothing', () => {
  const none = resolveGo('kit');
  const row = (o = {}) => ({ approval_status: 'approved', link_enabled: true, approved_url: 'https://kit.example/?ref=x', ...o });
  assert.equal(applyProgramme('kit', none, row()).location, 'https://kit.example/?ref=x');
  assert.deepEqual(applyProgramme('kit', none, null), none);
  assert.deepEqual(applyProgramme('kit', none, row({ approval_status: 'applied', link_enabled: false })), none);
  const n8n = resolveGo('n8n');
  assert.equal(n8n.count, true);
  assert.deepEqual(applyProgramme('n8n', n8n, row({ approval_status: 'not_applied', link_enabled: false, approved_url: null })), n8n); // the seeded row keeps the live link
  assert.equal(applyProgramme('n8n', n8n, row({ approval_status: 'closed' })).count, false);
  assert.equal(applyProgramme('n8n', n8n, row({ link_enabled: false })).count, false);
});

test('duplicates check: catches copied guides, shared titles and thin pages', () => {
  const text = (seed: string, n = 400) => Array.from({ length: n }, (_, i) => `${seed}${i % 97}${i}`).join(' ');
  const page = (urlPath: string, title: string, body: string) => ({ urlPath, html: `<title>${title}</title><meta name="description" content="${title}"><main>${body}</main>` });
  assert.equal(shingles(['a', 'b', 'c', 'd', 'e', 'f']).size, 2);
  assert.equal(findDuplicates([page('/solutions/a/', 'A', text('x')), page('/solutions/b/', 'B', text('y'))]).length, 0);
  const bad = findDuplicates([page('/solutions/a/', 'A', text('x')), page('/solutions/b/', 'A', text('x')), page('/solutions/c/', 'C', 'too short')]).join('\n');
  assert.match(bad, /same title/);
  assert.match(bad, /share 100%/);
  assert.match(bad, /thin/);
});

test('a guide lives under its hub, and existing pages link up to theirs', async () => {
  const { loadContent } = await import('../scripts/lib/content.mjs');
  const { GUIDE_HUBS, hubFor } = await import('../src/data/hubs.mjs');
  const guides = loadContent().filter((i: { collection: string }) => i.collection === 'guides');
  assert.ok(guides.length >= 7);
  for (const g of guides) {
    assert.ok(GUIDE_HUBS.includes(g.data.hub), g.slug);
    assert.equal(g.url, `/${g.data.hub}/${g.slug}/`);
  }
  assert.equal(hubFor('/solutions/customer-enquiry-handling/')?.slug, 'ai-automation');
  assert.equal(hubFor('/files/pieter-levels/'), undefined);
});
