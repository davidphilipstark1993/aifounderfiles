// Every internal link and asset in dist/ resolves to a built file (or a redirect in vercel.json, or an API route).
import fs from 'node:fs';
import path from 'node:path';
import { DIST, builtPages, report } from '../lib/dist.mjs';

const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
const redirectSources = (vercel.redirects ?? []).map((r) => r.source);
const rewriteSources = (vercel.rewrites ?? []).map((r) => r.source);

export function resolves(urlPath, dist = DIST) {
  const p = decodeURIComponent(urlPath.split(/[?#]/)[0]);
  if (p.startsWith('/api/')) return fs.existsSync(path.join('api', p.slice(5).replace(/\/$/, '') + '.ts')) || fs.existsSync(path.join('api', p.slice(5), 'index.ts'));
  const toPattern = (src) => new RegExp(`^${src.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/:\w+\*?/g, '[^/]+')}$`);
  if ([...redirectSources, ...rewriteSources].some((s) => toPattern(s).test(p))) return true;
  const f = path.join(dist, p);
  return (fs.existsSync(f) && fs.statSync(f).isFile()) || fs.existsSync(path.join(f, 'index.html'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errors = [];
  let n = 0;
  const seen = new Set();
  for (const page of builtPages()) {
    for (const m of page.html.matchAll(/\s(?:href|src|srcset|content)="([^"]+)"/g)) {
      for (const raw of m[1].split(',').map((s) => s.trim().split(/\s+/)[0])) {
        let u = raw;
        if (u.startsWith('https://aifounderfiles.com/')) u = u.slice('https://aifounderfiles.com'.length);
        if (!u.startsWith('/') || u.startsWith('//')) continue;
        n++;
        const key = u.split(/[?#]/)[0];
        if (seen.has(key)) continue;
        seen.add(key);
        if (!resolves(key)) errors.push(`${page.urlPath}: ${key} does not resolve`);
      }
    }
  }
  console.log(`${n} internal references (${seen.size} distinct) checked.`);
  report('links', errors);
}
