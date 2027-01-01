// Saturday newsletter build (§12). Run with: node --import tsx scripts/newsletter/build-issue.mjs [--dry-run]
//
// 1. Picks the Founder File going live this Sunday (Europe/London), else the newest live file published in the
//    last 21 days that has no issue yet (matched by page link, PDF name, file number or title).
// 2. Builds its PDF with scripts/issue-pdf/make-pdf.py and uploads it to the `issues` bucket.
// 3. Creates the newsletter_issues row: APPROVED only if the file's factCheck.verdict is PASS and its status is
//    scheduled or published; otherwise DRAFT plus an ops-alert so the Lead reviews it on /admin/.
// The email note is assembled only from the site's own content (standfirst, "The short version", the newest
// blog posts, one live tool): no invented copy. Sunday's send workflow still link-checks before emailing.
import { stripCitations } from '../../src/lib/citations.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { loadContent } from '../lib/content.mjs';
import { select, supabaseConfigured } from '../lib/supabase-rest.mjs';
import { raiseAlert, resolveAlert } from '../lib/alert.mjs';
import { effectiveStatus } from '../../src/lib/publishing.mjs';
import { fileSlugForIssue } from '../../lib/newsletter/schedule.ts';

const SITE = (process.env.SITE_URL || 'https://aifounderfiles.com').replace(/\/$/, '');
const londonDate = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

/** The coming Sunday as a London calendar date (today, if it is Sunday). */
export function comingSunday(now = new Date()) {
  const today = new Date(`${londonDate(now)}T12:00:00Z`);
  today.setUTCDate(today.getUTCDate() + ((7 - today.getUTCDay()) % 7));
  return today.toISOString().slice(0, 10);
}

/** Fallback picks only files published this recently, so an old file is never re-sent by mistake. */
export const FALLBACK_DAYS = 21;
const normTitle = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Has this file already had an issue (sent or not)? Matches the page link, the PDF name, file number or title.
 * @param {any} file
 * @param {Array<Record<string, any>>} issues
 */
export function alreadyBuilt(file, issues) {
  const num = file.data.fileNumber;
  return issues.some(
    (i) =>
      fileSlugForIssue(i) === file.slug ||
      String(i.pdf_name ?? '').toLowerCase().includes(file.slug) ||
      (num != null && new RegExp(`(^|[^0-9])0*${num}([^0-9]|$)`).test(String(i.pdf_name ?? '').replace(/\.pdf$/i, '')) && /file|issue/i.test(String(i.pdf_name ?? ''))) ||
      (normTitle(i.title) !== '' && normTitle(i.title) === normTitle(file.data.title)),
  );
}

/**
 * files: loadContent entries. issues: existing newsletter_issues rows.
 * @param {any[]} files
 * @param {{ sunday: string, issues?: Array<Record<string, any>>, now?: Date }} opts
 */
export function pickFile(files, { sunday, issues = [], now = new Date() }) {
  const ok = (f) => ['scheduled', 'published'].includes(effectiveStatus(f.data)) && !alreadyBuilt(f, issues);
  const dueSunday = files.find((f) => ok(f) && f.data.publishDate && londonDate(new Date(f.data.publishDate)) === sunday);
  if (dueSunday) return { file: dueSunday, why: `goes live on Sunday ${sunday}` };
  const newestLive = files
    .filter((f) => ok(f) && f.public && new Date(f.data.publishDate) <= now && now - new Date(f.data.publishDate) <= FALLBACK_DAYS * 86_400_000)
    .sort((a, b) => new Date(b.data.publishDate) - new Date(a.data.publishDate))[0];
  return newestLive ? { file: newestLive, why: `newest live file not sent yet (published in the last ${FALLBACK_DAYS} days)` } : null;
}

export function approvalFor(data) {
  const status = effectiveStatus(data);
  if (!['scheduled', 'published'].includes(status)) return { approve: false, reason: `status is ${status}` };
  if (data.factCheck?.verdict !== 'PASS') return { approve: false, reason: `fact-check verdict is ${data.factCheck?.verdict ?? 'missing'} (needs PASS)` };
  return { approve: true, reason: 'fact-check PASS' };
}

const plain = (s) => stripCitations(s).replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();

/** Bullet lines of the "## The short version" section, as plain text. */
export function shortVersion(body) {
  const m = /^##\s+The short version\s*$([\s\S]*?)(?=^##\s|(?![\s\S]))/im.exec(body ?? '');
  if (!m) return [];
  return m[1].split('\n').filter((l) => /^\s*[-*]\s+/.test(l)).map((l) => `- ${plain(l.replace(/^\s*[-*]\s+/, ''))}`);
}

