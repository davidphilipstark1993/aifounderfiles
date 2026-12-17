// POST /api/ops/conversions/ {rows: [{date, slug, programme, orders, revenue, currency, source?, note?}]}
// (scope write:conversions). Copied from the network's own report: never estimated. Re-posting the same
// date/slug/programme/source updates the row (unique index from migration 006).
import { opsRoute } from '../../lib/ops/auth.js';
import { checkConversion } from '../../lib/ops/ledger.js';

export const POST = opsRoute('/api/ops/conversions', 'write:conversions', async ({ request, supabase }) => {
  const b = (await request.json().catch(() => ({}))) as { rows?: unknown };
  if (!Array.isArray(b.rows) || b.rows.length === 0 || b.rows.length > 500) return [400, { ok: false, error: 'rows must be an array of 1–500 entries' }];
  const rows: Record<string, unknown>[] = [];
  for (const [i, r] of b.rows.entries()) {
    const c = checkConversion((r ?? {}) as Record<string, unknown>);
    if (!c.ok) return [400, { ok: false, error: `rows[${i}]: ${c.error}` }];
    rows.push(c.value);
  }
  const { error } = await supabase.from('affiliate_conversions').upsert(rows, { onConflict: 'date,slug,programme,source' });
  if (error) return [500, { ok: false, error: error.message }];
  return [200, { ok: true, saved: rows.length }, `${rows.length} conversion row(s)`];
});
