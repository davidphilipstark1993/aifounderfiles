// Weekly newsletter send. Run by .github/workflows/weekly-newsletter-send.yml (Sundays 08:00, 10:00 and 13:00 UTC).
//
//   tsx scripts/newsletter/weekly-send.ts                  send the oldest APPROVED PDF issue
//   tsx scripts/newsletter/weekly-send.ts --dry-run        report what would be sent, send nothing
//   tsx scripts/newsletter/weekly-send.ts --test           send ONE copy to ADMIN_EMAILS, record nothing
//   tsx scripts/newsletter/weekly-send.ts --resume         finish a send that stopped part-way
//   tsx scripts/newsletter/weekly-send.ts --final-attempt  (the last Sunday slot) also email "nothing approved"
//
// GitHub runs scheduled jobs hours late, so Sunday has three slots. Only one issue goes out per ISO week:
// once an issue has been sent this week, later runs say "already sent this week" and exit 0.
// Before emailing anyone it checks that the issue's PDF and its Founder File page are live (HTTP 200).
//
// Issues are uploaded and approved on the admin page (/admin/). Approving IS the go-ahead for Sunday.
import fs from 'node:fs';
import { adminClient } from '../../lib/newsletter/supabase.js';
import { notifyAdmin } from '../../lib/newsletter/sendgrid.js';
import { SITE_URL } from '../../lib/newsletter/env.js';
import { MAX_AGE_DAYS, pdfUrl, sendIssue, sendTest, type IssueRow } from '../../lib/newsletter/issues.js';
import { fileSlugForIssue, isoWeekLabel, isoWeekStart } from '../../lib/newsletter/schedule.js';
import { isLive } from '../../lib/newsletter/link-check.js';
import { raiseAlert, resolveAlert } from '../lib/alert.mjs';

const args = new Set(process.argv.slice(2));
const flag = (name: string) => args.has(`--${name}`);
const ALERT_KEY = 'weekly-newsletter-send';

/** Raises the ops-alert issue (and emails admins) and tells the workflow not to raise a second one. */
async function fail(title: string, body: string) {
  console.error(`${title}\n${body}`);
  await raiseAlert({ key: ALERT_KEY, title, body });
  if (process.env.ALERT_RAISED_FILE) fs.writeFileSync(process.env.ALERT_RAISED_FILE, '1');
  process.exitCode = 1;
}

