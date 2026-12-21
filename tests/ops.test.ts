import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redact, markerFor } from '../scripts/lib/alert.mjs';
import { keepAlive, looksPaused, checkUrl } from '../scripts/ops/daily-ops.mjs';
import { blockedHost, parseReports } from '../api/csp-report.ts';

test('alerts never carry email addresses or tokens (the repo is public)', () => {
  const out = redact('to someone@example.com key SG.abcdefghijklmn.opqrstuvwxyz12 Bearer abcdefghijklmnop ghp_abcdefghijklmnopqrstuvwxyz123 ?token=xyz eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.abcdefgh');
  for (const leak of ['someone@example.com', 'SG.abc', 'abcdefghijklmnop', 'ghp_', 'xyz', 'eyJhbGci']) assert.ok(!out.includes(leak), `leaked ${leak}: ${out}`);
  assert.equal(markerFor('supabase paused!'), '<!-- ops-alert-key: supabase-paused- -->');
});

test('keep-alive: a DNS failure reads as "paused"', async () => {
  const err = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
  assert.ok(looksPaused(err));
  const r = await keepAlive({ url: 'https://p.test', key: 'k', fetchImpl: async () => { throw err; } });
  assert.equal(r.ok, false);
  assert.equal(r.paused, true);
});

test('keep-alive: a healthy project is OK, and missing secrets skip cleanly', async () => {
  assert.equal((await keepAlive({ url: 'https://p.test', key: 'k', fetchImpl: async () => new Response('[]') })).ok, true);
  assert.ok((await keepAlive({ url: '', key: '' })).skipped);
});

test('health check: JSON predicate and not-5xx rule', async () => {
  const health = await checkUrl({ path: '/api/ops/health/', expect: 200, json: (b: { ok?: boolean }) => b?.ok === true }, async () => Response.json({ ok: true, version: 'abc' }));
  assert.equal(health.ok, true);
  const opt = await checkUrl({ path: '/api/subscribe/', method: 'OPTIONS', expect: 'not-5xx' }, async () => new Response(null, { status: 405 }));
  assert.equal(opt.ok, true);
  const down = await checkUrl({ path: '/', expect: 200 }, async () => new Response(null, { status: 500 }));
  assert.equal(down.ok, false);
});

test('CSP reports keep only directive and host', () => {
  assert.equal(blockedHost('https://evil.example.com/x.js?session=123'), 'evil.example.com');
  assert.equal(blockedHost('inline'), 'inline');
  assert.deepEqual(parseReports(JSON.stringify({ 'csp-report': { 'effective-directive': 'script-src-elem', 'blocked-uri': 'https://cdn.example/a.js?u=1' } })), [{ directive: 'script-src-elem', host: 'cdn.example' }]);
  assert.deepEqual(parseReports(JSON.stringify([{ type: 'csp-violation', body: { effectiveDirective: 'img-src', blockedURL: 'data' } }])), [{ directive: 'img-src', host: 'data' }]);
  assert.deepEqual(parseReports('not json'), []);
});

test('CSP reports from Vercel previews are dropped; production reports are kept', () => {
  const legacy = (doc: string | undefined, blocked: string) =>
    parseReports(JSON.stringify({ 'csp-report': { 'document-uri': doc, 'effective-directive': 'connect-src', 'blocked-uri': blocked } }));
  const preview = 'https://aifounderfiles-abc123-hull-trades.vercel.app';
  assert.deepEqual(legacy(`${preview}/tools/`, `${preview}/api/collect/`), []);
  assert.deepEqual(legacy(`${preview}/tools/`, 'data'), []);
  assert.deepEqual(legacy(undefined, `${preview}/api/collect/`), []);
  assert.deepEqual(parseReports(JSON.stringify([{ type: 'csp-violation', body: { documentURL: `${preview}/`, effectiveDirective: 'font-src', blockedURL: 'data' } }])), []);
  // A production page reaching for a preview host is a real problem, and lookalike hosts are not previews.
  assert.equal(legacy('https://aifounderfiles.com/', `${preview}/x.js`).length, 1);
  assert.equal(legacy('https://aifounderfiles.com/', 'data').length, 1);
  assert.equal(legacy(undefined, 'https://notvercel.app/x.js').length, 1);
});
