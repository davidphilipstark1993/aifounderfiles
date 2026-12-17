import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sha256, tokenAllows, bearer, type TokenRow } from '../lib/ops/auth.ts';
import { checkConversion, checkCost, checkRevenue } from '../lib/ops/ledger.ts';
import { sameOrigin } from '../lib/newsletter/admin-auth.ts';
import { SKIPPED, TABLES } from '../scripts/backup/export.mjs';
import { drillProblems, withoutGenerated } from '../scripts/backup/restore.mjs';
import { auditSummary, outdatedRows, reportMonth } from '../scripts/reports/monthly.mjs';
import { contentPipeline } from '../lib/ops/pipeline.ts';

const row = (over: Partial<TokenRow> = {}): TokenRow => ({ id: 't1', token_hash: sha256('a'.repeat(40)), scopes: ['read:metrics'], expires_at: null, revoked_at: null, ...over });

test('ops tokens: hash match, scope, expiry and revocation', () => {
  const h = sha256('a'.repeat(40));
  assert.equal(tokenAllows(row(), h, 'read:metrics'), 'ok');
  assert.equal(tokenAllows(row(), h, 'write:revenue'), 403);
  assert.equal(tokenAllows(row(), sha256('b'.repeat(40)), 'read:metrics'), 401);
  assert.equal(tokenAllows(null, h, 'read:metrics'), 401);
  assert.equal(tokenAllows(row({ revoked_at: '2026-01-01T00:00:00Z' }), h, 'read:metrics'), 401);
  assert.equal(tokenAllows(row({ expires_at: '2026-01-01T00:00:00Z' }), h, 'read:metrics', new Date('2026-06-01')), 401);
  assert.equal(tokenAllows(row({ expires_at: '2027-01-01T00:00:00Z' }), h, 'read:metrics', new Date('2026-06-01')), 'ok');
});

test('bearer header parsing refuses short or odd tokens', () => {
  const r = (v: string) => new Request('https://x.test/', { headers: { authorization: v } });
  assert.equal(bearer(r(`Bearer ${'a'.repeat(43)}`)), 'a'.repeat(43));
  assert.equal(bearer(r('Bearer short')), null);
  assert.equal(bearer(r(`Basic ${'a'.repeat(43)}`)), null);
  assert.equal(bearer(r(`Bearer ${'a'.repeat(40)}'; drop`)), null);
});

test('CSRF: Origin, then Referer, must be ours; neither = refuse', () => {
  const allowed = ['https://aifounderfiles.com'];
  const r = (h: Record<string, string>) => new Request('https://aifounderfiles.com/api/admin/issues/', { method: 'POST', headers: h });
  assert.equal(sameOrigin(r({ origin: 'https://aifounderfiles.com' }), allowed), true);
  assert.equal(sameOrigin(r({ origin: 'https://evil.example' }), allowed), false);
  assert.equal(sameOrigin(r({ referer: 'https://aifounderfiles.com/admin/' }), allowed), true);
  assert.equal(sameOrigin(r({ referer: 'https://aifounderfiles.com.evil.example/' }), allowed), false);
  assert.equal(sameOrigin(r({}), allowed), false);
});

test('ledger validation: real money with evidence, never free text numbers', () => {
  const ok = checkRevenue({ date: '2026-12-01', stream: 'affiliate', status: 'confirmed', gross: 12.345, fees: 1, currency: 'gbp', description: 'Payout', evidence_url: 'https://example.com/p' });
  assert.ok(ok.ok && ok.value.gross === 12.35 && ok.value.currency === 'GBP');
  assert.equal(checkRevenue({ date: '2026-12-01', stream: 'crypto', status: 'paid', gross: 1, description: 'x' }).ok, false);
  assert.equal(checkRevenue({ date: '1 Dec', stream: 'ads', status: 'paid', gross: 1, description: 'x' }).ok, false);
  assert.equal(checkRevenue({ date: '2026-12-01', stream: 'ads', status: 'paid', gross: '100', description: 'x' }).ok, false);
  assert.equal(checkRevenue({ date: '2026-12-01', stream: 'ads', status: 'paid', gross: 1, description: 'x', evidence_url: 'javascript:alert(1)' }).ok, false);
  assert.equal(checkCost({ date: '2026-12-01', category: 'domain', vendor: 'Registrar', amount: -5 }).ok, false);
  assert.ok(checkCost({ date: '2026-12-01', category: 'domain', vendor: 'Registrar', amount: 9.99, recurring: 'yearly' }).ok);
  assert.equal(checkConversion({ date: '2026-12-01', slug: 'tool', programme: 'P', orders: 1.5, revenue: 3, currency: 'USD' }).ok, false);
  assert.ok(checkConversion({ date: '2026-12-01', slug: 'tool', programme: 'P', orders: 2, revenue: 3, currency: 'USD' }).ok);
});

test('backup covers every table the migrations create', () => {
  const created = new Set<string>();
  for (const f of fs.readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql'))) {
    for (const m of fs.readFileSync(`supabase/migrations/${f}`, 'utf8').matchAll(/create table if not exists public\.([a-z_]+)/g)) created.add(m[1]);
  }
  const covered = new Set([...Object.keys(TABLES), ...SKIPPED]);
  assert.deepEqual([...created].filter((t) => !covered.has(t)), [], 'add new tables to scripts/backup/export.mjs');
  assert.deepEqual([...covered].filter((t) => !created.has(t)), []);
});