async function main() {
  const supabase = adminClient();
  const scheduledSend = !flag('dry-run') && !flag('test') && !flag('resume');

  // One issue per week, however many of Sunday's slots run.
  if (scheduledSend) {
    const { data: sentThisWeek, error } = await supabase
      .from('newsletter_issues')
      .select('issue_number, title, sent_at')
      .eq('status', 'sent')
      .gte('sent_at', isoWeekStart().toISOString())
      .limit(1);
    if (error) throw new Error(`Could not check this week's sends: ${error.message}`);
    if (sentThisWeek?.length) {
      console.log(`Issue #${sentThisWeek[0].issue_number} was already sent this week (${isoWeekLabel()}, at ${sentThisWeek[0].sent_at}). Nothing to do.`);
      return;
    }
  }

  const { data, error } = await supabase.from('newsletter_issues').select('*').in('status', ['approved', 'sending', 'failed']).order('approved_at', { ascending: true });
  if (error) throw new Error(`Could not load issues: ${error.message}`);
  const open = (data ?? []) as IssueRow[];

  // An interrupted send blocks everything else until you resume it, so nobody is emailed twice.
  const stuck = open.find((i) => i.status !== 'approved');
  if (stuck && !flag('resume')) {
    const msg = `A previous send of issue #${stuck.issue_number} "${stuck.title}" did not finish (status: ${stuck.status}, ${stuck.sent_count}/${stuck.recipient_count} sent).\n${stuck.error ? `Error: ${stuck.error}\n` : ''}\nNothing was sent now, to avoid emailing anyone twice. Check SendGrid's activity feed, then run the workflow with "resume" ticked (or press Resume on the admin page).`;
    await fail('Newsletter NOT sent: previous send incomplete', msg);
    return;
  }

  const issue = flag('resume') ? stuck : open.find((i) => i.status === 'approved');
  if (!issue) {
    const why = flag('resume') ? 'There is no interrupted send to resume.' : 'No issue is approved for sending.';
    console.log(why);
    // Three Sunday slots: only the last one (or a manual run) emails about it, so admins get one note, not three.
    if ((!scheduledSend && !flag('dry-run')) || flag('final-attempt')) {
      await notifyAdmin('Newsletter not sent: nothing approved', `${why}\n\nUpload a PDF and approve it at ${SITE_URL}/admin/ before Sunday.`);
    }
    return;
  }

  console.log(`Issue #${issue.issue_number}: ${issue.title} (${issue.status})`);

  // Ordering guard: never email a link to a page that isn't live (issue #005 went out on 15 Nov 2026 while its page was a 404).
  const links = [{ what: 'PDF', url: pdfUrl(supabase, issue.pdf_path) }];
  const slug = fileSlugForIssue(issue);
  if (slug) links.push({ what: 'Founder File page', url: `${SITE_URL}/files/${slug}/` });
  else console.log('::warning::Could not tell which Founder File page this issue belongs to (name the PDF file-NNN-<slug>.pdf), so only the PDF was checked.');
  const dead: string[] = [];
  for (const l of links) {
    const r = await isLive(l.url);
    console.log(`Link check: ${l.what} → ${r.status || 'no answer'}`);
    if (!r.ok) dead.push(`${l.what} ${l.url} answered ${r.status || 'nothing'}`);
  }

  if (flag('dry-run')) {
    console.log(dead.length ? `Dry run: WOULD NOT send, because:\n${dead.join('\n')}` : 'Dry run: nothing sent or recorded.');
    return;
  }

  if (flag('test')) {
    if (dead.length) console.log(`::warning::A real send would be blocked: ${dead.join('; ')}`);
    const n = await sendTest(supabase, issue);
    console.log(`Test copy sent to ${n} admin address(es). Nothing recorded.`);
    return;
  }

  if (dead.length) {
    await fail(
      `Newsletter NOT sent: issue #${issue.issue_number} links to a page that is not live`,
      `${dead.join('\n')}\n\nPublish the Founder File (or fix the PDF) first. The issue is still approved, so the next Sunday slot, or a manual run of the workflow, will send it once the page answers 200.`,
    );
    return;
  }

  const approvedAt = issue.approved_at ? new Date(issue.approved_at) : new Date(issue.created_at);
  const ageDays = (Date.now() - approvedAt.getTime()) / 86_400_000;
  if (!flag('resume') && ageDays > MAX_AGE_DAYS) {
    const msg = `Issue #${issue.issue_number} "${issue.title}" was approved ${Math.floor(ageDays)} days ago, so it was not emailed automatically.\n\nTo send it anyway, press "Send now" on the admin page.`;
    console.log(msg);
    if (flag('final-attempt') || (!scheduledSend && !flag('dry-run'))) await notifyAdmin('Newsletter not sent: approval is stale', msg);
    return;
  }

  const result = await sendIssue(issue.id, { resume: flag('resume') });
  console.log(result.message);
  if (!result.ok) {
    if (/Another send|already sent/i.test(result.message)) return; // a parallel run won the claim: not a failure
    if (/no active subscribers/i.test(result.message)) {
      await notifyAdmin('Newsletter not sent', result.message);
      return;
    }
    await fail('Newsletter send failed', result.message);
    return;
  }
  await resolveAlert({ key: ALERT_KEY, body: `Issue #${issue.issue_number} was sent (${isoWeekLabel()}).` });
}

main().catch(async (err) => {
  const detail = err instanceof Error ? (err.stack ?? err.message) : String(err);
  const paused = /fetch failed|ENOTFOUND|getaddrinfo/i.test(detail);
  await fail(
    paused ? 'Newsletter send CRASHED: Supabase unreachable (paused?)' : 'Newsletter send CRASHED',
    `${detail}${paused ? '\n\nThe Supabase project rmheearjtbclgsymtfoh may be paused. Restore it (Supabase MCP restoreProject, or the dashboard), then run the workflow again.' : ''}`,
  );
});
