// Performance budget on the built site: JavaScript per page under 50 KB gzipped (inline + same-site scripts),
// and no HTML page over 1 MB.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { DIST, builtPages, report } from '../lib/dist.mjs';

export const JS_BUDGET = 50 * 1024;
export const HTML_BUDGET = 1_000_000;
const gz = (s) => zlib.gzipSync(s).length;

export function pageJsBytes(html, dist = DIST) {
  let total = 0;
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const [, attrs, inline] = m;
    if (/type="application\/(ld\+)?json"/.test(attrs)) continue;
    const src = attrs.match(/\ssrc="(\/[^"]+)"/)?.[1];
    if (src) {
      const f = path.join(dist, src.split('?')[0]);
      if (fs.existsSync(f)) total += gz(fs.readFileSync(f));
    } else total += gz(inline);
  }
  return total;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errors = [];
  let worst = { path: '', js: 0 };
  for (const p of builtPages()) {
    const js = pageJsBytes(p.html);
    if (js > worst.js) worst = { path: p.urlPath, js };
    if (js > JS_BUDGET) errors.push(`${p.urlPath}: ${Math.round(js / 1024)} KB of JS gzipped (budget 50 KB)`);
    if (Buffer.byteLength(p.html) > HTML_BUDGET) errors.push(`${p.urlPath}: HTML over 1 MB`);
  }
  console.log(`Heaviest JS: ${worst.path} at ${(worst.js / 1024).toFixed(1)} KB gzipped.`);
  report('budget', errors);
}
