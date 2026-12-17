// /api/admin/enquiries/: GET ?status= → list; POST {id, status} → change status (audited, same-origin).
import { isAdmin } from '../../lib/newsletter/admin-auth.js';
import { adminClient } from '../../lib/newsletter/supabase.js';
import { adminWrite } from '../../lib/ops/admin-write.js';

const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const STATUSES = ['new', 'replied', 'won', 'lost', 'spam'];

export async function GET(request: Request): Promise<Response> {
  if (!isAdmin(request)) return json({ ok: false, error: 'Not signed in.' }, 401);
  const status = new URL(request.url).searchParams.get('status') ?? '';
  let q = adminClient().from('enquiries').select('id, type, name, email, company, message, status, created_at').order('created_at', { ascending: false }).limit(200);
  if (STATUSES.includes(status)) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) return json({ ok: false, error: 'Enquiries are unavailable until migration 006 is applied.' }, 503);
  return json({ ok: true, enquiries: data });
}

export const POST = adminWrite('/api/admin/enquiries', async (request) => {
  const b = (await request.json().catch(() => ({}))) as { id?: string; status?: string };
  if (!/^[0-9a-f-]{36}$/i.test(b.id ?? '') || !STATUSES.includes(b.status ?? '')) return json({ ok: false, error: 'Bad request.' }, 400);
  const { error } = await adminClient().from('enquiries').update({ status: b.status }).eq('id', b.id!);
  return error ? json({ ok: false, error: error.message }, 500) : json({ ok: true });
});
