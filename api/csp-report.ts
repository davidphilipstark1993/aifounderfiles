// POST /api/csp-report/ ← browsers send Content-Security-Policy violation reports here.
// Only aggregate counts are kept (day, directive, blocked host): no page URL query strings, IPs or user agents.
// It always answers 204, and fails quietly if Supabase or migration 004 is not there yet.
import { adminClient } from '../lib/newsletter/supabase.js';

const MAX_BYTES = 16_384;
const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

/** The blocked resource's host, or a keyword such as "inline" or "eval". Never a full URL. */
export function blockedHost(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return 'unknown';
  if (/^(inline|eval|self|data|blob|wasm-eval|trusted-types-policy|trusted-types-sink)$/i.test(s)) return s.toLowerCase();
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.hostname : u.protocol.replace(':', '');
  } catch {
    return 'other';
  }
}

/** Accepts both the legacy {"csp-report": {...}} body and the Reporting API's [{type, body}] list. */
export function parseReports(text: string): { directive: string; host: string }[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const bodies: Record<string, unknown>[] = Array.isArray(data)
    ? data.filter((r) => r && (r as { type?: string }).type === 'csp-violation').map((r) => (r as { body: Record<string, unknown> }).body ?? {})
    : data && typeof data === 'object' && 'csp-report' in data
      ? [((data as Record<string, unknown>)['csp-report'] ?? {}) as Record<string, unknown>]
      : [];
  return bodies.slice(0, 20).map((b) => ({
    directive: String(b['effective-directive'] ?? b.effectiveDirective ?? b['violated-directive'] ?? 'unknown').split(' ')[0].slice(0, 60),
    host: blockedHost(b['blocked-uri'] ?? b.blockedURL),
  }));
}

export async function POST(request: Request): Promise<Response> {
  const text = await request.text().catch(() => '');
  if (!text || text.length > MAX_BYTES) return done();
  const reports = parseReports(text);
  if (!reports.length) return done();
  try {
    const supabase = adminClient();
    await Promise.all(reports.map((r) => supabase.rpc('record_csp_report', { p_directive: r.directive, p_blocked_host: r.host })));
  } catch {
    // Missing env or table: counting is best-effort and must never break a page.
  }
  return done();
}
