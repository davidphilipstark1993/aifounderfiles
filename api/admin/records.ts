// The same commercial records as /api/ops/records/, for the signed-in admin page. Writes are same-origin and audited.
import { agreementUrl } from '../../lib/billing/agreement.js';
import { isAdmin } from '../../lib/newsletter/admin-auth.js';
import { adminClient } from '../../lib/newsletter/supabase.js';
import { adminWrite } from '../../lib/ops/admin-write.js';
import { ACTION_SCOPE, RESOURCES, listRecords, runAction, saveRecord, type Result } from '../../lib/ops/records.js';

const json = ([status, body]: Result) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function GET(request: Request): Promise<Response> {
  if (!isAdmin(request)) return json([401, { ok: false, error: 'Not signed in.' }]);
  const q = new URL(request.url).searchParams;
  const type = q.get('type') ?? '';
  if (!Object.hasOwn(RESOURCES, type)) return json([400, { ok: false, error: 'Unknown type.' }]);
  return json(await listRecords(adminClient(), type, q));
}

const write = (creating: boolean) =>
  adminWrite('/api/admin/records', async (request) => {
    const q = new URL(request.url).searchParams;
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = q.get('action');
    if (creating && action) return json(Object.hasOwn(ACTION_SCOPE, action) ? await runAction(adminClient(), action, String(b.id ?? ''), b.days, agreementUrl) : [400, { ok: false, error: 'Unknown action.' }]);
    const type = q.get('type') ?? '';
    if (!Object.hasOwn(RESOURCES, type) || !RESOURCES[type].write) return json([400, { ok: false, error: 'Unknown type.' }]);
    return json(await saveRecord(adminClient(), type, b, creating));
  });
export const POST = write(true);
export const PATCH = write(false);
