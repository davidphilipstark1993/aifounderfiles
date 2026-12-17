// GET /api/ops/metrics/ (scope read:metrics) → aggregate snapshot: subscribers by status, page views,
// top pages, events, affiliate clicks, new enquiries, Search Console totals, last issue. No personal data.
import { opsRoute } from '../../lib/ops/auth.js';

export const GET = opsRoute('/api/ops/metrics', 'read:metrics', async ({ supabase }) => {
  const { data, error } = await supabase.rpc('ops_snapshot');
  if (error) return [500, { ok: false, error: 'snapshot unavailable (is migration 007 applied?)' }];
  return [200, { ok: true, version: process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev', snapshot: data }];
});
