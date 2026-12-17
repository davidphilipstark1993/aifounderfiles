// The "public set": every URL that is public right now (with its content date), plus Coming-up teasers.
// The build publishes it at /public-set.json; the daily rebuild computes it from the repo and deploys only
// when the two differ (a scheduled file's date arriving, a post going live, a teaser appearing).
//   node scripts/publish/public-set.mjs           → prints {hash, entries}
import { createHash } from 'node:crypto';
import { loadContent } from '../lib/content.mjs';
import { isTeaser } from '../../src/lib/publishing.mjs';

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export function publicSet(items, now = new Date()) {
  const entries = [];
  for (const it of items) {
    if (it.public) entries.push(`${it.url}|${day(it.data.updatedDate ?? it.data.publishDate)}${it.data.publishDate && new Date(it.data.publishDate) > now ? '|early' : ''}`);
    else if (isTeaser(it.collection, it.data, now)) entries.push(`teaser:${it.collection}/${it.slug}|${day(it.data.publishDate)}`);
  }
  entries.sort();
  return { hash: createHash('sha256').update(entries.join('\n')).digest('hex'), entries };
}

export const urlsOf = (set) => set.entries.filter((e) => e.startsWith('/')).map((e) => e.split('|')[0]);

if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(publicSet(loadContent()), null, 1));
