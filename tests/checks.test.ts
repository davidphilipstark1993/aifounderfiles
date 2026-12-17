// Fixtures below are fake, clearly labelled test data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkItem, unsourcedFigureParagraphs } from '../scripts/checks/editorial.mjs';
import { ineligible } from '../scripts/checks/eligibility.mjs';
import { checkBlock } from '../scripts/checks/jsonld.mjs';
import { disclosureProblems } from '../scripts/checks/affiliate-disclosure.mjs';
import { contentFlags, staleComingUp } from '../scripts/checks/freshness.mjs';
import { orphans } from '../scripts/checks/orphans.mjs';
import { isPublic } from '../scripts/lib/content.mjs';

const src = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `TEST source ${i}`, url: `https://example.test/${i}` }));
const item = (over: Record<string, unknown> = {}, body = 'TEST body.') => ({
  collection: 'blog', slug: 'test-post', body, public: true,
  data: { sources: src(3), factCheck: { verdict: 'PASS', checkedBy: 'Fact Checker', checkedDate: '2026-12-01' }, publishDate: '2026-12-01', ...over },
});
const ctx = { factcheck: { verdicts: {} }, grandfathered: new Set<string>() };

test('editorial: a compliant post passes', () => {
  assert.deepEqual(checkItem(item(), ctx).errors, []);
});

test('editorial: too few sources, no verdict, FAIL verdict', () => {
  assert.match(checkItem(item({ sources: src(2) }), ctx).errors.join(), /2 sources \(minimum 3\)/);
  assert.match(checkItem(item({ factCheck: undefined }), ctx).errors.join(), /no fact-check verdict/);
  assert.match(checkItem(item({ factCheck: { verdict: 'FAIL', checkedBy: 'x', checkedDate: '2026-12-01' } }), ctx).errors.join(), /not PASS/);
});

test('editorial: a verdict in factcheck.json counts', () => {
  const r = checkItem(item({ factCheck: undefined }), { ...ctx, factcheck: { verdicts: { 'blog/test-post': { verdict: 'PASS', checkedBy: 'Fact Checker', checkedDate: '2026-12-01' } } } });
  assert.deepEqual(r.errors, []);
});

test('editorial: sponsored Founder File, bad evidence label and stale ages fail', () => {
  const sponsoredFile = { ...item({ sponsored: { sponsor: 'TEST Co', disclosure: 'Paid' }, fileNumber: 99, sources: src(10) }), collection: 'files' };
  assert.match(checkItem(sponsoredFile, ctx).errors.join(), /sponsored content can't be a Founder File/);
  assert.match(checkItem(item({}, 'Revenue <EvidenceLabel kind="Rumour" /> here.'), ctx).errors.join(), /"Rumour" is not one of/);
  assert.match(checkItem(item({}, '- **Who:** Test Person, 41, founder of TestCo.'), ctx).errors.join(), /age written as/);
  // Ages inside the Sources section are source titles, not prose.
  assert.deepEqual(checkItem(item({}, 'Body.\n\n## Sources\n\n- Test Person, 27, Forbes list'), ctx).errors, []);
});

test('editorial: content live before the gate gets warnings, not failures', () => {
  const r = checkItem(item({ factCheck: undefined }), { ...ctx, grandfathered: new Set(['blog/test-post']) });
  assert.deepEqual(r.errors, []);
  assert.match(r.warnings.join(), /live before the gate/);
});

test('editorial heuristic: figures without attribution are only warned about', () => {
  assert.equal(unsourcedFigureParagraphs('It has 40,000 users.').length, 1);
  assert.equal(unsourcedFigureParagraphs('It has 40,000 users, [according to TechCrunch](https://x.test).').length, 0);
});

test('eligibility: a sponsor within 12 months blocks coverage; an old one does not', () => {
  const files = [{ collection: 'files', slug: 'test', data: { company: { name: 'TestCo Ltd' } } }];
  const now = new Date('2027-06-01');
  assert.equal(ineligible(files, [{ company: 'testco', start: '2027-01-01', end: '2027-02-01' }], now).length, 1);
  assert.equal(ineligible(files, [{ company: 'TestCo', start: '2025-01-01', end: '2026-01-01' }], now).length, 0);
});

test('jsonld: required properties and no fake ratings', () => {
  assert.deepEqual(checkBlock(JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', name: 'T', url: 'https://x.test/' })), []);
  assert.match(checkBlock(JSON.stringify({ '@context': 'https://schema.org', '@type': 'Article', headline: 'T' })).join(), /Article has no image/);
  assert.match(checkBlock(JSON.stringify({ '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'T', applicationCategory: 'x', aggregateRating: {} })).join(), /aggregateRating/);
  assert.match(checkBlock('{nope').join(), /does not parse/);
});

test('affiliate disclosure must come before the first /go/ link, which must be sponsored', () => {
  assert.deepEqual(disclosureProblems('<p>no links</p>'), []);
  assert.match(disclosureProblems('<a href="/go/test/" rel="sponsored">x</a>').join(), /no affiliate disclosure/);
  assert.match(disclosureProblems('<a href="/go/test/" rel="sponsored">x</a><div data-affiliate-disclosure></div>').join(), /comes after/);
  assert.deepEqual(disclosureProblems('<div data-affiliate-disclosure></div><a href="/go/test/" rel="sponsored nofollow">x</a>'), []);
  assert.match(disclosureProblems('<div data-affiliate-disclosure></div><a href="/go/test/">x</a>').join(), /rel="sponsored"/);
});

test('freshness: overdue drafts, stale verification, time phrases, past Coming up cards', () => {
  const now = new Date('2027-08-01');
  const items = [
    { collection: 'files', slug: 'draft-test', public: false, body: '', data: { draft: true, fileNumber: 5, publishDate: '2026-11-15' } },
    { collection: 'files', slug: 'old-test', public: true, body: 'It is heading for a listing.', data: { publishDate: '2026-10-01' } },
  ];
  const f = contentFlags(items, now);
  assert.equal(f.overdueDrafts.length, 1);
  assert.match(f.stale.join(), /old-test: last verified 304 days ago/);
  assert.match(f.phrases.join(), /heading for/);
  const html = '<section aria-labelledby="coming-title"><time datetime="2027-07-01T00:00:00.000Z"></time><time datetime="2027-09-01T00:00:00.000Z"></time></section>';
  assert.deepEqual(staleComingUp(html, now), ['2027-07-01T00:00:00.000Z']);
});

test('content publishing rules: draft, future blog post, scheduled status', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  assert.equal(isPublic('files', { draft: true, publishDate: '2026-01-01' }, now), false);
  assert.equal(isPublic('blog', { draft: false, publishDate: '2026-12-18' }, now), false);
  assert.equal(isPublic('files', { status: 'scheduled', publishDate: '2026-12-17T11:00:00Z' }, now), true);
});

test('orphans: needs 2 inbound links from page content; nav pages are exempt', () => {
  const page = (urlPath: string, main: string, chrome = '') => ({ urlPath, file: '', html: `<header>${chrome}</header><main>${main}</main>` });
  const pages = [
    page('/', '<a href="/a/">a</a><a href="/b/">b</a>', '<a href="/about/">About</a>'),
    page('/a/', '<a href="/b/">b</a>'),
    page('/b/', ''),
    page('/about/', ''),
  ];
  assert.deepEqual(orphans(pages).map((o: { path: string }) => o.path), ['/a/']);
});
