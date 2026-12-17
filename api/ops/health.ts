// GET /api/ops/health/ → {ok, version}. Public on purpose: uptime checks and the daily-ops workflow use it
// to confirm the functions are deployed and which commit is live. It reveals nothing else.
const version = (process.env.VERCEL_GIT_COMMIT_SHA ?? 'unknown').slice(0, 40);

export function GET(): Response {
  return new Response(JSON.stringify({ ok: true, version }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}
