// POST /api/collect/ {path, referrerHost, event, props} ← navigator.sendBeacon from every page.
// First-party, cookieless counting: one row per (day, path, event, referring host) with a count.
// No IP address, user agent, cookie or visitor ID is stored. Bots are dropped. Rate-limited per
// salted, daily-rotating IP hash (lib/ops/privacy.ts). Kill switch: flags.collect.
import { adminClient } from '../lib/newsletter/supabase.js';
import { looksLikeBot } from '../lib/ads/shared.js';
import { serviceBySlug } from '../lib/services/catalog.js';
import { flagEnabled, ipHash, withinRateLimit } from '../lib/ops/privacy.js';

export const EVENTS = ['pageview', 'subscribe_view', 'subscribe_submit', 'subscribe_confirmed', 'affiliate_click', 'outbound_click', 'sponsor_enquiry', 'product_click', 'service_cta_click', 'consultation_submit', 'calculator_used'] as const;
const MAX_BYTES = 1024;
const PER_MINUTE = 60;
const none = (status = 204) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

/** Site paths only: lowercase slugs, no query strings, nothing private. */
export const validPath = (p: unknown): p is string =>
  typeof p === 'string' && p.length <= 200 && /^\/[a-z0-9\-/._]*$/.test(p) && !p.startsWith('/admin') && !p.startsWith('/api/') && !p.includes('..');

/** A bare hostname, lowercased, without "www.". Empty string for none/our own site/invalid. */
export function cleanHost(h: unknown): string {
  if (typeof h !== 'string') return '';
  const host = h.trim().toLowerCase().replace(/^www\./, '');
  if (!/^[a-z0-9.-]{1,120}$/.test(host) || !host.includes('.') || host.endsWith('aifounderfiles.com')) return '';
  return host;
}

export interface CollectEvent {
  path: string;
  event: (typeof EVENTS)[number];
  refHost: string;
}

export function parseCollect(raw: string): CollectEvent | null {
  if (!raw || raw.length > MAX_BYTES) return null;
  let b: { path?: unknown; referrerHost?: unknown; event?: unknown; props?: { host?: unknown; slug?: unknown } };
  try {
    b = JSON.parse(raw);
  } catch {
    return null;
  }
  const event = typeof b.event === 'string' && (EVENTS as readonly string[]).includes(b.event) ? (b.event as CollectEvent['event']) : null;
  if (!event || !validPath(b.path)) return null;
  // The "ref host" column holds the destination host for outbound clicks and the tier slug for service clicks
  // (only slugs in services.json); otherwise the referrer's host.
  const refHost =
    event === 'outbound_click' ? cleanHost(b.props?.host) : event === 'service_cta_click' ? (serviceBySlug(b.props?.slug)?.slug ?? '') : cleanHost(b.referrerHost);
  return { path: b.path, event, refHost };
}

export async function POST(request: Request): Promise<Response> {
  if (looksLikeBot(request.headers.get('user-agent'))) return none();
  const ev = parseCollect(await request.text().catch(() => ''));
  if (!ev) return none(400);
  try {
    const supabase = adminClient();
    if (!(await flagEnabled(supabase, 'collect', true))) return none();
    if (!(await withinRateLimit(supabase, `collect:${ipHash(request, 'collect')}`, PER_MINUTE, 60))) return none(429);
    await supabase.rpc('record_analytics_event', { p_path: ev.path, p_event: ev.event, p_ref_host: ev.refHost });
  } catch {
    // Counting is best-effort; never break a page.
  }
  return none();
}
