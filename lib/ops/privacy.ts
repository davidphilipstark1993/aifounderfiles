// Privacy-preserving helpers for public endpoints: no IP address is ever stored or logged.
// A rate-limit key is sha256(ip + daily salt + scope); the salt changes every UTC day, so keys can't be
// linked across days, and the rows are deleted after 2 days (see hit_rate_limit in migration 005).
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '../newsletter/env.js';

/** The visitor's IP as Vercel reports it. Used only as hash input, never stored. */
export function clientIp(request: Request): string {
  return (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
}

/** Secret part of the salt: IP_HASH_SALT if set, otherwise derived from the service-role key (also secret). */
const secret = () => env('IP_HASH_SALT') || createHash('sha256').update(`aiff-salt:${env('SUPABASE_SERVICE_ROLE_KEY')}`).digest('hex');

export function ipHash(request: Request, scope: string, now = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  return createHash('sha256').update(`${clientIp(request)}|${secret()}|${day}|${scope}`).digest('hex').slice(0, 32);
}

/**
 * True when the request is within `limit` per `windowSeconds`. Fails OPEN (allows) if the limiter is
 * unavailable (migration 005 not applied, Supabase down): a missing counter must not take the site down.
 */
export async function withinRateLimit(supabase: SupabaseClient, key: string, limit: number, windowSeconds: number): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('hit_rate_limit', { p_key: key, p_limit: limit, p_window_seconds: windowSeconds });
    if (error) return true;
    return data !== false;
  } catch {
    return true;
  }
}

const flagCache = new Map<string, { value: boolean; at: number }>();

/** Kill switch from the `flags` table (migration 004), cached for 60 s per function instance. Missing table or row → fallback. */
export async function flagEnabled(supabase: SupabaseClient, key: string, fallback = true): Promise<boolean> {
  const hit = flagCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.value;
  let value = fallback;
  try {
    const { data, error } = await supabase.from('flags').select('enabled').eq('key', key).maybeSingle();
    if (!error && data) value = Boolean(data.enabled);
  } catch {
    // keep fallback
  }
  flagCache.set(key, { value, at: Date.now() });
  return value;
}
