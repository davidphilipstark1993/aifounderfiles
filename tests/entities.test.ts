import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildIndex, thinEntityUrls, thinCategoryUrls, fileFounderNames } from '../src/lib/entity-index.mjs';
import { autolinkTree, pageUrlFor, targetsFrom, MAX_LINKS } from '../src/lib/remark-autolink.mjs';
import { entitiesFor, shortLines, sentences, isSingleCompany } from '../scripts/seed/entities-from-files.mjs';
import { checkTypeRules, duplicateIntents } from '../scripts/checks/editorial.mjs';

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

function fixture(entries: Record<string, string>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aiff-ent-'));
  for (const [rel, text] of Object.entries(entries)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}
const FILE = `---\ntitle: T\nfileNumber: 1\npublishDate: 2026-10-01\ndraft: false\nfounder: { name: "Jane Doe", role: CEO }\ncompany: { name: Acme, sector: Retail }\n---\nBody`;
const founder = (summary: string, sources: number, status = 'published') =>
  `---\nname: Jane Doe\nroles: [CEO]\nsummary: "${summary}"\nstatus: ${status}\nlastVerified: 2026-12-01\nsources:\n${Array.from({ length: sources }, (_, i) => `  - { title: S${i}, url: "https://e.com/${i}" }`).join('\n')}\n---\n`;

test('anti-thin: 150+ words, 2+ sources and a related public file make a founder page indexable', () => {
  const ok = buildIndex({ root: fixture({ 'files/jane.md': FILE, 'founders/jane-doe.md': founder(words(150), 2) }) });
  const e = ok.byUrl.get('/founders/jane-doe/')!;
  assert.equal(e.indexable, true);
  assert.deepEqual(e.related.files, ['jane']);
  for (const [summary, sources, files] of [[words(149), 2, true], [words(150), 1, true], [words(150), 2, false]] as const) {
    const idx = buildIndex({ root: fixture({ ...(files ? { 'files/jane.md': FILE } : {}), 'founders/jane-doe.md': founder(summary, sources) }) });
    assert.equal(idx.byUrl.get('/founders/jane-doe/')!.indexable, false);
    assert.ok(thinEntityUrls(idx).has('/founders/jane-doe/'));
  }
});

test('draft entities are not in the index at all', () => {
  const idx = buildIndex({ root: fixture({ 'files/jane.md': FILE, 'founders/jane-doe.md': founder(words(200), 3, 'draft') }) });
  assert.equal(idx.byUrl.has('/founders/jane-doe/'), false);
});

test('tool categories under the minimum are thin', () => {
  const tool = (slug: string, cat: string) => `---\nname: ${slug}\ncategory: [${cat}]\nstatus: published\n---\n`;
  const idx = buildIndex({ root: fixture({ 'tools/a.md': tool('Aaaa', 'automation'), 'tools/b.md': tool('Bbbb', 'automation'), 'tools/c.md': tool('Cccc', 'analytics') }) });
  assert.deepEqual([...thinCategoryUrls(2, idx)], ['/tools/category/analytics/']);
});

test('founder names from files: people list, "(alias)" asides, withheld names', () => {
  assert.deepEqual(fileFounderNames({ founder: { name: 'X', people: [{ name: 'Dario Amodei' }, { name: 'Daniela Amodei' }] } }), ['Dario Amodei', 'Daniela Amodei']);
  assert.deepEqual(fileFounderNames({ founder: { name: 'Maarten (surname withheld)' } }), ['Maarten']);
  assert.deepEqual(fileFounderNames({ founder: { name: 'Robert Smith (Bob Smith)' } }), ['Robert Smith', 'Bob Smith']);
});

test('auto-link: first mention only, skips headings, links and Sources, never self, capped', () => {
  const targets = [{ name: 'Jane Doe', url: '/founders/jane-doe/' }, { name: 'Acme', url: '/companies/acme/' }];
  const tree = {
    type: 'root',
    children: [
      { type: 'heading', depth: 2, children: [{ type: 'text', value: 'Jane Doe' }] },
      { type: 'paragraph', children: [{ type: 'text', value: 'Jane Doe founded Acme. Jane Doe and Acmeish.' }] },
      { type: 'paragraph', children: [{ type: 'link', url: '/x', children: [{ type: 'text', value: 'Acme' }] }] },
      { type: 'blockquote', children: [{ type: 'paragraph', children: [{ type: 'text', value: 'Quoted Acme' }] }] },
      { type: 'heading', depth: 2, children: [{ type: 'text', value: 'Sources' }] },
      { type: 'paragraph', children: [{ type: 'text', value: 'Acme' }] },
    ],
  };
  assert.equal(autolinkTree(tree, targets, '/files/jane/'), 2);
  const p = tree.children[1].children as { type: string; url?: string; value?: string }[];
  assert.deepEqual(p.filter((c) => c.type === 'link').map((c) => c.url), ['/founders/jane-doe/', '/companies/acme/']);
  assert.equal(tree.children[0].children[0].type, 'text');
  assert.equal((tree.children[3] as { children: { children: { type: string }[] }[] }).children[0].children[0].type, 'text');
  assert.equal(tree.children[5].children[0].type, 'text');
  const self = { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', value: 'Jane Doe' }] }] };
  assert.equal(autolinkTree(self, targets, '/founders/jane-doe/'), 0);
  const many = Array.from({ length: 12 }, (_, i) => ({ name: `Name${i}x`, url: `/tools/t${i}/` }));
  const big = { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', value: many.map((m) => m.name).join(', ') }] }] };
  assert.equal(autolinkTree(big, many, undefined), MAX_LINKS);
  assert.equal(pageUrlFor('/abs/src/content/files/jane.md'), '/files/jane/');
  assert.equal(pageUrlFor('/abs/src/content/comparisons/a-vs-b.mdx'), '/compare/a-vs-b/');
  assert.deepEqual(targetsFrom({ entities: [{ collection: 'founders', indexable: false, names: ['Jane Doe'], url: '/f/' }] } as never), []);
});

test('seed copies, never invents, and always writes drafts', () => {
  const body = '## The short version\n\n- **Who:** Jane, founder of [Acme](https://acme.com)\n- **What:** sells widgets\n\n## Next\n';
  assert.deepEqual(shortLines(body), { who: 'Jane, founder of Acme', what: 'sells widgets' });
  assert.equal(sentences('a thing', 'Another one.'), 'A thing. Another one.');
  const data = { publishDate: '2026-10-01', founder: { name: 'Jane Doe', role: 'CEO' }, company: { name: 'Acme', sector: 'Retail', funding: 'Undisclosed', hq: 'Leeds' }, sources: [{ title: 's', url: 'https://e.com' }] };
  const out = entitiesFor('jane', data, body);
  assert.equal(out.founders[0].data.status, 'draft');
  assert.equal(out.companies[0].data.status, 'draft');
  assert.equal('funding' in out.companies[0].data, false); // "Undisclosed" is not a value
  assert.equal(out.companies[0].data.hq, 'Leeds');
  assert.equal(out.founders[0].data.summary, 'Jane, founder of Acme. Sells widgets.');
  assert.equal(isSingleCompany('Withheld (Dutch firm)'), false);
  assert.equal(isSingleCompany('OpenAI, Anthropic'), false);
});

test('directory quality rules', () => {
  const now = new Date('2026-12-17');
  const fresh = '2026-12-01';
  const stale = '2026-08-01';
  const tool = { collection: 'tools', slug: 't', data: { pricing: [{ plan: 'Pro', sourceUrl: 'https://x', verifiedDate: stale }], affiliate: { slug: 't', disclosed: false } } };
  const tp = checkTypeRules(tool, now);
  assert.ok(tp.some((p) => /not verified/.test(p)));
  assert.ok(tp.some((p) => /disclosed/.test(p)));
  assert.deepEqual(checkTypeRules({ collection: 'tools', slug: 't', data: { pricing: [{ plan: 'Pro', sourceUrl: 'https://x', verifiedDate: fresh }] } }, now), []);
  const cmp = { collection: 'comparisons', slug: 'c', data: { toolA: 'a', toolB: 'a', criteria: [], verdicts: [] } };
  assert.equal(checkTypeRules(cmp, now).length, 3);
  const idea = { collection: 'ideas', slug: 'i', data: { evidence: [], steps: [{}], timeToFirstRevenue: '' } };
  assert.equal(checkTypeRules(idea, now).length, 3);
  const dupes = duplicateIntents([
    { collection: 'ideas', slug: 'a', data: { searchIntent: 'AI newsletter business' } },
    { collection: 'comparisons', slug: 'b', data: { searchIntent: 'ai newsletter business ' } },
  ]);
  assert.equal(dupes.length, 1);
});
