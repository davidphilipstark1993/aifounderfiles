// /api/admin/revenue/: GET → monthly P&L (GBP) + latest entries; POST {kind: revenue|cost, ...} → add one.
import { isAdmin } from '../../lib/newsletter/admin-auth.js';
import { adminClient } from '../../lib/newsletter/supabase.js';
import { adminWrite } from '../../lib/ops/admin-write.js';
import { checkCost, checkRevenue } from '../../lib/ops/ledger.js';

const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function GET(request: Request): Promise<Response> {
  if (!isAdmin(request)) return json({ ok: false, error: 'Not signed in.' }, 401);
  const s = adminClient();
  const [pnl, rev, cost] = await Promise.all([
    s.from('v_monthly_pnl').select('*').order('month', { ascending: false }).limit(24),
    s.from('revenue_entries').select('*').order('date', { ascending: false }).limit(100),
    s.from('cost_entries').select('*').order('date', { ascending: false }).limit(100),
  ]);
  if (pnl.error || rev.error || cost.error) return json({ ok: false, error: 'The ledger is unavailable until migration 005 is applied.' }, 503);
  return json({ ok: true, pnl: pnl.data, revenue: rev.data, costs: cost.data });
}

export const POST = adminWrite('/api/admin/revenue', async (request) => {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = b.kind === 'cost' ? 'cost' : 'revenue';
  const checked = kind === 'revenue' ? checkRevenue({ ...b, created_by: 'admin' }) : checkCost(b);
  if (!checked.ok) return json({ ok: false, error: checked.error }, 400);
  const { error } = await adminClient().from(kind === 'revenue' ? 'revenue_entries' : 'cost_entries').insert(kind === 'revenue' ? { ...checked.value, created_by: 'admin' } : checked.value);
  return error ? json({ ok: false, error: error.message }, error.code === '23505' ? 409 : 500) : json({ ok: true });
});
