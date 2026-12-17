// Walks the built site (dist/) for CI checks.
import fs from 'node:fs';
import path from 'node:path';

export const DIST = 'dist';

/** [{urlPath, file, html}] for every built index.html. */
export function builtPages(dist = DIST) {
  const pages = [];
  (function walk(dir) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.name === 'index.html') {
        const urlPath = ('/' + path.relative(dist, path.dirname(p)).split(path.sep).join('/') + '/').replace(/\/+/g, '/');
        pages.push({ urlPath, file: p, html: fs.readFileSync(p, 'utf8') });
      }
    }
  })(dist);
  return pages.sort((a, b) => a.urlPath.localeCompare(b.urlPath));
}

export const isNoindex = (html) => /<meta name="robots" content="[^"]*noindex/.test(html);

/** The <main> element only: links in the header and footer appear on every page and say nothing about a page's importance. */
export const mainOf = (html) => html.match(/<main[\s\S]*?<\/main>/)?.[0] ?? html;

export function jsonLdBlocks(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
}

export function report(name, errors, warnings = []) {
  for (const w of warnings) console.log(`  ! ${w}`);
  if (errors.length) {
    console.error(`${name}: ${errors.length} problem(s)\n${errors.map((e) => `  ✗ ${e}`).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`${name}: ✓ no problems${warnings.length ? ` (${warnings.length} warning(s))` : ''}`);
}
