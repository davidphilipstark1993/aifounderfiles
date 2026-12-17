// POST /api/admin/login/ {password} → sets the session cookie.  DELETE → signs out.
// Same-origin only (CSRF). 5 failed attempts per 15 minutes per IP hash (daily salt, never the IP) blocks
// further attempts from that address for the rest of the window; every attempt is in the audit log.
// The limiter needs migration 007; without it sign-in still works, with the 800 ms delay as before.
import { adminConfigured, clearCookie, passwordMatches, sameOrigin, sessionCookie } from '../../lib/newsletter/admin-auth.js';
import { adminClient } from '../../lib/newsletter/supabase.js';
import { audit } from '../../lib/ops/auth.js';
import { ipHash } from '../../lib/ops/privacy.js';

const json = (body: Record<string, unknown>, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } });

export async function POST(request: Request): Promise<Response> {
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) return json({ ok: false, error: 'Bad request.' }, 400);
  if (!sameOrigin(request)) return json({ ok: false, error: 'Request refused (origin).' }, 403);
  if (!adminConfigured()) return json({ ok: false, error: 'Admin sign-in is not set up yet (ADMIN_PASSWORD, at least 12 characters).' }, 503);
  const supabase = adminClient();
  const key = ipHash(request, 'admin-login');
  const blocked = await supabase.rpc('admin_login_blocked', { p_key: key }).then(
    (r) => r.data === true,
    () => false,
  );
  if (blocked) {
    await audit(supabase, { actor: 'admin', route: '/api/admin/login', method: 'POST', status: 429, summary: 'sign-in blocked (5 failures / 15 min)' });
    return json({ ok: false, error: 'Too many failed attempts. Try again in 15 minutes.' }, 429);
  }
  const body = (await request.json().catch(() => ({}))) as { password?: unknown };
  const ok = typeof body.password === 'string' && passwordMatches(body.password);
  if (!ok) {
    await Promise.all([
      supabase.rpc('record_admin_login_failure', { p_key: key }).then(
        () => undefined,
        () => undefined,
      ),
      audit(supabase, { actor: 'admin', route: '/api/admin/login', method: 'POST', status: 401, summary: 'sign-in failed' }),
      new Promise((r) => setTimeout(r, 800)), // slows down password guessing
    ]);
    return json({ ok: false, error: 'Incorrect password.' }, 401);
  }
  await audit(supabase, { actor: 'admin', route: '/api/admin/login', method: 'POST', status: 200, summary: 'signed in' });
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie() });
}

export async function DELETE(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ ok: false, error: 'Request refused (origin).' }, 403);
  return json({ ok: true }, 200, { 'Set-Cookie': clearCookie() });
}
