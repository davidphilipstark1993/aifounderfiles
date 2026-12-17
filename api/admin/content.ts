// GET /api/admin/content/ → the content pipeline, built from the repo's own content files (bundled with the
// function via vercel.json includeFiles, never served publicly): drafts, scheduled items with dates,
// fact-check status and freshness flags.
import { isAdmin } from '../../lib/newsletter/admin-auth.js';
import { contentPipeline } from '../../lib/ops/pipeline.js';

const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export async function GET(request: Request): Promise<Response> {
  if (!isAdmin(request)) return json({ ok: false, error: 'Not signed in.' }, 401);
  return json({ ok: true, items: contentPipeline() });
}
