// Ops API auth (§20): `Authorization: Bearer <token>`. Tokens live in ops_tokens as SHA-256 only, so the
// Lead creates and revokes them through Supabase MCP without touching Vercel. Every call is rate-limited
// (60/min per token) and written to ops_audit_log with no secrets and no personal data.
import { createHash, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient } from '../newsletter/supabase.js';
import { withinRateLimit } from './privacy.js';

export const SCOPES = ['read:metrics', 'read:enquiries', 'write:enquiries', 'write:revenue', 'write:conversions', 'run:newsletter-test', 'run:deploy', 'read:crm', 'write:crm', 'read:billing', 'write:billing', 'write:affiliates', 'write:sponsorship', 'write:ads'] as const;
export type Scope = (typeof SCOPES)[number];

export const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
export const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });
/** 401/403 carry no detail on purpose. */
export const denied = (status: 401 | 403 | 429) => reply({ ok: false }, status);

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export function bearer(request: Request): string | null {
  const m = /^Bearer\s+([A-Za-z0-9_-]{32,128})$/.exec(request.headers.get('authorization') ?? '');
  return m ? m[1] : null;
}

export interface TokenRow {
  id: string;
  token_hash: string;
  scopes: string[];
  expires_at: string | null;
  revoked_at: string | null;
}

/** Pure decision, tested: is this stored row valid for `scope` right now? Hash compared in constant time. */
export function tokenAllows(row: TokenRow | null, presentedHash: string, scope: Scope, now = new Date()): 401 | 403 | 'ok' {
  if (!row) return 401;
  const a = Buffer.from(row.token_hash);
  const b = Buffer.from(presentedHash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return 401;
  if (row.revoked_at || (row.expires_at && new Date(row.expires_at).getTime() <= now.getTime())) return 401;
  return row.scopes.includes(scope) ? 'ok' : 403;
}

export async function audit(supabase: SupabaseClient, e: { tokenId?: string | null; actor?: 'token' | 'admin'; route: string; method: string; status: number; summary?: string }) {
  try {
    await supabase.from('ops_audit_log').insert({
      token_id: e.tokenId ?? null,
      actor: e.actor ?? 'token',
      route: e.route.slice(0, 120),
      method: e.method,
      status: e.status,
      summary: e.summary ? e.summary.replace(/[^\s@]+@[^\s@]+/g, '[email]').slice(0, 300) : null,
    });
  } catch {
    // The audit log must never break the request.
  }
}

/**
 * Wraps an ops route: authenticates, checks the scope, rate-limits, runs the handler and audits the call.
 * The handler returns [status, body, summary?].
 */
export function opsRoute(route: string, scope: Scope, handler: (ctx: { request: Request; supabase: SupabaseClient; tokenId: string }) => Promise<[number, unknown, string?]>) {
  return async (request: Request): Promise<Response> => {
    const token = bearer(request);
    if (!token) return denied(401);
    const supabase = adminClient();
    const hash = sha256(token);
    const { data } = await supabase.from('ops_tokens').select('id, token_hash, scopes, expires_at, revoked_at').eq('token_hash', hash).maybeSingle();
    const row = data as TokenRow | null;
    const verdict = tokenAllows(row, hash, scope);
    if (verdict !== 'ok') {
      if (row) await audit(supabase, { tokenId: row.id, route, method: request.method, status: verdict, summary: `denied: ${scope}` });
      return denied(verdict);
    }
    if (!(await withinRateLimit(supabase, `ops:${row!.id}`, 60, 60))) {
      await audit(supabase, { tokenId: row!.id, route, method: request.method, status: 429 });
      return denied(429);
    }
    let status = 500;
    let body: unknown = { ok: false, error: 'internal error' };
    let summary: string | undefined;
    try {
      [status, body, summary] = await handler({ request, supabase, tokenId: row!.id });
    } catch (err) {
      console.error(`${route} failed:`, err instanceof Error ? err.message : err);
    }
    await Promise.all([
      audit(supabase, { tokenId: row!.id, route, method: request.method, status, summary }),
      supabase.from('ops_tokens').update({ last_used_at: new Date().toISOString() }).eq('id', row!.id),
    ]);
    return reply(body, status);
  };
}
