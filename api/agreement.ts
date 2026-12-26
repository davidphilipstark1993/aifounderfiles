// The customer's private page for one service agreement (signed link, never indexed).
//   GET  /api/agreement/?a=<id>&t=<sig>  → scope, price and terms, with an "accept" form
//   POST /api/agreement/ {a, t, action: accept, name, agree} → records acceptance, then Stripe Checkout
//   POST /api/agreement/ {a, t, action: portal}               → Stripe's billing portal (cancel, card, invoices)
// Nobody can be charged without: a written scope, approved terms, a ticked acceptance and the service_billing flag.
import { adminClient } from '../lib/newsletter/supabase.js';
import { SITE_URL } from '../lib/newsletter/env.js';
import { notifyAdmin } from '../lib/newsletter/sendgrid.js';
import { agreementLinkOk, agreementUrl, checkoutParams, loadTerms, snapshot, termsApproved, type Agreement, type ServiceTerms } from '../lib/billing/agreement.js';
import { stripeCall, stripeReady } from '../lib/billing/stripe.js';
import { flagEnabled, ipHash, withinRateLimit } from '../lib/ops/privacy.js';
import { serviceBySlug } from '../lib/services/catalog.js';

const esc = (s: unknown) => String(s ?? '').replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]!);
const paras = (s: string) => esc(s).split(/\n\s*\n/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
const gbp = (n: number | string) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(Number(n));
const date = (iso: string) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/London' }).format(new Date(iso));

function page(title: string, body: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} · AI Founder Files</title>
<style>body{font:18px/1.55 Georgia,serif;color:#0e1a2b;background:#f7f5f0;margin:0;padding:8vh 1.25rem}main{max-width:42rem;margin:0 auto}h1{font:900 2rem/1.05 system-ui,sans-serif;text-transform:uppercase;margin:.5rem 0 1rem}h2{font:800 1.25rem/1.2 system-ui,sans-serif;margin:2rem 0 .5rem}.k{font:700 12px/1.4 ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:#c7431d}.box{background:#fff;border:1px solid #e2ddd2;border-radius:6px;padding:1rem 1.25rem;margin:1rem 0}.terms{max-height:24rem;overflow:auto}label{display:block;margin:1rem 0;font-weight:600}input[type=text]{display:block;width:100%;box-sizing:border-box;font:inherit;padding:.6rem;border:2px solid #0e1a2b;border-radius:4px;margin-top:.3rem}input[type=checkbox]{width:1.3rem;height:1.3rem;vertical-align:-.2rem;margin-right:.5rem}button{font:700 14px/1 ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;background:#c7431d;color:#fff;border:0;border-radius:4px;padding:1rem 1.6rem;cursor:pointer}:focus-visible{outline:3px solid #33506f;outline-offset:2px}a{color:#0e1a2b}</style></head>
<body><main><p class="k">AI Founder Files · Services</p>${body}</main></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' } },
  );
}
const message = (heading: string, text: string, status = 200) => page(heading, `<h1>${esc(heading)}</h1><p>${esc(text)}</p><p>Questions? Reply to the email we sent you, or <a href="${SITE_URL}/contact/">contact us</a>.</p>`, status);

export function agreementPage(a: Agreement, sig: string, serviceName: string, terms: ServiceTerms | null, open: boolean, problem = ''): string {
  const hidden = `<input type="hidden" name="a" value="${esc(a.id)}"><input type="hidden" name="t" value="${esc(sig)}">`;
  const monthly = a.billing === 'monthly';
  const first = Number(a.amount) + Number(a.onboarding_fee);
  const paid = a.status === 'active' || a.status === 'ended';
  return `<h1>${esc(serviceName)}</h1>
<p>Prepared for ${esc(a.lead_name)}${a.lead_company ? `, ${esc(a.lead_company)}` : ''}.</p>
${problem ? `<p class="box" role="alert"><strong>${esc(problem)}</strong></p>` : ''}
<h2>What we will do</h2><div class="box">${paras(a.scope)}</div>
${a.excluded ? `<h2>What is not included</h2><div class="box">${paras(a.excluded)}</div>` : ''}
${a.support_allowance ? `<h2>Support allowance</h2><div class="box">${paras(a.support_allowance)}</div>` : ''}
<h2>Price</h2><div class="box"><p><strong>${gbp(a.amount)}${monthly ? ' a month' : ', one payment'}</strong></p>
${Number(a.onboarding_fee) > 0 ? `<p>Onboarding: ${gbp(a.onboarding_fee)}, one payment.</p>` : ''}
<p>${monthly ? `First payment: ${gbp(first)}. After that, ${gbp(a.amount)} is taken automatically every month until the subscription is cancelled.` : `Total to pay now: ${gbp(first)}.`}</p></div>
${terms ? `<h2>Service terms (version ${esc(terms.version)})</h2><div class="box terms" tabindex="0" role="region" aria-label="Service terms"><p>${esc(terms.intro)}</p>${terms.sections.map((s) => `<h3>${esc(s.heading)}</h3>${s.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}`).join('')}</div>` : ''}
${
  paid
    ? `<p><strong>${a.status === 'active' ? 'This agreement is active.' : 'This agreement has ended.'}</strong></p>${a.customer_ref ? `<form method="post" action="/api/agreement/">${hidden}<input type="hidden" name="action" value="portal"><button type="submit">Manage or cancel billing</button></form>` : ''}`
    : open
      ? `<form method="post" action="/api/agreement/">${hidden}<input type="hidden" name="action" value="accept">
${a.status === 'accepted' ? '<p>You have accepted this agreement. Payment has not been completed yet.</p>' : `<label>Your full name<input type="text" name="name" maxlength="120" autocomplete="name" required></label>
<label><input type="checkbox" name="agree" value="yes" required>I accept the scope, price and service terms above${monthly ? ', including the monthly payment' : ''}, and I can agree to this for the business named above.</label>`}
<button type="submit">${a.status === 'accepted' ? 'Continue to payment' : 'Accept and continue to payment'}</button></form>
<p>Payment is taken on Stripe’s secure page. ${a.expires_at && a.status === 'sent' ? `This offer is open until ${date(a.expires_at)}.` : ''}</p>`
      : `<p><strong>This agreement can’t be accepted online at the moment.</strong> Reply to the email we sent you and we’ll help.</p>`
}`;
}

