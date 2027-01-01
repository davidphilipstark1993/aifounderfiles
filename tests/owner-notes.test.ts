// Fixtures below are fake, clearly labelled test data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unansweredNotes } from '../scripts/checks/owner-notes.mjs';

const post = (data: Record<string, unknown>, body = 'TEST body.') => ({ collection: 'blog', slug: 'test', file: 'test.md', data, body });

test('owner notes: a draft may contain one', () => {
  assert.deepEqual(unansweredNotes([post({ draft: true }, '[DAVID: TEST?]')]), []);
});

test('owner notes: a published or scheduled post may not, whatever its date, in the text or the frontmatter', () => {
  assert.equal(unansweredNotes([post({ draft: false }, 'Text [DAVID: TEST?] text.')]).length, 1);
  assert.equal(unansweredNotes([post({ status: 'scheduled', publishDate: '2099-01-01' }, '[ david : TEST?]')]).length, 1);
  assert.equal(unansweredNotes([post({ draft: false, description: '[DAVID: TEST?]' })]).length, 1);
  assert.equal(unansweredNotes([post({ draft: false }, 'Unclosed [DAVID: TEST')]).length, 1);
  assert.deepEqual(unansweredNotes([post({ draft: false }, 'By [David Stark](https://example.test).')]), []);
});