test('restore drill: encryption, checksum, freshness, completeness', () => {
  const manifest = { format: 'aiff-backup/1', created_at: '2026-12-17T03:00:00Z', archive_sha256: 'abc', tables: Object.fromEntries(Object.keys(TABLES).map((t) => [t, 1])) };
  const now = new Date('2026-12-17T12:00:00Z');
  assert.deepEqual(drillProblems({ header: 'age-encryption.org/v1\n-> X25519', sha256: 'abc', manifest, now }), []);
  assert.match(drillProblems({ header: '{"plain":true}', sha256: 'abc', manifest, now }).join(), /not age-encrypted/);
  assert.match(drillProblems({ header: 'age-encryption.org/v1', sha256: 'zzz', manifest, now }).join(), /SHA-256/);
  assert.match(drillProblems({ header: 'age-encryption.org/v1', sha256: 'abc', manifest, now: new Date('2026-12-25') }).join(), /hours old/);
  const { flags: _f, ...partial } = manifest.tables;
  assert.match(drillProblems({ header: 'age-encryption.org/v1', sha256: 'abc', manifest: { ...manifest, tables: partial }, now }).join(), /flags/);
  assert.deepEqual(withoutGenerated('revenue_entries', [{ id: 1, gross: 2, net: 2 }]), [{ id: 1, gross: 2 }]);
});

test('monthly report helpers', () => {
  assert.equal(reportMonth(new Date('2027-01-01T07:00:00Z')), '2026-12');
  assert.match(auditSummary({ metadata: { vulnerabilities: { total: 2, high: 1, critical: 0, moderate: 1, low: 0 } } }), /Action/);
  assert.match(auditSummary(null), /Not available/);
  const rows = outdatedRows({ astro: { current: '6.1.0', wanted: '6.2.0', latest: '7.0.0' }, zod: { current: '4.1.0', wanted: '4.1.2', latest: '4.1.2' } });
  assert.equal(rows[0][0], 'astro');
  assert.equal(rows[0][4], 'major');
});

test('content pipeline lists every content entry with its state', () => {
  const items = contentPipeline(new Date('2026-12-17T12:00:00Z'));
  assert.ok(items.length > 0);
  for (const i of items) {
    assert.ok(['draft', 'scheduled', 'published', 'retired'].includes(i.status), `${i.collection}/${i.slug}: ${i.status}`);
    assert.ok(Array.isArray(i.flags));
  }
  assert.ok(items.some((i) => i.live));
});

test('newsletter build: never re-picks a file that already had an issue; fallback is recent only', async () => {
  const { pickFile, alreadyBuilt, approvalFor, comingSunday, composeNote } = await import('../scripts/newsletter/build-issue.mjs');
  const f = (slug: string, n: number, date: string, extra: Record<string, unknown> = {}) => ({ slug, file: `${slug}.md`, public: true, body: '## The short version\n\n- **Who:** X\n\n## Next', data: { title: `Title ${slug}`, fileNumber: n, publishDate: new Date(date), status: 'published', standfirst: 'Stand.', ...extra } });
  const now = new Date('2026-12-19T09:00:00Z'); // a Saturday
  assert.equal(comingSunday(now), '2026-12-20');
  const files = [f('old', 4, '2026-11-01'), f('recent', 6, '2026-12-10'), f('sunday', 7, '2026-12-20', { status: 'scheduled' })];
  assert.equal(pickFile(files, { sunday: '2026-12-20', issues: [], now })!.file.slug, 'sunday');
  assert.equal(pickFile(files, { sunday: '2026-12-20', issues: [{ pdf_name: 'file-007-sunday.pdf' }], now })!.file.slug, 'recent');
  // matched by title or by "Issue 006" naming, not just the file-NNN-slug convention
  assert.ok(alreadyBuilt(files[1], [{ title: 'Title recent', pdf_name: 'whatever.pdf' }]));
  assert.ok(alreadyBuilt(files[1], [{ title: 'x', pdf_name: 'AIFF-issue-006.pdf' }]));
  assert.ok(!alreadyBuilt(files[1], [{ title: 'x', pdf_name: 'AIFF-issue-016.pdf' }]));
  // a file published 7 weeks ago is never the fallback
  assert.equal(pickFile([files[0]], { sunday: '2026-12-20', issues: [], now }), null);
  assert.equal(approvalFor({ status: 'scheduled', factCheck: { verdict: 'PASS' } }).approve, true);
  assert.equal(approvalFor({ status: 'published' }).approve, false);
  assert.equal(approvalFor({ status: 'draft', factCheck: { verdict: 'PASS' } }).approve, false);
  const note = composeNote({ file: files[1] });
  assert.match(note, /^Stand\.\n\nThe short version:\n- Who: X\n\nRead it online: https:\/\/aifounderfiles\.com\/files\/recent\/$/);
});

test('every GitHub workflow file is valid YAML', async () => {
  const { parse } = await import('yaml');
  for (const f of fs.readdirSync('.github/workflows')) assert.doesNotThrow(() => parse(fs.readFileSync(`.github/workflows/${f}`, 'utf8')), f);
  const { parse: p } = await import('yaml');
  assert.throws(() => p('run: node x --title "a: b"\n  bad: 1'), 'parser must reject the bug class');
});