async function load(id: string) {
  const supabase = adminClient();
  const { data, error } = await supabase.rpc('get_agreement', { p_id: id });
  if (error) throw new Error(error.message);
  return { supabase, a: data as Agreement | null };
}

export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const [id, sig] = [q.get('a') ?? '', q.get('t') ?? ''];
  if (!agreementLinkOk(id, sig)) return message('This link isn’t valid', 'Check that you copied the whole link.', 404);
  try {
    const { supabase, a } = await load(id);
    if (!a || a.status === 'draft' || a.status === 'withdrawn') return message('This offer is no longer open', 'It has been withdrawn or replaced.', 410);
    const terms = loadTerms();
    const open = termsApproved(terms) && stripeReady() && (a.status === 'accepted' || Boolean(a.expires_at && new Date(a.expires_at) > new Date())) && (await flagEnabled(supabase, 'service_billing', false));
    const name = serviceBySlug(a.service_slug)?.name ?? 'Service agreement';
    return page(name, agreementPage(a, sig, name, termsApproved(terms) ? terms : null, open));
  } catch (err) {
    console.error('agreement: could not load:', err instanceof Error ? err.message : err);
    return message('Something went wrong', 'Please try again in a few minutes.', 503);
  }
}

export async function POST(request: Request): Promise<Response> {
  const f = await request.formData().catch(() => new FormData());
  const [id, sig, action] = [String(f.get('a') ?? ''), String(f.get('t') ?? ''), String(f.get('action') ?? '')];
  if (!agreementLinkOk(id, sig)) return message('This link isn’t valid', 'Check that you copied the whole link.', 404);
  const go = (url: string) => new Response(null, { status: 303, headers: { Location: url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  try {
    const { supabase, a } = await load(id);
    if (!a || !stripeReady()) return message('This isn’t available right now', 'Reply to the email we sent you and we’ll help.', 503);
    if (!(await withinRateLimit(supabase, ipHash(request, 'agreement'), 20, 3600))) return message('Too many attempts', 'Please try again later.', 429);

    if (action === 'portal') {
      if (!a.customer_ref) return message('No billing account yet', 'There is no payment on this agreement yet.', 404);
      return go((await stripeCall('POST', 'billing_portal/sessions', { customer: a.customer_ref, return_url: agreementUrl(a.id) })).url);
    }
    if (action !== 'accept') return message('Something went wrong', 'Please use the button on the page.', 400);

    const terms = loadTerms();
    const name = serviceBySlug(a.service_slug)?.name;
    if (!name || !termsApproved(terms) || !(await flagEnabled(supabase, 'service_billing', false))) return message('This isn’t available right now', 'Reply to the email we sent you and we’ll help.', 503);
    if (a.status === 'active' || a.status === 'ended') return go(agreementUrl(a.id));

    if (a.status === 'sent') {
      const signer = String(f.get('name') ?? '').trim();
      if (signer.length < 2 || f.get('agree') !== 'yes') return page(name, agreementPage(a, sig, name, terms, true, 'Please give your full name and tick the box to accept.'), 400);
      const { data: ok, error } = await supabase.rpc('accept_agreement', { p_id: a.id, p_name: signer, p_terms: terms.version, p_snapshot: snapshot(a, terms) });
      if (error) throw new Error(error.message);
      if (!ok) return message('This offer is no longer open', 'It has expired or been withdrawn. Ask us for a new one.', 410);
      await notifyAdmin('A service agreement was accepted', `Agreement ${a.id} (${name}) was accepted under terms ${terms.version}. The customer is on their way to payment.`);
    } else if (a.status !== 'accepted') return message('This offer is no longer open', 'It has been withdrawn or replaced.', 410);

    // One open checkout per agreement, so two tabs can never start two subscriptions.
    if (a.checkout_session_id) {
      const old = await stripeCall('GET', `checkout/sessions/${a.checkout_session_id}`);
      if (old.status === 'open' && old.url) return go(old.url);
      if (old.status === 'complete') return message('Payment received', 'Thank you. We are confirming your payment and will email you about the next step.');
    }
    const session = await stripeCall('POST', 'checkout/sessions', checkoutParams(a, name), `aiff-agreement-${a.id}-${a.checkout_session_id ?? 'first'}`);
    const { error } = await supabase.rpc('set_agreement_checkout', { p_id: a.id, p_session: session.id });
    if (error) throw new Error(error.message);
    return go(session.url);
  } catch (err) {
    console.error('agreement failed:', err instanceof Error ? err.message : err);
    return message('Something went wrong', 'You have not been charged. Please try again in a few minutes.', 503);
  }
}
