// GET /api/confirm/?token=… shows a one-button page; POST /api/confirm/ (token in the body) confirms.
// Two steps on purpose: email security scanners open links automatically, and a GET that confirmed would
// subscribe people who never clicked. The token is single-use, valid 7 days, and stored only as a hash.
import { adminClient } from '../lib/newsletter/supabase.js';
import { SITE_URL } from '../lib/newsletter/env.js';
import { removeUnsubscribe, sendBatch, unsubscribeGroupId, upsertContact } from '../lib/newsletter/sendgrid.js';
import { renderWelcome } from '../lib/newsletter/templates.js';
import { downloadUrl, hashToken, preferencesUrl } from '../lib/newsletter/tokens.js';
import { planConfirm, type ExistingSubscriber } from '../lib/newsletter/optin.js';
import { ipHash, withinRateLimit } from '../lib/ops/privacy.js';

const TOKEN_RE = /^[A-Za-z0-9_-]{20,100}$/;
const go = (path: string) => new Response(null, { status: 303, headers: { Location: new URL(path, SITE_URL).href, 'Cache-Control': 'no-store' } });
const escAttr = (s: string) => s.replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]!);

export function confirmPage(token: string): string {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Confirm your subscription · AI Founder Files</title></head>
<body style="font:18px/1.55 Georgia,serif;color:#16130f;background:#f6f1e7;margin:0;padding:12vh 1.25rem">
<main style="max-width:34rem;margin:0 auto">
<p style="font:700 12px/1 ui-monospace,monospace;letter-spacing:.15em;text-transform:uppercase;color:#c7431d">AI Founder Files</p>
<h1 style="font:900 2rem/1.05 system-ui,sans-serif;text-transform:uppercase;margin:.5rem 0 1rem">Confirm your subscription</h1>
<p>Press the button to start getting one Founder File every Sunday. You can change your emails or unsubscribe from any email we send.</p>
<form method="post" action="/api/confirm/"><input type="hidden" name="token" value="${escAttr(token)}">
<button type="submit" style="font:700 14px/1 ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;background:#c7431d;color:#fff;border:0;border-radius:4px;padding:1rem 1.6rem;cursor:pointer">Confirm my subscription</button></form>
<p style="font-size:15px;color:#5b554c">Didn’t ask for this? Close this page and nothing happens.</p>
</main></body></html>`;
}

export async function GET(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get('token') ?? '';
  if (!TOKEN_RE.test(token)) return go('/subscribe/?problem=bad-link');
  return new Response(confirmPage(token), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' },
  });
}

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData().catch(() => new FormData());
  const token = String(form.get('token') ?? '');
  if (!TOKEN_RE.test(token)) return go('/subscribe/?problem=bad-link');
  const supabase = adminClient();
  if (!(await withinRateLimit(supabase, ipHash(request, 'confirm'), 20, 3600))) return go('/subscribe/?problem=unavailable');

  const hash = hashToken(token);
  const { data } = await supabase
    .from('newsletter_subscribers')
    .select('id, email, source, status, welcome_sent, confirm_token_hash, confirm_expires_at')
    .eq('confirm_token_hash', hash)
    .maybeSingle();
  const row = data as (ExistingSubscriber & { email: string; source: string }) | null;
  const plan = planConfirm(row);
  if (!plan.ok) return go(`/subscribe/?problem=${plan.reason === 'expired' ? 'expired' : 'bad-link'}`);

  // Claim the token: only one request can move this row from pending with this hash (single use).
  const now = new Date().toISOString();
  const { data: claimed } = await supabase
    .from('newsletter_subscribers')
    .update({ status: 'active', confirmed_at: now, status_changed_at: now, unsubscribed_at: null, confirm_token_hash: null, confirm_expires_at: null })
    .eq('id', row!.id)
    .eq('status', 'pending')
    .eq('confirm_token_hash', hash)
    .select('id');
  if (!claimed?.length) return go('/subscribe/?problem=bad-link');

  const email = row!.email;
  try {
    // They have just given fresh consent: lift any old suppression, then add them as a contact.
    await removeUnsubscribe(email);
    const jobId = await upsertContact(email);
    await supabase.from('newsletter_subscribers').update({ sendgrid_synced: true, sendgrid_job_id: jobId }).eq('id', row!.id);
  } catch (err) {
    console.error('confirm: SendGrid sync failed (subscriber is active; retry later):', err instanceof Error ? err.message : err);
  }

  if (plan.firstTime) {
    try {
      // A lead magnet signup (source "magnet:<slug>") gets its download link, if that magnet is live.
      const magnet = /^magnet:([a-z0-9-]{1,80})$/.exec(row!.source ?? '')?.[1];
      const downloads: { title: string; url: string }[] = [];
      if (magnet) {
        const { data: m } = await supabase.from('lead_magnets').select('slug, title, status').eq('slug', magnet).maybeSingle();
        if (m?.status === 'live') downloads.push({ title: m.title, url: downloadUrl(m.slug, row!.id) });
      }
      await sendBatch([email], renderWelcome({ unsubscribeAvailable: Boolean(unsubscribeGroupId()), downloads }), {
        unsubscribe: 'if-configured',
        prefsFor: () => preferencesUrl(row!.id),
      });
      await supabase.from('newsletter_subscribers').update({ welcome_sent: true }).eq('id', row!.id);
    } catch (err) {
      console.error('confirm: welcome email failed:', err instanceof Error ? err.message : err);
    }
  }
  return go('/subscribed/?confirmed=1');
}
