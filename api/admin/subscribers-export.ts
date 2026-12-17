// GET /api/admin/subscribers-export/ → CSV of subscribers, for the signed-in admin only.
// Streams straight to the admin's browser: never written to disk, the repo or a workflow artifact.
import { isAdmin } from '../../lib/newsletter/admin-auth.js';
import { adminClient } from '../../lib/newsletter/supabase.js';
import { flagEnabled } from '../../lib/ops/privacy.js';

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  // Neutralise spreadsheet formulas (CSV injection) and quote everything.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};
export const toCsv = (rows: Record<string, unknown>[], cols: string[]) => [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\r\n') + '\r\n';

export async function GET(request: Request): Promise<Response> {
  if (!isAdmin(request)) return new Response('Not signed in.', { status: 401, headers: { 'Cache-Control': 'no-store' } });
  const supabase = adminClient();
  const doi = await flagEnabled(supabase, 'double_opt_in', false);
  const cols = ['email', 'status', 'source', 'consent_at', 'created_at', 'unsubscribed_at', ...(doi ? ['confirmed_at', 'prefs'] : [])];
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('newsletter_subscribers').select(cols.join(', ')).order('created_at').range(from, from + 999);
    if (error) return new Response(`Export failed: ${error.message}`, { status: 500, headers: { 'Cache-Control': 'no-store' } });
    rows.push(...(data as unknown as Record<string, unknown>[]).map((r) => ({ ...r, prefs: r.prefs ? JSON.stringify(r.prefs) : '' })));
    if (data.length < 1000) break;
  }
  const day = new Date().toISOString().slice(0, 10);
  return new Response(toCsv(rows, cols), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="aiff-subscribers-${day}.csv"`,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}
