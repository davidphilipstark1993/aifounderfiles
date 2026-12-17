// GET  /api/ops/revenue/                   (scope read:metrics)   → monthly P&L in GBP + the latest entries
// POST /api/ops/revenue/ {kind, ...fields} (scope write:revenue)  → add a revenue or cost entry (with evidence)
//   kind "revenue": date, stream, description, gross, fees?, currency, status, source_ref?, evidence_url?
//   kind "cost":    date, category, vendor, description?, amount, currency, recurring?, evidence_url?
import { opsRoute } from '../../lib/ops/auth.js';
import { checkCost, checkRevenue } from '../../lib/ops/ledger.js';

export const GET = opsRoute('/api/ops/revenue', 'read:metrics', async ({ supabase }) => {
  const [pnl, rev, cost] = await Promise.all([
    supabase.from('v_monthly_pnl').select('*').order('month', { ascending: false }).limit(24),
    supabase.from('revenue_entries').select('*').order('date', { ascending: false }).limit(50),
    supabase.from('cost_entries').select('*').order('date', { ascending: false }).limit(50),
  ]);
  if (pnl.error || rev.error || cost.error) return [500, { ok: false, error: (pnl.error ?? rev.error ?? cost.error)!.message }];
  return [200, { ok: true, pnl: pnl.data, revenue: rev.data, costs: cost.data }];
});

export const POST = opsRoute('/api/ops/revenue', 'write:revenue', async ({ request, supabase }) => {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = b.kind === 'cost' ? 'cost' : b.kind === 'revenue' ? 'revenue' : null;
  if (!kind) return [400, { ok: false, error: 'kind must be "revenue" or "cost"' }];
  const checked = kind === 'revenue' ? checkRevenue(b) : checkCost(b);
  if (!checked.ok) return [400, { ok: false, error: checked.error }];
  const { data, error } = await supabase.from(kind === 'revenue' ? 'revenue_entries' : 'cost_entries').insert(checked.value).select('id');
  if (error) return [error.code === '23505' ? 409 : 500, { ok: false, error: error.message }];
  return [201, { ok: true, id: data[0].id }, `${kind} entry added`];
});
