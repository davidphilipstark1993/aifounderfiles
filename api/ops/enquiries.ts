// GET   /api/ops/enquiries/?status=new&limit=50   (scope read:enquiries)  → enquiries, newest first
// PATCH /api/ops/enquiries/ {id, status}           (scope write:enquiries) → change status
import { opsRoute } from '../../lib/ops/auth.js';

const STATUSES = ['new', 'replied', 'won', 'lost', 'spam'];
const UUID = /^[0-9a-f-]{36}$/i;

export const GET = opsRoute('/api/ops/enquiries', 'read:enquiries', async ({ request, supabase }) => {
  const q = new URL(request.url).searchParams;
  const status = q.get('status');
  const limit = Math.min(200, Math.max(1, Number(q.get('limit')) || 50));
  let query = supabase.from('enquiries').select('id, type, name, email, company, message, status, created_at').order('created_at', { ascending: false }).limit(limit);
  if (status && STATUSES.includes(status)) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) return [500, { ok: false, error: error.message }];
  return [200, { ok: true, enquiries: data }, `listed ${data.length}`];
});

export const PATCH = opsRoute('/api/ops/enquiries', 'write:enquiries', async ({ request, supabase }) => {
  const b = (await request.json().catch(() => ({}))) as { id?: string; status?: string };
  if (!UUID.test(b.id ?? '') || !STATUSES.includes(b.status ?? '')) return [400, { ok: false, error: `id and status (${STATUSES.join(', ')}) are required` }];
  const { data, error } = await supabase.from('enquiries').update({ status: b.status }).eq('id', b.id!).select('id');
  if (error) return [500, { ok: false, error: error.message }];
  if (!data.length) return [404, { ok: false, error: 'not found' }];
  return [200, { ok: true }, `enquiry ${b.id} → ${b.status}`];
});
