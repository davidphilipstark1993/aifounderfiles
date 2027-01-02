// Fails when two indexable pages share a title or description, or when their own text is mostly the same (doorway pages),
// or when a guide page is thin. Index pages (home, hubs, topics, categories) repeat their entries' summaries by design,
// so only article-like pages are compared for text; titles and descriptions must be unique everywhere. Compares runs of five words in <main>, leaving out runs found on many pages (shared panels).
import { builtPages, isNoindex, mainOf, report } from '../lib/dist.mjs';

export const MAX_OVERLAP = 0.35;
export const MIN_WORDS = 250;
const GUIDES = /^\/((solutions|services|ideas|compare|tools|ai-automation|ai-for-business|make-money-with-ai)\/(?!category\/)[^/]+|ai-for-[^/]+)\/$/;
const ARTICLES = /^\/((files|blog|founders|companies|solutions|services|ideas|compare|tools|ai-automation|ai-for-business|make-money-with-ai)\/(?!category\/)[^/]+|ai-for-[^/]+)\/$/;
const TOOL_PAGES = new Set(['/services/automation-calculator/', '/services/consultation/', '/services/ai-time-audit/']); // a form or a tool, not an article

const wordsOf = (html) => mainOf(html).replace(/<(script|style|form|noscript)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[#\w]+;/g, ' ').toLowerCase().match(/[\p{L}\p{N}’']+/gu) ?? [];
export const shingles = (words, n = 5) => new Set(words.slice(0, Math.max(0, words.length - n + 1)).map((_, i) => words.slice(i, i + n).join(' ')));

export function findDuplicates(pages) {
  const errors = [];
  const list = pages.filter((p) => !isNoindex(p.html)).map((p) => ({ path: p.urlPath, title: p.html.match(/<title>([^<]*)/)?.[1], desc: p.html.match(/<meta name="description" content="([^"]*)/)?.[1], words: wordsOf(p.html) }));
  for (const key of ['title', 'desc']) {
    const seen = new Map();
    for (const p of list) {
      if (p[key] && seen.has(p[key])) errors.push(`${p.path} has the same ${key === 'desc' ? 'description' : key} as ${seen.get(p[key])}`);
      else seen.set(p[key], p.path);
    }
  }
  for (const p of list) if (GUIDES.test(p.path) && !TOOL_PAGES.has(p.path) && p.words.length < MIN_WORDS) errors.push(`${p.path} is thin: ${p.words.length} words (minimum ${MIN_WORDS})`);
  const articles = list.filter((p) => ARTICLES.test(p.path));
  const sets = articles.map((p) => shingles(p.words));
  const freq = new Map();
  for (const s of sets) for (const x of s) freq.set(x, (freq.get(x) ?? 0) + 1);
  const common = Math.max(4, articles.length * 0.1);
  const own = sets.map((s) => new Set([...s].filter((x) => freq.get(x) <= common)));
  for (let i = 0; i < own.length; i++)
    for (let j = i + 1; j < own.length; j++) {
      const small = own[i].size < own[j].size ? own[i] : own[j];
      const big = small === own[i] ? own[j] : own[i];
      if (small.size < 100) continue;
      let shared = 0;
      for (const x of small) if (big.has(x)) shared++;
      if (shared / small.size > MAX_OVERLAP) errors.push(`${articles[i].path} and ${articles[j].path} share ${Math.round((shared / small.size) * 100)}% of their text`);
    }
  return errors;
}

if (import.meta.url === `file://${process.argv[1]}`) report('duplicates', findDuplicates(builtPages()));
