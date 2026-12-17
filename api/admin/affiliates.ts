// GET /api/admin/affiliates/ → the registry (public file), 30-day clicks per link, and recorded conversions.
import { isAdmin } from '../../lib/newsletter/admin-auth.js';
import { adminClient } from '../../lib/newsletter/supabase.js';
import { loadAffiliates } from '../../lib/affiliates/registry.js';

const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function GET(request: Request): Promise<Response> {
  if (!isAdmin(request)) return json({ ok: false, error: 'Not signed in.' }, 401);
  const s = adminClient();
  const since = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  const [clicks, conv] = await Promise.all([
    s.from('affiliate_clicks_daily').select('slug, placement, page, count, date').gte('date', since).limit(5000),
    s.from('affiliate_conversions').select('*').order('date', { ascending: false }).limit(200),
  ]);
  const bySlug: Record<string, number> = {};
  for (const r of clicks.data ?? []) bySlug[r.slug] = (bySlug[r.slug] ?? 0) + Number(r.count);
  return json({ ok: true, registry: loadAffiliates(), clicks30d: bySlug, conversions: conv.data ?? [], unavailable: Boolean(clicks.error || conv.error) });
}
