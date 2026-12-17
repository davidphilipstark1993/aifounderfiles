// GET /api/admin/overview/ → the Overview tab: deployed commit, the ops snapshot (migration 007), and the
// number of open ops-alert issues on the public GitHub repo.
import { isAdmin } from '../../lib/newsletter/admin-auth.js';
import { adminClient } from '../../lib/newsletter/supabase.js';

const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const REPO = 'davidphilipstark1993/aifounderfiles';

async function openAlerts(): Promise<number | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/issues?labels=ops-alert&state=open&per_page=100`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'aiff-admin' },
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? ((await res.json()) as unknown[]).length : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request): Promise<Response> {
  if (!isAdmin(request)) return json({ ok: false, error: 'Not signed in.' }, 401);
  const supabase = adminClient();
  const [snap, alerts] = await Promise.all([supabase.rpc('ops_snapshot'), openAlerts()]);
  return json({
    ok: true,
    version: (process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev').slice(0, 7),
    snapshot: snap.error ? null : snap.data,
    snapshotError: snap.error ? 'Snapshot unavailable: migration 007 is not applied yet.' : null,
    openAlerts: alerts,
  });
}
