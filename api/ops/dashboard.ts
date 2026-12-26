// GET /api/ops/dashboard/                    → live commercial figures (JSON)
// GET /api/ops/dashboard/?format=md          → the same as Markdown, in {markdown}
// GET /api/ops/dashboard/?week=latest|2026-W52 → a saved weekly summary (JSON and Markdown)
// Scope read:billing.
import { opsRoute } from '../../lib/ops/auth.js';
import { dbError } from '../../lib/ops/records.js';
import { commercialMarkdown } from '../../lib/ops/summary.mjs';

export const GET = opsRoute('/api/ops/dashboard', 'read:billing', async ({ request, supabase }) => {
  const q = new URL(request.url).searchParams;
  const week = q.get('week');
  if (week) {
    let query = supabase.from('commercial_summaries').select('*').order('week', { ascending: false }).limit(1);
    if (week !== 'latest') query = query.eq('week', week);
    const { data, error } = await query;
    if (error) return dbError(error);
    return data.length ? [200, { ok: true, ...data[0] }] : [404, { ok: false, error: 'no summary saved for that week' }];
  }
  const { data, error } = await supabase.rpc('commercial_dashboard');
  if (error) return dbError(error);
  return [200, q.get('format') === 'md' ? { ok: true, markdown: commercialMarkdown(data, 'live') } : { ok: true, dashboard: data }];
});
