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
