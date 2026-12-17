// POST /api/ops/deploy/ (scope run:deploy) → asks Vercel for a production deploy through VERCEL_DEPLOY_HOOK_URL
// (a Vercel env var the owner sets). Without it, use `gh workflow run daily-rebuild.yml`.
import { opsRoute } from '../../lib/ops/auth.js';
import { env } from '../../lib/newsletter/env.js';

export const POST = opsRoute('/api/ops/deploy', 'run:deploy', async () => {
  const hook = env('VERCEL_DEPLOY_HOOK_URL');
  if (!hook) return [501, { ok: false, error: 'VERCEL_DEPLOY_HOOK_URL is not set in Vercel. Use: gh workflow run daily-rebuild.yml' }];
  const res = await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(20_000) });
  return res.ok ? [202, { ok: true }, 'deploy requested'] : [502, { ok: false, error: `deploy hook answered ${res.status}` }];
});
