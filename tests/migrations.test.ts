// Runs every migration twice in an in-memory Postgres (PGlite): they must be idempotent, keep RLS on
// for every table, and their undo scripts must apply cleanly. Values below are fake test data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const DIR = 'supabase/migrations';

async function freshDb() {
  const db = new PGlite();
  // Objects Supabase provides that the migrations rely on.
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);`);
  return db;
}
const ups = () => fs.readdirSync(DIR).filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort();

test('every migration has an undo script from 004 on', () => {
  for (const f of ups().filter((f) => Number(f.slice(0, 3)) >= 4)) assert.ok(fs.existsSync(`${DIR}/down/${f}`), `missing down/${f}`);
});

test('migrations are idempotent, RLS is on everywhere, and undo scripts apply', { timeout: 120_000 }, async () => {
  const db = await freshDb();
  for (let pass = 1; pass <= 2; pass++) for (const f of ups()) await db.exec(fs.readFileSync(`${DIR}/${f}`, 'utf8'));
  const noRls = (await db.query<{ relname: string }>(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)).rows;
  assert.deepEqual(noRls, [], `tables without RLS: ${noRls.map((r) => r.relname).join(', ')}`);
  for (const f of fs.readdirSync(`${DIR}/down`).sort().reverse()) await db.exec(fs.readFileSync(`${DIR}/down/${f}`, 'utf8'));
  await db.close();
});

test('measurement functions and the P&L view behave', { timeout: 120_000 }, async () => {
  const db = await freshDb();
  for (const f of ups()) await db.exec(fs.readFileSync(`${DIR}/${f}`, 'utf8'));
  const one = async <T>(sql: string) => (await db.query<T>(sql)).rows[0];
  await db.query(`select record_analytics_event('/', 'pageview', 'example.test')`);
  await db.query(`select record_analytics_event('/', 'pageview', 'example.test')`);
  assert.equal((await one<{ count: number }>(`select count from analytics_daily`)).count, 2);
  const rl = await one<{ a: boolean; b: boolean; c: boolean }>(`select hit_rate_limit('k', 2, 60) a, hit_rate_limit('k', 2, 60) b, hit_rate_limit('k', 2, 60) c`);
  assert.deepEqual(rl, { a: true, b: true, c: false });
  await db.exec(`insert into fx_rates values ('2026-12-01', 'USD', 0.79, 'test');
    insert into revenue_entries (date, stream, description, gross, fees, currency, status) values
      ('2026-12-05', 'affiliate', 'TEST', 100, 10, 'USD', 'confirmed'),
      ('2026-12-06', 'other', 'TEST', 50, 0, 'GBP', 'paid'),
      ('2026-12-07', 'other', 'TEST', 5, 0, 'EUR', 'paid'),
      ('2026-12-08', 'other', 'TEST', 999, 0, 'GBP', 'expected');
    insert into cost_entries (date, category, vendor, amount) values ('2026-12-02', 'domain', 'TEST', 12);`);
  const pnl = await one<{ revenue_gbp: string; costs_gbp: string; profit_gbp: string; unconverted: number }>(`select * from v_monthly_pnl`);
  assert.equal(pnl.revenue_gbp, '121.10'); // 90 USD × 0.79 + £50; "expected" is excluded
  assert.equal(pnl.costs_gbp, '12.00');
  assert.equal(pnl.profit_gbp, '109.10');
  assert.equal(Number(pnl.unconverted), 1); // the EUR entry has no rate: reported, not guessed
  await db.close();
});

test('006: existing subscribers stay active and confirmed; suppressions, orders and deals behave', { timeout: 120_000 }, async () => {
  const db = await freshDb();
  const all = ups();
  // Apply up to 005, add a pre-existing subscriber, then 006: they must stay active and become confirmed.
  for (const f of all.filter((f) => f < '006')) await db.exec(fs.readFileSync(`${DIR}/${f}`, 'utf8'));
  await db.exec(`insert into newsletter_subscribers (email, consent, consent_at, status) values ('old@example.test', true, '2026-11-01', 'active'), ('gone@example.test', true, '2026-11-01', 'unsubscribed')`);
  for (const f of all.filter((f) => f >= '006')) await db.exec(fs.readFileSync(`${DIR}/${f}`, 'utf8'));
  const one = async <T>(sql: string) => (await db.query<T>(sql)).rows[0];
  const old = await one<{ status: string; confirmed_at: Date; prefs: { weekly: boolean; digest: boolean; offers: boolean } }>(`select status, confirmed_at, prefs from newsletter_subscribers where email = 'old@example.test'`);
  assert.equal(old.status, 'active');
  assert.equal(new Date(old.confirmed_at).toISOString().slice(0, 10), '2026-11-01');
  assert.deepEqual(old.prefs, { weekly: true, digest: false, offers: false });
  assert.equal((await one<{ enabled: boolean }>(`select enabled from flags where key = 'double_opt_in'`)).enabled, true);

  await db.exec(`insert into newsletter_subscribers (email, consent, status) values ('new@example.test', true, 'pending')`);
  const n = await one<{ n: number }>(`select apply_suppressions(array['OLD@example.test', 'gone@example.test', 'new@example.test'], 'bounced') n`);
  assert.equal(n.n, 2); // the unsubscribed row is left alone; nothing is deleted
  assert.equal((await one<{ c: number }>(`select count(*)::int c from newsletter_subscribers`)).c, 3);
  await assert.rejects(db.query(`select apply_suppressions(array['x@example.test'], 'active')`));

  await db.exec(`insert into analytics_daily (date, path, event, count) values (current_date, '/', 'pageview', 7), (current_date - 40, '/', 'pageview', 100), (current_date, '/', 'subscribe_view', 3)`);
  const m = await one<{ active_subscribers: number; pageviews_30d: number }>(`select * from public_metrics()`);
  assert.deepEqual([Number(m.active_subscribers), Number(m.pageviews_30d)], [0, 7]); // all bounced above; old days excluded

  // A paid order feeds the ledger exactly once.
  await db.exec(`insert into orders (provider, provider_ref, product_slug, email, amount, currency) values ('stripe', 'cs_1', 'kit', 'buyer@example.test', 29, 'GBP')`);
  await db.exec(`insert into orders (provider, provider_ref, product_slug, email, amount, currency) values ('stripe', 'cs_1', 'kit', 'buyer@example.test', 29, 'GBP') on conflict do nothing`);
  assert.equal((await one<{ c: number }>(`select count(*)::int c from revenue_entries where stream = 'product'`)).c, 1);

  // A deal becomes expected revenue when won, and paid when paid; repeated updates don't duplicate it.
  const deal = await one<{ id: string }>(`insert into sponsorship_deals (stage, value, currency) values ('lead', 500, 'GBP') returning id`);
  assert.equal((await one<{ c: number }>(`select count(*)::int c from revenue_entries where stream = 'sponsorship'`)).c, 0);
  await db.exec(`update sponsorship_deals set stage = 'won' where id = '${deal.id}'`);
  await db.exec(`update sponsorship_deals set stage = 'paid' where id = '${deal.id}'`);
  const rev = await db.query<{ status: string }>(`select status from revenue_entries where stream = 'sponsorship'`);
  assert.deepEqual(rev.rows.map((r) => r.status), ['paid']);

  // Re-importing the same network report row conflicts on the unique index.
  await db.exec(`insert into affiliate_conversions (date, slug, programme, orders, revenue, currency, source) values ('2026-12-01', 'x', 'P', 1, 10, 'GBP', 'network-report')`);
  await assert.rejects(db.query(`insert into affiliate_conversions (date, slug, programme, orders, revenue, currency, source) values ('2026-12-01', 'x', 'P', 2, 20, 'GBP', 'network-report')`));
  await db.close();
});

test('007: tokens are hash-only with known scopes; login blocking; snapshot aggregates', { timeout: 120_000 }, async () => {
  const db = await freshDb();
  for (const f of ups()) await db.exec(fs.readFileSync(`${DIR}/${f}`, 'utf8'));
  const one = async <T>(sql: string) => (await db.query<T>(sql)).rows[0];
  const hash = 'a'.repeat(64);
  await db.exec(`insert into ops_tokens (name, token_hash, scopes) values ('lead', '${hash}', array['read:metrics'])`);
  await assert.rejects(db.query(`insert into ops_tokens (name, token_hash, scopes) values ('x', 'plaintext-token', array['read:metrics'])`));
  await assert.rejects(db.query(`insert into ops_tokens (name, token_hash, scopes) values ('x', '${'b'.repeat(64)}', array['admin:everything'])`));
  await assert.rejects(db.query(`insert into ops_audit_log (route, method, status, summary) values ('/x', 'GET', 200, '${'x'.repeat(301)}')`));

  for (let i = 0; i < 4; i++) await db.query(`select record_admin_login_failure('ip1')`);
  assert.equal((await one<{ b: boolean }>(`select admin_login_blocked('ip1') b`)).b, false);
  await db.query(`select record_admin_login_failure('ip1')`);
  assert.equal((await one<{ b: boolean }>(`select admin_login_blocked('ip1') b`)).b, true);
  assert.equal((await one<{ b: boolean }>(`select admin_login_blocked('ip2') b`)).b, false);

  await db.exec(`insert into newsletter_subscribers (email, consent, status) values ('a@example.test', true, 'active'), ('b@example.test', true, 'pending');
    insert into analytics_daily (date, path, event, count) values (current_date, '/a/', 'pageview', 5), (current_date - 10, '/b/', 'pageview', 3), (current_date, '/a/', 'subscribe_view', 2);
    insert into enquiries (type, name, email, message) values ('general', 'N', 'n@example.test', 'hello there, a message');`);
  const snap = (await one<{ s: Record<string, any> }>(`select ops_snapshot() s`)).s;
  assert.deepEqual(snap.subscribers, { active: 1, pending: 1 });
  assert.equal(Number(snap.pageviews_7d), 5);
  assert.equal(Number(snap.pageviews_30d), 8);
  assert.equal(snap.top_pages_30d[0].path, '/a/');
  assert.equal(Number(snap.events_30d.subscribe_view), 2);
  assert.equal(Number(snap.enquiries_new), 1);
  assert.equal(Number(snap.failed_admin_logins_7d), 5);
  await db.close();
});

test('RLS is enabled on every public table after all migrations', { timeout: 120_000 }, async () => {
  const db = await freshDb();
  for (const f of ups()) await db.exec(fs.readFileSync(`${DIR}/${f}`, 'utf8'));
  const { rows } = await db.query<{ tablename: string }>(`select tablename from pg_tables where schemaname = 'public' and not rowsecurity order by 1`);
  assert.deepEqual(rows.map((r) => r.tablename), [], 'every table must `enable row level security`');
  await db.close();
});
