import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { effectiveStatus, isLive, isTeaser, londonDayStart } from '../src/lib/publishing.mjs';
import { publicSet, urlsOf } from '../scripts/publish/public-set.mjs';
import { scaffold } from '../scripts/new-content.mjs';
import { retiredWithoutRedirect } from '../scripts/checks/editorial.mjs';
import { indexNow } from '../scripts/publish/rebuild.mjs';

test('status falls back to the draft flag', () => {
  assert.equal(effectiveStatus({ draft: true }), 'draft');
  assert.equal(effectiveStatus({ draft: false }), 'published');
  assert.equal(effectiveStatus({}), 'published');
  assert.equal(effectiveStatus({ draft: true, status: 'scheduled' }), 'scheduled');
});

test('a day starts at 00:00 Europe/London, in winter and in summer time', () => {
  assert.equal(londonDayStart('2026-12-20').toISOString(), '2026-12-20T00:00:00.000Z'); // GMT
  assert.equal(londonDayStart('2027-06-20').toISOString(), '2027-06-19T23:00:00.000Z'); // BST
});

test('scheduled content goes live exactly at London midnight on its date', () => {
  const data = { status: 'scheduled', publishDate: new Date('2027-06-20') };
  assert.equal(isLive('files', data, new Date('2027-06-19T22:59:59Z')), false);
  assert.equal(isTeaser('files', data, new Date('2027-06-19T22:59:59Z')), true);
  assert.equal(isLive('files', data, new Date('2027-06-19T23:00:00Z')), true);
  assert.equal(isTeaser('files', data, new Date('2027-06-19T23:00:00Z')), false);
  // winter boundary
  const w = { status: 'scheduled', publishDate: new Date('2026-12-20') };
  assert.equal(isLive('files', w, new Date('2026-12-19T23:59:59Z')), false);
  assert.equal(isLive('files', w, new Date('2026-12-20T00:00:00Z')), true);
});

test('earlyRead publishes a scheduled file early; never a blog post', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  assert.equal(isLive('files', { status: 'scheduled', publishDate: new Date('2026-12-27'), earlyRead: true }, now), true);
  assert.equal(isLive('blog', { status: 'scheduled', publishDate: new Date('2026-12-27'), earlyRead: true }, now), false);
});

test('published: future Founder Files are early reads (unchanged); future posts wait', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  assert.equal(isLive('files', { draft: false, publishDate: new Date('2026-12-27') }, now), true);
  assert.equal(isLive('blog', { draft: false, publishDate: new Date('2026-12-27') }, now), false);
  assert.equal(isLive('files', { status: 'retired', publishDate: new Date('2026-01-01') }, now), false);
  assert.equal(isLive('files', { draft: true, publishDate: new Date('2026-01-01') }, now), false);
});

test('public set: changes when a scheduled date passes, includes teasers, and hashes stably', () => {
  const items = [
    { collection: 'files', slug: 'a', url: '/files/a/', public: true, data: { publishDate: new Date('2026-12-01') } },
    { collection: 'files', slug: 'b', url: '/files/b/', public: false, data: { status: 'scheduled', publishDate: new Date('2026-12-20') } },
  ];
  const before = publicSet(items, new Date('2026-12-19T12:00:00Z'));
  assert.deepEqual(before.entries, ['/files/a/|2026-12-01', 'teaser:files/b|2026-12-20']);
  assert.deepEqual(urlsOf(before), ['/files/a/']);
  assert.equal(before.hash, publicSet(items, new Date('2026-12-19T13:00:00Z')).hash);
  const after = publicSet([items[0], { ...items[1], public: true }], new Date('2026-12-20T01:00:00Z'));
  assert.notEqual(after.hash, before.hash);
  assert.deepEqual(urlsOf(after), ['/files/a/', '/files/b/']);
});

test('scaffold makes a draft from the template and never overwrites', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aiff-'));
  fs.mkdirSync(path.join(root, 'src/content/blog'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/content/blog/_template-blog-post.md'), '---\ntitle: "T"\npublishDate: 2020-01-01\ndraft: false\n---\nBody\n');
  const f = scaffold('blog', 'test-post', { root, today: new Date('2026-12-17') });
  const text = fs.readFileSync(f, 'utf8');
  assert.match(text, /draft: true/);
  assert.match(text, /publishDate: 2026-12-17/);
  assert.throws(() => scaffold('blog', 'test-post', { root }), /already exists/);
  assert.throws(() => scaffold('blog', 'Bad Slug', { root }), /lowercase/);
  assert.throws(() => scaffold('nope', 'x', { root }), /Unknown type/);
});

test('retired content needs a permanent redirect', () => {
  const items = [{ collection: 'files', slug: 'old', url: '/files/old/', data: { status: 'retired' } }];
  assert.equal(retiredWithoutRedirect(items, []).length, 1);
  assert.equal(retiredWithoutRedirect(items, [{ source: '/files/old/', destination: '/archive/', permanent: true }]).length, 0);
  assert.equal(retiredWithoutRedirect(items, [{ source: '/files/old', destination: '/', statusCode: 302 }]).length, 1);
});

test('IndexNow payload uses the key file location', async () => {
  let body: { host: string; key: string; keyLocation: string; urlList: string[] } | undefined;
  const n = await indexNow(['/files/a/'], { key: 'k'.repeat(32), fetchImpl: (async (_u: string, init: RequestInit) => { body = JSON.parse(String(init.body)); return new Response(null, { status: 202 }); }) as unknown as typeof fetch });
  assert.equal(n, 1);
  assert.equal(body?.host, 'aifounderfiles.com');
  assert.equal(body?.keyLocation, 'https://aifounderfiles.com/indexnow-key.txt');
  assert.deepEqual(body?.urlList, ['https://aifounderfiles.com/files/a/']);
});
