import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileSlugForIssue, isoWeekLabel, isoWeekStart } from '../lib/newsletter/schedule.ts';
import { isLive } from '../lib/newsletter/link-check.ts';

test('isoWeekStart is the Monday 00:00 UTC of the same ISO week', () => {
  // Sunday 20 Dec 2026 belongs to the week starting Monday 14 Dec.
  assert.equal(isoWeekStart(new Date('2026-12-20T23:59:00Z')).toISOString(), '2026-12-14T00:00:00.000Z');
  assert.equal(isoWeekStart(new Date('2026-12-14T00:00:00Z')).toISOString(), '2026-12-14T00:00:00.000Z');
  // The 08:00, 10:00 and 13:00 Sunday slots all share one week.
  const starts = ['08:00', '10:00', '13:00', '23:28'].map((t) => isoWeekStart(new Date(`2026-12-20T${t}:00Z`)).getTime());
  assert.equal(new Set(starts).size, 1);
});

test('isoWeekLabel handles year boundaries', () => {
  assert.equal(isoWeekLabel(new Date('2026-12-20T12:00:00Z')), '2026-W51');
  assert.equal(isoWeekLabel(new Date('2027-01-03T12:00:00Z')), '2026-W53');
  assert.equal(isoWeekLabel(new Date('2027-01-04T12:00:00Z')), '2027-W01');
});

test('fileSlugForIssue reads the slug from the PDF name or a note', () => {
  assert.equal(fileSlugForIssue({ pdf_name: 'file-005-tony-dinh-typingmind.pdf' }), 'tony-dinh-typingmind');
  assert.equal(fileSlugForIssue({ pdf_name: 'whatever.pdf', note: 'Read it at https://aifounderfiles.com/files/pieter-levels/' }), 'pieter-levels');
  assert.equal(fileSlugForIssue({ pdf_name: 'issue.pdf' }), undefined);
});

test('isLive: 200 is live, 404 or a network failure is not', async () => {
  const at = (status: number) => (async () => new Response(null, { status })) as typeof fetch;
  assert.deepEqual(await isLive('https://x.test/', at(200)), { ok: true, status: 200 });
  assert.deepEqual(await isLive('https://x.test/', at(404)), { ok: false, status: 404 });
  assert.deepEqual(await isLive('https://x.test/', (async () => { throw new Error('down'); }) as typeof fetch), { ok: false, status: 0 });
});
