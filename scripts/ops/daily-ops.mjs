// Daily ops checks, run by .github/workflows/daily-ops.yml at 05:30 and 17:30 UTC.
//  1. Supabase keep-alive: one tiny REST query with the service-role key. Free projects pause after about
//     7 days without activity; this query is the activity. If Supabase does not answer, raise
//     "Supabase paused: restore project rmheearjtbclgsymtfoh".
//  2. Live health: the home page, one Founder File, /rss.xml, /sitemap-index.xml, /api/ops/health/ and
//     /api/subscribe/ (OPTIONS, must not be a 5xx).
//  3. TLS: the certificate must have more than 21 days left.
// Each check has its own ops-alert key, so an issue opens when it breaks and closes when it recovers.
// Prints no secrets and no personal data.
import tls from 'node:tls';
import { raiseAlert, resolveAlert } from '../lib/alert.mjs';

const SITE = (process.env.SITE_URL || 'https://aifounderfiles.com').replace(/\/$/, '');
const PROJECT_REF = 'rmheearjtbclgsymtfoh';
const SSL_MIN_DAYS = 21;

export const HEALTH_CHECKS = [
  { path: '/', expect: 200 },
  { path: '/files/sam-altman/', expect: 200 },
  { path: '/rss.xml', expect: 200 },
  { path: '/sitemap-index.xml', expect: 200 },
  { path: '/api/ops/health/', expect: 200, json: (b) => b?.ok === true },
  { path: '/api/subscribe/', method: 'OPTIONS', expect: 'not-5xx' },
];

const timeout = (ms) => AbortSignal.timeout(ms);

/** True when an error means the host does not exist or will not connect: what a paused project looks like. */
export function looksPaused(err) {
  const code = err?.cause?.code ?? err?.code ?? '';
  return ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED'].includes(code) || /fetch failed|getaddrinfo/i.test(String(err?.message ?? ''));
}

export async function keepAlive({ url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY, fetchImpl = fetch } = {}) {
  if (!url || !key) return { ok: true, skipped: 'SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set' };
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetchImpl(`${url.replace(/\/$/, '')}/rest/v1/newsletter_issues?select=id&limit=1`, { headers, signal: timeout(20_000) });
      if (res.status >= 500) throw Object.assign(new Error(`Supabase answered ${res.status}`), { status: res.status });
      if (!res.ok) return { ok: false, paused: false, detail: `Supabase answered ${res.status} to the keep-alive query.` };
      // Record the heartbeat where migration 004 exists; a missing table is not an error.
      await fetchImpl(`${url.replace(/\/$/, '')}/rest/v1/ops_state?on_conflict=key`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ key: 'last_keepalive', value: { at: new Date().toISOString() }, updated_at: new Date().toISOString() }),
        signal: timeout(20_000),
      }).catch(() => {});
      return { ok: true };
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
  return { ok: false, paused: looksPaused(lastErr) || (lastErr?.status ?? 0) >= 500, detail: String(lastErr?.cause?.code ?? lastErr?.message ?? lastErr) };
}

export async function checkUrl(check, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`${SITE}${check.path}`, { method: check.method ?? 'GET', redirect: 'manual', signal: timeout(20_000) });
    const statusOk = check.expect === 'not-5xx' ? res.status < 500 : res.status === check.expect;
    let bodyOk = true;
    if (statusOk && check.json) bodyOk = check.json(await res.json().catch(() => null));
    return { ...check, status: res.status, ok: statusOk && bodyOk };
  } catch (err) {
    return { ...check, status: 0, ok: false, error: String(err?.cause?.code ?? err?.message ?? err) };
  }
}

export function certDaysLeft(host) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port: 443, servername: host, timeout: 15_000 }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      if (!cert?.valid_to) return reject(new Error('no certificate'));
      resolve(Math.floor((new Date(cert.valid_to).getTime() - Date.now()) / 86_400_000));
    });
    socket.on('error', reject);
    socket.on('timeout', () => socket.destroy(new Error('TLS timeout')));
  });
}

async function main() {
  let failed = 0;

  // 1. Supabase
  const ka = await keepAlive();
  if (ka.skipped) console.log(`::notice::Keep-alive skipped: ${ka.skipped}.`);
  else if (ka.ok) {
    console.log('Supabase keep-alive: OK');
    await resolveAlert({ key: 'supabase-paused', body: 'Supabase answered the keep-alive query again.' });
    await resolveAlert({ key: 'supabase-error', body: 'Supabase answered the keep-alive query normally.' });
  } else {
    failed++;
    if (ka.paused) {
      await raiseAlert({
        key: 'supabase-paused',
        title: `Supabase paused: restore project ${PROJECT_REF}`,
        body: `The keep-alive query could not reach Supabase (${ka.detail}).\n\nEverything server-side depends on it: subscribe, /admin/, the weekly send.\nRestore it: Supabase MCP restoreProject("${PROJECT_REF}") or Supabase dashboard > project > Restore. Free, but a paused project can only be restored for a limited time.`,
      });
    } else {
      await raiseAlert({ key: 'supabase-error', title: 'Supabase keep-alive query failed', body: ka.detail });
    }
  }

  // 2. Live health
  const results = await Promise.all(HEALTH_CHECKS.map((c) => checkUrl(c)));
  for (const r of results) console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${r.method ?? 'GET'} ${r.path} → ${r.status || r.error}`);
  const bad = results.filter((r) => !r.ok);
  if (bad.length) {
    failed++;
    await raiseAlert({
      key: 'site-health',
      title: `Site health: ${bad.length} check(s) failing`,
      body: bad.map((r) => `${r.method ?? 'GET'} ${SITE}${r.path} → ${r.status || r.error} (expected ${r.expect})`).join('\n'),
    });
  } else await resolveAlert({ key: 'site-health', body: 'All health checks pass again.' });

  // 3. TLS certificate
  const host = new URL(SITE).hostname;
  try {
    const days = await certDaysLeft(host);
    console.log(`TLS certificate for ${host}: ${days} days left`);
    if (days < SSL_MIN_DAYS) {
      failed++;
      await raiseAlert({ key: 'tls-expiry', title: `TLS certificate for ${host} expires in ${days} days`, body: 'Vercel renews certificates automatically; if this persists, check the domain in the Vercel dashboard (owner).' });
    } else await resolveAlert({ key: 'tls-expiry', body: `Certificate renewed: ${days} days left.` });
  } catch (err) {
    failed++;
    await raiseAlert({ key: 'tls-expiry', title: `Could not read the TLS certificate for ${host}`, body: String(err?.message ?? err) });
  }

  if (failed) process.exitCode = 1;
  // Tells the workflow the script reported its own failures, so it does not raise a second alert.
  if (process.env.ALERT_RAISED_FILE) (await import('node:fs')).writeFileSync(process.env.ALERT_RAISED_FILE, '1');
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
