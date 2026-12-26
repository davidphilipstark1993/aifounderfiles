// GET /api/admin/dashboard/ → the commercial dashboard, plus what is switched on for taking payment.
import { loadTerms, termsApproved } from '../../lib/billing/agreement.js';
import { stripeLive, stripeReady } from '../../lib/billing/stripe.js';
import { isAdmin } from '../../lib/newsletter/admin-auth.js';
import { adminClient } from '../../lib/newsletter/supabase.js';
import { flagEnabled } from '../../lib/ops/privacy.js';
import { dbError } from '../../lib/ops/records.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function GET(request: Request): Promise<Response> {
  if (!isAdmin(request)) return json({ ok: false, error: 'Not signed in.' }, 401);
  const supabase = adminClient();
  const { data, error } = await supabase.rpc('commercial_dashboard');
  if (error) {
    const [status, body] = dbError(error);
    return json(body, status);
  }
  return json({ ok: true, dashboard: data, billing: { stripe: stripeReady() ? (stripeLive() ? 'live' : 'test mode') : 'not connected', terms: termsApproved(loadTerms()) ? 'approved' : 'awaiting owner approval', flag: await flagEnabled(supabase, 'service_billing', false) } });
}
