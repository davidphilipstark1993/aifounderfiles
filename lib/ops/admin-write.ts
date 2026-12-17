// Wraps a state-changing /api/admin/* handler (§22): signed in, same origin (CSRF), then an audit entry with
// the action name and result status. Never logs the request body (it can hold emails or content).
import { isAdmin, sameOrigin } from '../newsletter/admin-auth.js';
import { adminClient } from '../newsletter/supabase.js';
import { audit } from './auth.js';

const json = (body: Record<string, unknown>, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export function adminWrite(route: string, handler: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    if (!isAdmin(request)) return json({ ok: false, error: 'Not signed in.' }, 401);
    if (!sameOrigin(request)) return json({ ok: false, error: 'Request refused (origin).' }, 403);
    let action = '';
    try {
      const b = (await request.clone().json()) as { action?: unknown };
      action = typeof b?.action === 'string' ? b.action.slice(0, 40) : '';
    } catch {
      // not JSON: the handler will reject it
    }
    const res = await handler(request);
    await audit(adminClient(), { actor: 'admin', route, method: request.method, status: res.status, summary: action ? `action: ${action}` : undefined });
    return res;
  };
}
