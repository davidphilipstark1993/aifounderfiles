// Live verification of the deployed site (§25). Read-only: it never signs up, sends or writes anything.
//   node scripts/checks/live.mjs [--base https://aifounderfiles.com] [--json out.json]
// Expectations come from this checkout's content (what should be live, what must stay unpublished), so run it
// from the commit that is deployed; it warns when /api/ops/health/ reports a different commit.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { loadContent } from '../lib/content.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const BASE = opt('--base', 'https://aifounderfiles.com').replace(/\/$/, '');

const results = [];
const record = (name, ok, detail = '') => results.push({ name, ok, detail });

async function req(path, init = {}) {
  const res = await fetch(`${BASE}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'aiff-live-check' }, ...init });
  return res;
}

async function expectStatus(path, want, label = path) {
  try {
    const res = await req(path);
    await res.arrayBuffer();
    record(`${label} → ${want}`, res.status === want, res.status === want ? '' : `got ${res.status}`);
    return res;
  } catch (err) {
    record(`${label} → ${want}`, false, err.message);
  }
}

/** Runs async jobs with at most `n` in flight. */
async function pool(jobs, n = 8) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: n }, async () => {
    while (queue.length) await queue.shift()();
  }));
}

const PAGES_200 = ['/', '/archive/', '/founders/', '/companies/', '/blog/', '/about/', '/editorial-policy/', '/privacy/', '/terms/', '/contact/', '/sponsor/', '/services/', '/proof/', '/proof/renovation-enquiries/', '/services/ai-operations-management/', '/services/consultation/', '/services/ai-time-audit/', '/ai-for-letting-agents/', '/ai-for-trades/', '/ai-for-business/', '/ai-automation/', '/make-money-with-ai/', '/services/automation-calculator/', '/subscribe/', '/subscribe/starter-worksheet/', '/rss.xml', '/sitemap-index.xml', '/robots.txt', '/llms.txt', '/files/rss.xml', '/blog/rss.xml'];
const HUBS = { tools: '/tools/', ideas: '/ideas/', comparisons: '/compare/', products: '/products/', solutions: '/solutions/' };

export async function runLive() {
  const now = new Date();
  const content = loadContent(undefined, now);
  const jobs = [];

  // Deployed commit
  jobs.push(async () => {
    try {
      const h = await (await req('/api/ops/health/')).json();
      const sha = /^[0-9a-f]{40}$/.test(h.version ?? '');
      record('/api/ops/health/ → {ok:true, version:<sha>}', h.ok === true && sha, sha ? h.version.slice(0, 7) : JSON.stringify(h));
      let head = '';
      try {
        head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
      } catch {
        // not a git checkout
      }
      if (head && sha && head !== h.version) console.log(`::warning::Deployed ${h.version.slice(0, 7)} differs from this checkout ${head.slice(0, 7)}: expectations may not match.`);
    } catch (err) {
      record('/api/ops/health/', false, err.message);
    }
  });

  for (const p of PAGES_200) jobs.push(() => expectStatus(p, 200));
  for (const [col, hub] of Object.entries(HUBS)) {
    const live = content.some((c) => c.collection === col && c.public);
    jobs.push(() => expectStatus(hub, live ? 200 : 404, `${hub} (${live ? 'has live entries' : 'no live entries: hidden'})`));
  }

  // Every live file and post answers 200; every unpublished entry (any collection) answers 404.
  for (const c of content) {
    if (c.public && (c.collection === 'files' || c.collection === 'blog')) jobs.push(() => expectStatus(c.url, 200, `live ${c.collection}: ${c.url}`));
    if (!c.public) jobs.push(() => expectStatus(c.url, 404, `unpublished ${c.collection}: ${c.url}`));
  }

  // Redirects
  jobs.push(async () => {
    const res = await req('/files/');
    record('/files/ → 308 /archive/', res.status === 308 && new URL(res.headers.get('location') ?? '', BASE).pathname === '/archive/', `${res.status} ${res.headers.get('location') ?? ''}`);
  });
  jobs.push(async () => {
    const res = await req('/go/live-check-unknown-link/');
    const loc = new URL(res.headers.get('location') ?? 'x:', BASE);
    record('/go/<unknown>/ → safe 302 home', res.status === 302 && loc.origin === BASE && loc.pathname === '/', `${res.status} ${res.headers.get('location') ?? ''}`);
    record('/go/ is no-store + noindex', /no-store/.test(res.headers.get('cache-control') ?? '') && /noindex/.test(res.headers.get('x-robots-tag') ?? ''));
  });
  // Hostile slugs: follow our own redirects (trailing slash), and the final hop must never leave the site.
  for (const probe of ['/go/evil.example/', '/go/https%3A%2F%2Fevil.example/', '/go//evil.example/', '/go/%2F%2Fevil.example/', '/go/..%2F..%2Fevil.example/']) {
    jobs.push(async () => {
      let path = probe;
      let res;
      for (let hop = 0; hop < 4; hop++) {
        res = await req(path);
        await res.arrayBuffer();
        const loc = res.headers.get('location');
        if (!loc || res.status < 300 || res.status > 399) break;
        const next = new URL(loc, `${BASE}${path}`);
        if (next.origin !== BASE) break;
        if (next.pathname === '/') break;
        path = next.pathname + next.search;
      }
      const loc = res.headers.get('location') ?? '';
      const offsite = loc && new URL(loc, BASE).origin !== BASE;
      record(`/go/ not an open redirect: ${probe}`, !offsite, `${res.status} ${loc}`);
    });
  }

  // Security headers
  for (const p of ['/', '/admin/']) {
    jobs.push(async () => {
      const res = await req(p);
      await res.arrayBuffer();
      const h = (k) => res.headers.get(k) ?? '';
      const csp = h('content-security-policy') || h('content-security-policy-report-only');
      const missing = [];
      if (!/frame-ancestors 'none'/.test(csp)) missing.push('CSP');
      if (h('x-content-type-options') !== 'nosniff') missing.push('nosniff');
      if (!h('referrer-policy')) missing.push('Referrer-Policy');
      if (!/camera=\(\)/.test(h('permissions-policy'))) missing.push('Permissions-Policy');
      if (h('x-frame-options') !== 'DENY') missing.push('X-Frame-Options');
      if (p === '/admin/') {
        if (!/no-store/.test(h('cache-control'))) missing.push('no-store');
        if (!/noindex/.test(h('x-robots-tag'))) missing.push('noindex');
      }
      record(`security headers on ${p}`, missing.length === 0, missing.length ? `missing ${missing.join(', ')}` : '');
    });
  }

  // Ops API refuses without a token, without details
  jobs.push(async () => {
    const res = await req('/api/ops/metrics/');
    const body = await res.text();
    record('/api/ops/metrics/ without token → 401', res.status === 401 && body === '{"ok":false}', `${res.status} ${body.slice(0, 60)}`);
  });

  // GA must not load before consent: no gtag script in the served HTML (it is injected only after Accept).
  // JSON-LD on the home page, one file and one post parses.
  const sample = [
    '/',
    content.find((c) => c.public && c.collection === 'files')?.url,
    content.find((c) => c.public && c.collection === 'blog')?.url,
  ].filter(Boolean);
  for (const p of sample) {
    jobs.push(async () => {
      const html = await (await req(p)).text();
      // The consent banner's inline loader adds the gtag script only after Accept; a <script src> tag would load it for everyone.
      if (p === '/') record('no Google Analytics <script src> before consent (/)', !/<script[^>]+src=["']https:\/\/www\.googletagmanager\.com/i.test(html));
      const blocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      let ok = blocks.length > 0;
      const types = [];
      for (const b of blocks) {
        try {
          const j = JSON.parse(b);
          for (const node of j['@graph'] ?? [j]) types.push(node['@type']);
          if (!String(j['@context'] ?? '').includes('schema.org')) ok = false;
        } catch {
          ok = false;
        }
      }
      record(`JSON-LD parses on ${p}`, ok, types.flat().join(', '));
    });
  }

  await pool(jobs);
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const t0 = Date.now();
  const res = await runLive();
  res.sort((a, b) => Number(a.ok) - Number(b.ok) || a.name.localeCompare(b.name));
  for (const r of res) console.log(`${r.ok ? '✓' : '✖'} ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
  const failed = res.filter((r) => !r.ok).length;
  console.log(`\nlive: ${res.length - failed}/${res.length} passed against ${BASE} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ base: BASE, at: new Date().toISOString(), results: res }, null, 2));
  process.exitCode = failed ? 1 : 0;
}