export function composeNote({ file, posts = [], tool = null }) {
  const parts = [];
  if (file.data.standfirst) parts.push(plain(file.data.standfirst));
  const sv = shortVersion(file.body);
  if (sv.length) parts.push(`The short version:\n${sv.join('\n')}`);
  parts.push(`Read it online: ${SITE}/files/${file.slug}/`);
  if (posts.length) parts.push(`Also on the blog:\n${posts.map((p) => `${plain(p.data.title)}: ${SITE}/blog/${p.slug}/`).join('\n')}`);
  if (tool) parts.push(`Tool of the week: ${plain(tool.data.name ?? tool.data.title)}: ${SITE}/tools/${tool.slug}/`);
  return parts.join('\n\n').slice(0, 5000);
}

export const pdfName = (file) => `file-${String(file.data.fileNumber ?? 0).padStart(3, '0')}-${file.slug}.pdf`;

const weekNo = (d) => Math.floor(d.getTime() / (7 * 86_400_000));

async function uploadPdf(local, storagePath) {
  const res = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/issues/${storagePath}`, {
    method: 'POST',
    headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/pdf', 'x-upsert': 'false' },
    body: fs.readFileSync(local),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`PDF upload failed: ${res.status}`);
}

async function insertIssue(row) {
  const res = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/newsletter_issues`, {
    method: 'POST',
    headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify(row),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Could not create the issue: ${res.status}`);
  return (await res.json())[0];
}

export async function main({ dryRun = false, now = new Date() } = {}) {
  if (!supabaseConfigured()) return console.log('::notice::Newsletter build skipped: Supabase secrets are not set.');
  const issues = await select('newsletter_issues', 'select=id,issue_number,title,status,pdf_name,note,created_at&order=issue_number.desc&limit=500');
  const approved = issues.find((i) => i.status === 'approved');
  if (approved) return console.log(`Issue #${approved.issue_number} is already approved for Sunday: nothing to build.`);
  const recentDraft = issues.find((i) => i.status === 'draft' && now - new Date(i.created_at) < 6 * 86_400_000);
  if (recentDraft) return console.log(`Issue #${recentDraft.issue_number} (draft) was created this week: nothing to build.`);

  const files = loadContent(['files'], now);
  const sunday = comingSunday(now);
  const pick = pickFile(files, { sunday, issues, now });
  if (!pick) {
    if (dryRun) return console.log(`Dry run: nothing to build for Sunday ${sunday} (a real run would raise an alert).`);
    await raiseAlert({ key: 'newsletter-build-nothing', title: 'Newsletter: no Founder File to build for Sunday', body: `No file is scheduled for Sunday ${sunday}, and no file published in the last ${FALLBACK_DAYS} days is unsent. Schedule a file (docs/CONTENT.md) or upload an issue on /admin/.` });
    return;
  }
  const { file, why } = pick;
  const posts = loadContent(['blog'], now).filter((p) => p.public).sort((a, b) => new Date(b.data.publishDate) - new Date(a.data.publishDate)).slice(0, 3);
  const tools = loadContent(['tools'], now).filter((t) => t.public).sort((a, b) => a.slug.localeCompare(b.slug));
  const tool = tools.length ? tools[weekNo(now) % tools.length] : null;
  const note = composeNote({ file, posts, tool });
  const verdict = approvalFor(file.data);
  const name = pdfName(file);
  console.log(`Picked ${file.slug} (${why}); ${verdict.approve ? 'will APPROVE' : `will create as DRAFT: ${verdict.reason}`}. PDF ${name}.`);
  if (dryRun) return console.log(`Dry run. Note:\n\n${note}`);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aiff-issue-'));
  const local = path.join(tmp, name);
  execFileSync(process.env.PYTHON || 'python3', ['scripts/issue-pdf/make-pdf.py', file.file, local], { stdio: 'inherit' });
  const storagePath = `${randomUUID()}/${name}`;
  await uploadPdf(local, storagePath);
  const issue = await insertIssue({
    title: String(file.data.title).slice(0, 140),
    note,
    pdf_path: storagePath,
    pdf_name: name,
    status: verdict.approve ? 'approved' : 'draft',
    approved_at: verdict.approve ? now.toISOString() : null,
  });
  console.log(`Issue #${issue.issue_number} created (${issue.status}).`);
  if (verdict.approve) await resolveAlert({ key: 'newsletter-build-draft', body: `Issue #${issue.issue_number} was approved automatically.` });
  else
    await raiseAlert({
      key: 'newsletter-build-draft',
      title: `Newsletter issue #${issue.issue_number} needs review (built as draft)`,
      body: `Built "${file.data.title}" (${file.slug}, ${why}) as a DRAFT because the ${verdict.reason}.\n\nIt will NOT be sent on Sunday unless approved. Review the PDF and note at ${SITE}/admin/ and approve it there if the file is ready, or record a PASS verdict first (docs/CONTENT.md).`,
    });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main({ dryRun: process.argv.includes('--dry-run') }).catch(async (err) => {
    console.error(`Newsletter build failed: ${err.message}`);
    process.exitCode = 1;
  });
}
