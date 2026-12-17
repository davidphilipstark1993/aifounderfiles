// Tokens for double opt-in, the preferences link and lead-magnet downloads. Nothing secret is stored:
// confirm tokens are kept only as a SHA-256 hash; signed links use an HMAC over the subscriber id.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env, SITE_URL } from './env.js';

export const CONFIRM_TTL_DAYS = 7;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function newConfirmToken(now = new Date()): { token: string; hash: string; expiresAt: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token), expiresAt: new Date(now.getTime() + CONFIRM_TTL_DAYS * 86_400_000).toISOString() };
}

/** LINK_SIGNING_SECRET if set, otherwise derived from the service-role key (also secret, never shipped). */
const secret = () => env('LINK_SIGNING_SECRET') || createHash('sha256').update(`aiff-links:${env('SUPABASE_SERVICE_ROLE_KEY')}`).digest('hex');

export function sign(purpose: string, value: string, key = secret()): string {
  return createHmac('sha256', key).update(`${purpose}:${value}`).digest('base64url').slice(0, 32);
}

export function verify(purpose: string, value: string, signature: string, key = secret()): boolean {
  const expected = Buffer.from(sign(purpose, value, key));
  const given = Buffer.from(String(signature));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID_RE.test(s);

/** /preferences/?s=<id>&t=<sig>: in every email, never expires (it only manages that one subscription). */
export const preferencesUrl = (subscriberId: string, key?: string) => `${SITE_URL}/preferences/?s=${subscriberId}&t=${sign('prefs', subscriberId, key)}`;

/** /api/download?m=<magnet>&s=<id>&e=<expiry>&t=<sig>: a lead-magnet link valid for `days`. */
export function downloadUrl(magnet: string, subscriberId: string, now = new Date(), days = 7, key?: string): string {
  const exp = Math.floor(now.getTime() / 1000) + days * 86_400;
  return `${SITE_URL}/api/download/?m=${magnet}&s=${subscriberId}&e=${exp}&t=${sign('dl', `${magnet}|${subscriberId}|${exp}`, key)}`;
}

export function verifyDownload(q: URLSearchParams, now = new Date(), key?: string): { magnet: string; subscriberId: string } | null {
  const m = q.get('m') ?? '';
  const s = q.get('s') ?? '';
  const e = Number(q.get('e'));
  if (!/^[a-z0-9-]{1,80}$/.test(m) || !isUuid(s) || !Number.isInteger(e)) return null;
  if (e * 1000 < now.getTime()) return null;
  return verify('dl', `${m}|${s}|${e}`, q.get('t') ?? '', key) ? { magnet: m, subscriberId: s } : null;
}
