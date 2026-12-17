// POST /api/ops/newsletter/ {issueId?} (scope run:newsletter-test) → emails a [TEST] copy of an issue to
// ADMIN_EMAILS only (default: the next issue due to send, else the newest). Never emails subscribers.
import { opsRoute } from '../../lib/ops/auth.js';
import { sendTest, type IssueRow } from '../../lib/newsletter/issues.js';

export const POST = opsRoute('/api/ops/newsletter', 'run:newsletter-test', async ({ request, supabase }) => {
  const b = (await request.json().catch(() => ({}))) as { issueId?: string };
  let query = supabase.from('newsletter_issues').select('*');
  query = b.issueId ? query.eq('id', b.issueId) : query.in('status', ['approved', 'draft']).order('status', { ascending: true }).order('issue_number', { ascending: false });
  const { data, error } = await query.limit(1);
  if (error) return [500, { ok: false, error: error.message }];
  if (!data?.length) return [404, { ok: false, error: 'no issue to test' }];
  const sent = await sendTest(supabase, data[0] as IssueRow);
  return [200, { ok: true, issue: (data[0] as IssueRow).issue_number, sentTo: sent }, `test of issue ${(data[0] as IssueRow).issue_number}`];
});
