import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBuilt, checkFile, hasFigure } from '../scripts/checks/citations.mjs';

const item = (body: string, data: Record<string, unknown> = {}) => ({ slug: 'x', body, data: { sources: [{ id: 'a', title: 'A', url: 'https://a.test/' }], ...data } });

test('citation check: figures are recognised, dates and names are not', () => {
  for (const t of ['$5 a month', '12 million visitors', '40%', '1,000 stars', 'about 53 people']) assert.ok(hasFigure(t), t);
  for (const t of ['On 30 November 2022', 'March 2023', 'GPT-4 and Claude', 'File #011', 'two people', 'the 2010s']) assert.ok(!hasFigure(t), t);
});

test('citation check: fails on a missing, broken or mistyped citation, and on an unlisted unconfirmed figure', () => {
  assert.deepEqual(checkFile(item('He made $5[^a:claim].')).errors, []);
  assert.match(checkFile(item('He made $5.')).errors[0], /without a citation/);
  assert.match(checkFile(item('| x | y |\n|---|---|\n| a | $5 |')).errors[0], /without a citation/);
  assert.match(checkFile(item('He made $5[^b].')).errors[0], /no matching source/);
  assert.match(checkFile(item('He made $5[^a:maybe].')).errors[0], /unknown label/);
  assert.match(checkFile(item('He made $5[^a]. Then[^A b].')).errors[0], /mistyped/);
  assert.match(checkFile(item('He made $5[^unconfirmed].')).errors[0], /OWNER-TODO/);
  assert.deepEqual(checkFile(item('He made $5[^unconfirmed].'), 'x: $5').errors, []);
  assert.match(checkFile(item('Hi', { atAGlance: { built: 'A $5 app', copy: 'Start' } })).errors[0], /without a citation/);
});

test('citation check: built links must land somewhere', () => {
  assert.deepEqual(checkBuilt('<a href="#source-1">1</a><li id="source-1"><a href="#cite-1-1">b</a>', 'p'), ['p: link to #cite-1-1 goes nowhere']);
});
