import test from 'node:test';
import assert from 'node:assert/strict';
import { backlinks, citationsIn, citedHtml, citer, stripCitations } from '../src/lib/citations.mjs';

const sources = [
  { id: 'his-site', title: 'His "site"', url: 'https://a.test/' },
  { id: 'news', title: 'News', url: 'https://b.test/' },
];

test('citations: markers become numbered links with their own ids, and labels are short', () => {
  const html = citedHtml('12 million[^his-site:claim] and 4 <b>[^news] again[^his-site]', citer(sources));
  assert.match(html, /founder’s claim<\/span><sup class="cite" id="cite-1-1"><a href="#source-1" aria-label="Source 1: His &quot;site&quot;">1</);
  assert.match(html, /id="cite-2-1"/);
  assert.match(html, /id="cite-1-2"/);
  assert.match(html, /4 &lt;b&gt;/);
  assert.match(citedHtml('9[^unconfirmed]', citer(sources)), />unconfirmed</);
});

test('citations: an unknown source or label stops the build', () => {
  assert.throws(() => citedHtml('x[^nope]', citer(sources)), /no matching source id/);
  assert.throws(() => citedHtml('x[^news:maybe]', citer(sources)), /unknown label/);
});

test('citations: every citation has a way back, box first then body', () => {
  assert.deepEqual(backlinks(sources, 'a[^news]', 'b[^his-site] c[^his-site:claim] d[^news]'), [
    ['cite-1-1', 'cite-1-2'],
    ['glance-2-1', 'cite-2-1'],
  ]);
});

test('citations: markers are removed cleanly for email, PDF and word counts', () => {
  assert.equal(stripCitations('$5[^news:reported], then **12**[^unconfirmed].'), '$5, then **12** (unconfirmed).');
  assert.deepEqual(citationsIn('a[^news:checked]'), [{ id: 'news', label: 'checked' }]);
});
