// Admin sign-in for /admin/. One shared password (ADMIN_PASSWORD) and a signed, HttpOnly session
// cookie. The cookie is signed with the password itself, so changing ADMIN_PASSWORD signs everyone out.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from './env.js';

const COOKIE = 'aiff_admin';
/** ADMIN_SESSION_DAYS (1–30, default 7). */
export const sessionSeconds = () => {
  const days = Number(env('ADMIN_SESSION_DAYS'));
  return 86_400 * (Number.isInteger(days) && days >= 1 && days <= 30 ? days : 7);
};

const sign = (value: string, key: string) => createHmac('sha256', key).update(value).digest('hex');

const safeEqual = (a: string, b: string) => {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
};

export const adminConfigured = () => env('ADMIN_PASSWORD').length >= 12;

export function passwordMatches(candidate: string): boolean {
  const password = env('ADMIN_PASSWORD');
  if (password.length < 12) return false;
  // Compare digests so the comparison is constant-time whatever the lengths.
  return safeEqual(sign(candidate, 'pw'), sign(password, 'pw'));
}

export function sessionCookie(): string {
  const seconds = sessionSeconds();
  const exp = String(Math.floor(Date.now() / 1000) + seconds);
  const token = `${exp}.${sign(exp, env('ADMIN_PASSWORD'))}`;
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${seconds}`;
}

export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export function isAdmin(request: Request): boolean {
  const password = env('ADMIN_PASSWORD');
  if (password.length < 12) return false;
  const raw = (request.headers.get('cookie') ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  if (!raw) return false;
  const [exp, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, sign(exp, password));
}

/** Origins allowed to make state-changing admin requests: the site itself and this deployment's own URLs. */
export function allowedOrigins(): string[] {
  const out = [new URL(env('SITE_URL') || 'https://aifounderfiles.com').origin, 'https://aifounderfiles.com', 'https://www.aifounderfiles.com'];
  for (const v of ['VERCEL_URL', 'VERCEL_BRANCH_URL']) if (env(v)) out.push(`https://${env(v)}`);
  if (env('VERCEL_ENV') !== 'production') out.push('http://localhost:4321', 'http://localhost:3000');
  return [...new Set(out)];
}

/** CSRF check (§22): the Origin header, or failing that the Referer, must be one of ours. Missing both = refuse. */
export function sameOrigin(request: Request, allowed = allowedOrigins()): boolean {
  const origin = request.headers.get('origin');
  if (origin) return allowed.includes(origin);
  const referer = request.headers.get('referer');
  if (!referer) return false;
  try {
    return allowed.includes(new URL(referer).origin);
  } catch {
    return false;
  }
}
