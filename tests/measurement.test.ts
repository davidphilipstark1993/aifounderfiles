// Fixtures are fake, clearly labelled test data (tests/fixtures/*-TEST.csv).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { cleanHost, parseCollect, validPath } from '../api/collect.ts';
import { ipHash } from '../lib/ops/privacy.ts';
import { parseCsv, rowsFromCsv } from '../scripts/gsc/import-csv.mjs';
import { dateRange, toRow } from '../scripts/gsc/fetch.mjs';
import { signJwt } from '../scripts/gsc/google-auth.mjs';
import { gscMovers, sumBy } from '../scripts/reports/weekly.mjs';

test('collect: accepts site paths and known events only', () => {
  assert.deepEqual(parseCollect(JSON.stringify({ path: '/files/test/', event: 'pageview', referrerHost: 'www.Google.com' })), { path: '/files/test/', event: 'pageview', refHost: 'google.com' });
  assert.equal(parseCollect(JSON.stringify({ path: '/files/x/?email=a@b.c', event: 'pageview' })), null);
  assert.equal(parseCollect(JSON.stringify({ path: '/admin/', event: 'pageview' })), null);
  assert.equal(parseCollect(JSON.stringify({ path: '/', event: 'hack' })), null);
  assert.equal(parseCollect('x'.repeat(2000)), null);
  assert.equal(validPath('/../etc'), false);
  assert.equal(cleanHost('aifounderfiles.com'), '');
  assert.equal(parseCollect(JSON.stringify({ path: '/', event: 'outbound_click', props: { host: 'example.com' } }))?.refHost, 'example.com');
  const click = (slug: string) => parseCollect(JSON.stringify({ path: '/services/', event: 'service_cta_click', referrerHost: 'google.com', props: { slug } }))?.refHost;
  assert.equal(click('ai-operations-audit'), 'ai-operations-audit');
  assert.equal(click('not-a-tier'), '');
});

test('IP hashes rotate daily and never contain the IP', () => {
  const req = new Request('https://x.test/', { headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' } });
  const a = ipHash(req, 'collect', new Date('2026-12-17T10:00:00Z'));
  const b = ipHash(req, 'collect', new Date('2026-12-17T23:00:00Z'));
  const c = ipHash(req, 'collect', new Date('2026-12-18T01:00:00Z'));
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(!a.includes('203'));
  assert.notEqual(a, ipHash(req, 'login', new Date('2026-12-17T10:00:00Z')));
});

test('no table that stores counts has a personal-data column', () => {
  const sql = fs.readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).map((f) => fs.readFileSync(`supabase/migrations/${f}`, 'utf8')).join('\n');
  for (const t of ['analytics_daily', 'rate_limits', 'affiliate_clicks_daily', 'csp_reports_daily', 'gsc_daily']) {
    const body = sql.match(new RegExp(`create table if not exists public\\.${t} \\(([\\s\\S]*?)\\n\\);`))?.[1];
    assert.ok(body, `${t} not found`);
    assert.doesNotMatch(body, /\b(ip|ip_address|user_agent|email|cookie|visitor_id|session_id)\b/i, `${t} has a PII column`);
  }
});

test('GSC CSV import: quoted fields, percentages, kind from header', () => {
  assert.deepEqual(parseCsv('a,"b,c",d\r\n1,"say ""hi""",3\n'), [['a', 'b,c', 'd'], ['1', 'say "hi"', '3']]);
  const rows = rowsFromCsv(fs.readFileSync('tests/fixtures/gsc-queries-TEST.csv', 'utf8'), { importId: 'TEST', from: '2026-11-01', to: '2026-11-30' });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { import_id: 'TEST', kind: 'query', key: 'TEST query, with comma', date_from: '2026-11-01', date_to: '2026-11-30', clicks: 12, impressions: 340, ctr: 0.0353, position: 7.2 });
  assert.throws(() => rowsFromCsv('Nonsense,Clicks\nx,1', { importId: 'T', from: '', to: '' }), /Unrecognised/);
});

test('GSC fetch: 16 months on the first run, 10 days after; row mapping', () => {
  const now = new Date('2026-12-17T06:00:00Z');
  assert.deepEqual(dateRange(true, now), { startDate: '2025-08-16', endDate: '2026-12-16' });
  assert.deepEqual(dateRange(false, now), { startDate: '2026-12-07', endDate: '2026-12-16' });
  assert.deepEqual(toRow({ keys: ['2026-12-01', 'https://aifounderfiles.com/', 'test'], clicks: 1, impressions: 9, ctr: 0.11, position: 4 }), { date: '2026-12-01', page: 'https://aifounderfiles.com/', query: 'test', clicks: 1, impressions: 9, ctr: 0.11, position: 4 });
});

test('service-account JWT is RS256 and verifies with the public key', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwt = signJwt({ client_email: 'test@test.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }, 'scope-test', 1_700_000_000);
  const [h, c, s] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(h, 'base64url').toString()).alg, 'RS256');
  assert.equal(JSON.parse(Buffer.from(c, 'base64url').toString()).exp, 1_700_003_600);
  const v = createVerify('RSA-SHA256');
  v.update(`${h}.${c}`);
  assert.ok(v.verify(publicKey, Buffer.from(s, 'base64url')));
});

test('weekly report helpers', () => {
  assert.deepEqual(sumBy([{ path: '/a/', count: 2 }, { path: '/b/', count: 5 }, { path: '/a/', count: 4 }], 'path'), [['/a/', 6], ['/b/', 5]]);
  const movers = gscMovers([{ query: 'q', clicks: 5, impressions: 100, position: 4 }], [{ query: 'q', clicks: 1, impressions: 100, position: 8 }]);
  assert.equal(movers[0].delta, 4);
  assert.equal(movers[0].pos, 4);
  assert.equal(movers[0].prevPos, 8);
});
