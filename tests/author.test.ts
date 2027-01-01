import test from 'node:test';
import assert from 'node:assert/strict';
import { authorLd, bylineName, resolveAuthor, type Author } from '../src/lib/author.ts';

const blank: Author = { name: '', role: '', bio: '', photo: '', links: [], humanChecks: '' };
const person: Author = { ...blank, name: 'Test Person', bio: 'Writes tests.', links: [{ label: 'Site', url: 'https://example.test/' }] };

test('author: nobody is named until both a name and a bio are filled in', () => {
  assert.equal(resolveAuthor(blank), null);
  assert.equal(resolveAuthor({ ...blank, name: 'Test Person' }), null);
  assert.equal(resolveAuthor(person), person);
  assert.equal(bylineName('AI Founder Files', null), 'AI Founder Files');
  assert.equal(authorLd('AI Founder Files', null)['@type'], 'Organization');
});

test('author: once filled in, bylines and structured data name the person, with only the details given', () => {
  assert.equal(bylineName('AI Founder Files', person), 'Test Person');
  assert.equal(bylineName('Guest Writer', person), 'Guest Writer');
  const ld = authorLd('AI Founder Files', person) as Record<string, unknown>;
  assert.equal(ld['@type'], 'Person');
  assert.deepEqual(ld.sameAs, ['https://example.test/']);
  assert.ok(!('image' in ld) && !('jobTitle' in ld));
});
