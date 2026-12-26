// GET /go/<slug>/ (rewritten to /api/go?slug=<slug>) → 302 to the affiliate destination from the registry.
// Counts one click in the daily aggregate (date, slug, placement, page): no IP, no cookie, no user id.
// Unknown slugs go home and paused ones to their fallback page; nothing in the URL can choose the destination.
import { adminClient } from '../lib/newsletter/supabase.js';
import { looksLikeBot } from '../lib/ads/shared.js';
import { SITE_URL } from '../lib/newsletter/env.js';
import { PLACEMENT_RE, SLUG_RE, applyProgramme, clickPage, resolveGo } from '../lib/affiliates/registry.js';
import { flagEnabled } from '../lib/ops/privacy.js';

const headers = (location: string) => ({
  Location: location,
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'origin',
});

export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const slug = (q.get('slug') ?? '').replace(/\/$/, '');
  const placement = PLACEMENT_RE.test(q.get('p') ?? '') ? (q.get('p') as string) : '';
  let go = resolveGo(slug);

  if (SLUG_RE.test(slug) && slug.length <= 80) {
    let supabase: ReturnType<typeof adminClient> | undefined;
    try {
      supabase = adminClient();
      const { data } = await supabase.from('affiliate_programmes').select('approval_status, link_enabled, approved_url').eq('slug', slug).maybeSingle();
      go = applyProgramme(slug, go, data);
      // Kill switch: with the affiliate_redirects flag off, every link behaves as paused.
      if (go.count && !(await flagEnabled(supabase, 'affiliate_redirects'))) go = { location: go.affiliate?.fallbackPath ?? '/', count: false };
    } catch {
      // Database unreachable: the registry alone decides (and the click isn't counted).
      supabase = undefined;
    }
    if (go.count && supabase && !looksLikeBot(request.headers.get('user-agent'))) {
      try {
        const page = clickPage(request.headers.get('referer'), new URL(SITE_URL).hostname);
        await supabase.rpc('record_affiliate_click', { p_slug: slug, p_placement: placement, p_page: page });
      } catch (err) {
        // Never block the visitor on counting.
        console.error('go: could not record click:', err instanceof Error ? err.message : err);
      }
    }
  }
  const location = go.location.startsWith('/') ? new URL(go.location, SITE_URL).href : go.location;
  return new Response(null, { status: 302, headers: headers(location) });
}
