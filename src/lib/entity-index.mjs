// The site's entity index, read straight from src/content (so astro.config.mjs, the remark auto-linker,
// the pages and the CI checks all agree). Entities: founders, companies, tools, ideas, comparisons,
// Founder Files and blog posts, each with the names it can be mentioned by.
//
// Anti-thin rule (master prompt §7): a founder or company page is indexable only with 150+ words of
// summary, 2+ sources and at least one related public Founder File or blog post. Otherwise it is
// noindex and left out of the sitemap (and the auto-linker doesn't link to it).
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { isLive } from './publishing.mjs';

const ROOT = 'src/content';
const PREFIX = { files: '/files/', blog: '/blog/', founders: '/founders/', companies: '/companies/', tools: '/tools/', ideas: '/ideas/', comparisons: '/compare/', solutions: '/solutions/', guides: '/' };
export const MIN_SUMMARY_WORDS = 150;
export const MIN_ENTITY_SOURCES = 2;

export const words = (s = '') => String(s).replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
export const norm = (s = '') => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();

function read(collection, root) {
  const dir = path.join(root, collection);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^[^_].*\.mdx?$/.test(f))
    .map((f) => {
      const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
      const slug = f.replace(/\.mdx?$/, '');
      return { collection, slug, data, body: content, url: collection === 'guides' ? `/${data.hub}/${slug}/` : `${PREFIX[collection]}${slug}/` };
    });
}

/** Names a Founder File's founders are known by (founder.people or founder.name, without "(…)" asides). */
export function fileFounderNames(data) {
  const raw = data.founder?.people?.length ? data.founder.people.map((p) => p.name) : [data.founder?.name];
  return raw.filter(Boolean).flatMap((n) => {
    const m = n.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    return m && !/withheld/i.test(m[2]) ? [m[1], m[2]] : [m ? m[1] : n];
  });
}

export function buildIndex({ root = ROOT, now = new Date() } = {}) {
  const all = Object.keys(PREFIX).flatMap((c) => read(c, root));
  const live = all.filter((e) => isLive(e.collection, e.data, now));
  const files = live.filter((e) => e.collection === 'files');
  const posts = live.filter((e) => e.collection === 'blog');

  const relatedFor = (e) => {
    const names = new Set([e.data.name, ...(e.data.aliases ?? [])].filter(Boolean).map(norm));
    const rel = files.filter((f) =>
      e.collection === 'founders' ? fileFounderNames(f.data).some((n) => names.has(norm(n))) : e.collection === 'companies' ? names.has(norm(f.data.company?.name)) : false,
    );
    const relIds = new Set(rel.map((f) => f.slug));
    const relPosts = posts.filter((p) => (p.data.relatedFiles ?? []).some((s) => relIds.has(s)));
    return { files: rel.map((f) => f.slug), posts: relPosts.map((p) => p.slug) };
  };

  const entities = live.map((e) => {
    const names = e.collection === 'files' ? fileFounderNames(e.data) : e.collection === 'blog' ? [] : [e.data.name ?? e.data.title, ...(e.data.aliases ?? [])].filter(Boolean);
    const related = ['founders', 'companies'].includes(e.collection) ? relatedFor(e) : { files: [], posts: [] };
    const indexable =
      ['founders', 'companies'].includes(e.collection)
        ? words(e.data.summary) >= MIN_SUMMARY_WORDS && (e.data.sources ?? []).length >= MIN_ENTITY_SOURCES && related.files.length + related.posts.length >= 1
        : true;
    return { collection: e.collection, slug: e.slug, url: e.url, names, related, indexable, tags: e.data.tags ?? [], category: e.data.category ?? [] };
  });
  return { entities, byUrl: new Map(entities.map((e) => [e.url, e])) };
}

let cached;
/** Cached for one build/process. */
export const entityIndex = () => (cached ??= buildIndex());

/** /tools/category/<slug>/ pages with fewer than `min` live tools: noindex and out of the sitemap. */
export function thinCategoryUrls(min, index = entityIndex()) {
  const counts = new Map();
  for (const e of index.entities.filter((x) => x.collection === 'tools')) for (const c of e.category) counts.set(c, (counts.get(c) ?? 0) + 1);
  return new Set([...counts].filter(([, n]) => n < min).map(([c]) => `/tools/category/${c}/`));
}

/** URLs of entity pages that must be noindex and kept out of the sitemap. */
export const thinEntityUrls = (index = entityIndex()) => new Set(index.entities.filter((e) => !e.indexable).map((e) => e.url));
