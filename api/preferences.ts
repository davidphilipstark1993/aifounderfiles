// GET  /api/preferences/?s=<id>&t=<sig>  → { ok, email (masked), status, prefs }
// POST /api/preferences/ {s, t, prefs, unsubscribe?} → saves. Turning every email off, or "unsubscribe",
// unsubscribes (and adds the address to the SendGrid unsubscribe group, so no email can reach it).
// The signed link is in every email we send; nothing here works without it.
import { adminClient } from '../lib/newsletter/supabase.js';
import { addUnsubscribe } from '../lib/newsletter/sendgrid.js';
import { isUuid, verify } from '../lib/newsletter/tokens.js';
import { cleanPrefs, DEFAULT_PREFS, type Prefs } from '../lib/newsletter/optin.js';
import { flagEnabled, ipHash, withinRateLimit } from '../lib/ops/privacy.js';

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export const maskEmail = (email: string) => {
  const [user, domain] = email.split('@');
  return `${user.slice(0, 1)}${'•'.repeat(Math.max(2, Math.min(user.length - 1, 6)))}@${domain}`;
};

async function load(request: Request, s: string, t: string) {
  if (!isUuid(s) || !verify('prefs', s, t)) return { error: json({ ok: false, error: 'This link isn’t valid. Use the “Email preferences” link in one of our emails.' }, 403) };
  const supabase = adminClient();
  if (!(await withinRateLimit(supabase, ipHash(request, 'prefs'), 60, 3600))) return { error: json({ ok: false, error: 'Too many requests. Try again later.' }, 429) };
  if (!(await flagEnabled(supabase, 'double_opt_in', false))) return { error: json({ ok: false, error: 'Email preferences aren’t available yet. Use the unsubscribe link in any email.' }, 503) };
  const { data } = await supabase.from('newsletter_subscribers').select('id, email, status, prefs').eq('id', s).maybeSingle();
  if (!data) return { error: json({ ok: false, error: 'We couldn’t find that subscription.' }, 404) };
  return { supabase, row: data as { id: string; email: string; status: string; prefs: Prefs | null } };
}

export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const r = await load(request, q.get('s') ?? '', q.get('t') ?? '');
  if (r.error) return r.error;
  return json({ ok: true, email: maskEmail(r.row.email), status: r.row.status, prefs: { ...DEFAULT_PREFS, ...(r.row.prefs ?? {}) } });
}

export async function POST(request: Request): Promise<Response> {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const r = await load(request, String(b.s ?? ''), String(b.t ?? ''));
  if (r.error) return r.error;
  const prefs = cleanPrefs(b.prefs);
  const unsubscribe = b.unsubscribe === true || (!prefs.weekly && !prefs.digest && !prefs.offers);
  const now = new Date().toISOString();
  if (unsubscribe) {
    await r.supabase.from('newsletter_subscribers').update({ prefs, prefs_updated_at: now, status: 'unsubscribed', unsubscribed_at: now, status_changed_at: now }).eq('id', r.row.id);
    try {
      await addUnsubscribe(r.row.email);
    } catch (err) {
      console.error('preferences: SendGrid unsubscribe failed (status saved):', err instanceof Error ? err.message : err);
    }
    return json({ ok: true, status: 'unsubscribed', prefs });
  }
  // Changing preferences never re-subscribes someone who unsubscribed: that needs a fresh, confirmed signup.
  await r.supabase.from('newsletter_subscribers').update({ prefs, prefs_updated_at: now }).eq('id', r.row.id);
  return json({ ok: true, status: r.row.status, prefs });
}
