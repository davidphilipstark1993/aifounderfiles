// POST /api/enquiry/ (JSON or form) → stored in `enquiries` and emailed to info@ and ADMIN_EMAILS.
// Whether SendGrid accepted that email is written on the lead's timeline, so a failure shows in /admin/.
// Off switch: the enquiry_form flag. Spam: honeypot, minimum time, size caps, 5 per hashed IP per hour.
// Bots get the same success answer as people, and nothing is stored or sent for them.
import { adminClient } from '../lib/newsletter/supabase.js';
import { SITE_URL } from '../lib/newsletter/env.js';
import { notifyAdmin, SITE_INBOX } from '../lib/newsletter/sendgrid.js';
import { checkEnquiry, MAX_BODY_BYTES } from '../lib/ops/enquiry.js';
import { flagEnabled, ipHash, withinRateLimit } from '../lib/ops/privacy.js';

const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const back = (q: string) => new Response(null, { status: 303, headers: { Location: new URL(`/contact/?${q}`, SITE_URL).href, 'Cache-Control': 'no-store' } });

export async function POST(request: Request): Promise<Response> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return json({ ok: false, error: 'That message is too long.' }, 413);
  const isJson = (request.headers.get('content-type') ?? '').includes('application/json');
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json({ ok: false, error: 'That message is too long.' }, 413);
  let input: Record<string, unknown>;
  try {
    input = isJson ? (JSON.parse(raw || '{}') as Record<string, unknown>) : Object.fromEntries(new URLSearchParams(raw));
  } catch {
    return json({ ok: false, error: 'Bad request.' }, 400);
  }
  const done = () => (isJson ? json({ ok: true }) : back('sent=1'));
  const fail = (error: string, status: number) => (isJson ? json({ ok: false, error }, status) : back('problem=enquiry'));

  const supabase = adminClient();
  if (!(await flagEnabled(supabase, 'enquiry_form', true))) return fail('The form is switched off. Please email us instead.', 503);
  const check = checkEnquiry(input);
  if (!check.ok) return check.spam ? done() : fail(check.error, 400);
  if (!(await withinRateLimit(supabase, ipHash(request, 'enquiry'), 5, 3600))) return fail('Too many messages from your connection. Please try again later or email us.', 429);

  const e = check.value;
  const { data: saved, error } = await supabase.from('enquiries').insert(e).select('id');
  if (error) {
    console.error('enquiry: could not save:', error.message);
    return fail('Something went wrong. Please email us instead.', 500);
  }
  // A request for help also opens (or updates) a lead. The enquiry is already safe if this fails.
  let leadId: string | null = null;
  if (check.lead) {
    const { data, error: leadError } = await supabase.rpc('capture_lead', { p: { ...check.lead, enquiry_id: saved?.[0]?.id ?? null } });
    if (leadError) console.error('enquiry: saved, but no lead was created:', leadError.message);
    else leadId = data as string | null;
  }
  const mail = await notifyAdmin(
    check.subject ?? (check.service ? `New service enquiry: ${check.service}` : `New ${e.type} enquiry`),
    `Type: ${e.type}\nName: ${e.name}\nEmail: ${e.email}\nCompany: ${e.company ?? '-'}\n\n${e.message}\n\nReply by email. Status is tracked in the enquiries table (/admin/).`,
    [SITE_INBOX],
  );
  if (leadId) {
    const { error: noteError } = await supabase.from('lead_events').insert({ lead_id: leadId, kind: 'note', summary: `Admin email ${mail.detail}`, created_by: 'website' });
    if (noteError) console.error('enquiry: could not record the email result:', noteError.message);
  }
  return done();
}
