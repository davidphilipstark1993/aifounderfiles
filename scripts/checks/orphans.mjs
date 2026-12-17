// Every indexable page needs at least 2 internal inbound links from the <main> content of OTHER pages
// (header and footer links don't count: they are on every page). Home, and the utility pages that the
// site-wide header or footer links to (about, terms, contact...), are exempt: every page links to them.
// `--report` prints the list without failing (for the weekly report).
import { builtPages, isNoindex, mainOf, report } from '../lib/dist.mjs';

export const MIN_INBOUND = 2;

export function inboundCounts(pages) {
  const inbound = new Map(pages.map((p) => [p.urlPath, new Set()]));
  for (const p of pages) {
    for (const m of mainOf(p.html).matchAll(/href="(?:https:\/\/aifounderfiles\.com)?(\/[^"#?]*)/g)) {
      let target = m[1];
      if (!target.endsWith('/') && !/\.\w+$/.test(target)) target += '/';
      if (target !== p.urlPath && inbound.has(target)) inbound.get(target).add(p.urlPath);
    }
  }
  return inbound;
}

/** Pages linked from the site-wide header or footer (read from the home page). */
export function globalNavTargets(pages) {
  const home = pages.find((p) => p.urlPath === '/')?.html ?? '';
  const chrome = [...home.matchAll(/<(header|footer)\b[\s\S]*?<\/\1>/g)].map((m) => m[0]).join('');
  return new Set([...chrome.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]));
}

export function orphans(pages, min = MIN_INBOUND) {
  const counts = inboundCounts(pages);
  const global = globalNavTargets(pages);
  return pages.filter((p) => p.urlPath !== '/' && !global.has(p.urlPath) && !isNoindex(p.html) && counts.get(p.urlPath).size < min).map((p) => ({ path: p.urlPath, inbound: [...counts.get(p.urlPath)] }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const list = orphans(builtPages());
  const lines = list.map((o) => `${o.path} has ${o.inbound.length} inbound link(s) from page content${o.inbound.length ? ` (${o.inbound.join(', ')})` : ''}`);
  if (process.argv.includes('--report')) console.log(lines.join('\n') || 'No orphans.');
  else report('orphans', lines);
}
