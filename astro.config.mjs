// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import fs from 'node:fs';
import matter from 'gray-matter';
// One source of truth for the hub threshold, shared with the /topics/ pages.
import { HUB_MIN_FILES } from './src/lib/site.ts';
import { isLive } from './src/lib/publishing.mjs';
import { entityIndex, thinEntityUrls, thinCategoryUrls } from './src/lib/entity-index.mjs';
import { CATEGORY_MIN_TOOLS } from './src/data/tool-categories.ts';
import { affiliateLinkPlugin, autolinkPlugin, targetsFrom } from './src/lib/remark-autolink.mjs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// The Markdown processor Astro itself depends on (not a separately pinned copy), extended with one plugin.
const astroRequire = createRequire(createRequire(import.meta.url).resolve('astro/package.json'));
const { satteri } = await import(pathToFileURL(astroRequire.resolve('@astrojs/markdown-satteri')).href);

const SITE_URL = 'https://aifounderfiles.com';

// <lastmod> for the sitemap: each file and post's updatedDate (or publishDate); index pages take the newest of those.
// Pages with no content date (about, privacy, etc.) get no lastmod rather than a made-up one.
/** @type {Map<string, Date>} */
const lastmod = new Map();
const now = Date.now();
for (const [dir, prefix] of [['src/content/files', '/files/'], ['src/content/blog', '/blog/']]) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((f) => /^[^_].*\.mdx?$/.test(f))) {
    const { data } = matter(fs.readFileSync(`${dir}/${f}`, 'utf8'));
    if (!isLive(prefix === '/blog/' ? 'blog' : 'files', data)) continue;
    const d = new Date(data.updatedDate ?? data.publishDate);
    if (Number.isNaN(d.getTime()) || d.getTime() > now) continue;
    lastmod.set(`${SITE_URL}${prefix}${f.replace(/\.mdx?$/, '')}/`, d);
  }
}
const newest = (/** @type {string} */ prefix) =>
  [...lastmod].filter(([u]) => u.startsWith(`${SITE_URL}${prefix}`)).reduce((/** @type {Date | undefined} */ a, [, d]) => (!a || d > a ? d : a), undefined);
const newestFile = newest('/files/');
const newestAny = [newestFile, newest('/blog/')].reduce((a, d) => (d && (!a || d > a) ? d : a), undefined);
for (const p of ['/founders/', '/companies/', '/archive/', '/topics/']) if (newestFile) lastmod.set(`${SITE_URL}${p}`, newestFile);
if (newestAny) lastmod.set(`${SITE_URL}/`, newestAny);
const blogNewest = newest('/blog/');
if (blogNewest) lastmod.set(`${SITE_URL}/blog/`, blogNewest);

// Founders, Companies and Archive are empty (and noindex) until an article is published, so keep them out of the sitemap.
const hasPublishedFiles = fs
  .readdirSync('src/content/files')
  .filter((f) => /^[^_].*\.mdx?$/.test(f))
  .some((f) => isLive('files', matter(fs.readFileSync(`src/content/files/${f}`, 'utf8')).data));
const emptyIndexes = ['/founders/', '/companies/', '/archive/'];

const blogDir = 'src/content/blog';
const hasPublishedPosts =
  fs.existsSync(blogDir) &&
  fs
    .readdirSync(blogDir)
    .filter((f) => /^[^_].*\.mdx?$/.test(f))
    .some((f) => isLive('blog', matter(fs.readFileSync(`${blogDir}/${f}`, 'utf8')).data));

// Topic hubs are noindex until they hold HUB_MIN_FILES articles, so keep thin ones out of the sitemap too.
/** @type {Record<string, number>} */
const pillarCounts = {};
for (const f of fs.readdirSync('src/content/files').filter((f) => /^[^_].*\.mdx?$/.test(f))) {
  const { data } = matter(fs.readFileSync(`src/content/files/${f}`, 'utf8'));
  if (!isLive('files', data)) continue;
  const pillar = data.pillar ?? 'founder-files';
  pillarCounts[pillar] = (pillarCounts[pillar] ?? 0) + 1;
}
/** @param {string} page */
const isThinHub = (page) => {
  const slug = page.match(/\/topics\/([\w-]+)\/$/)?.[1];
  return slug !== undefined && (pillarCounts[slug] ?? 0) < HUB_MIN_FILES;
};

// Astro caches each entry's rendered Markdown keyed on that entry alone (node_modules/.astro/data-store.json,
// which Vercel's build cache keeps). Auto-links depend on OTHER entries, so when the set of link targets
// changes, drop the cache and re-render everything rather than serve stale or broken links.
{
  const hash = createHash('sha256').update(JSON.stringify(targetsFrom(entityIndex()))).digest('hex');
  const marker = 'node_modules/.astro/aiff-autolink-targets.hash';
  const previous = fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8') : '';
  if (previous !== hash) {
    fs.rmSync('node_modules/.astro/data-store.json', { force: true });
    fs.mkdirSync('node_modules/.astro', { recursive: true });
    fs.writeFileSync(marker, hash);
  }
}

// Entity pages that fail the anti-thin rule, and tool categories with too few tools, are noindex: keep them out.
const thinPaths = new Set([...thinEntityUrls(entityIndex()), ...thinCategoryUrls(CATEGORY_MIN_TOOLS, entityIndex())]);

export default defineConfig({
  site: 'https://aifounderfiles.com',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  markdown: {
    // Astro's default processor (Sätteri) with two additions: link the first mention of a founder, company or
    // tool that has an indexable page, and mark /go/ links as sponsored (src/lib/remark-autolink.mjs).
    processor: satteri({ mdastPlugins: [autolinkPlugin, affiliateLinkPlugin] }),
  },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) =>
        !page.includes('/subscribed/') &&
        !page.includes('/check-your-inbox/') &&
        !page.includes('/preferences/') &&
        !page.includes('/admin/') &&
        !isThinHub(page) &&
        !thinPaths.has(new URL(page).pathname) &&
        (hasPublishedFiles || !emptyIndexes.some((p) => page.endsWith(p))) &&
        (hasPublishedPosts || !page.endsWith('/blog/')),
      // One sitemap per content type (sitemap-files-0.xml, sitemap-blog-0.xml, ...); everything else goes to
      // sitemap-pages-0.xml. sitemap-index.xml stays the entry point. Empty types write no file.
      chunks: Object.fromEntries(
        [['files', '/files/'], ['blog', '/blog/'], ['tools', '/tools/'], ['compare', '/compare/'], ['ideas', '/ideas/'], ['founders', '/founders/'], ['companies', '/companies/'], ['products', '/products/']].map(
          ([name, prefix]) => [name, (/** @type {{url: string}} */ item) => (new URL(item.url).pathname.startsWith(prefix) && new URL(item.url).pathname !== prefix ? item : undefined)],
        ),
      ),
      serialize: (item) => {
        const d = lastmod.get(item.url) ?? (item.url.includes('/topics/') ? lastmod.get(`${SITE_URL}/topics/`) : undefined);
        return d ? { ...item, lastmod: d.toISOString() } : item;
      },
    }),
  ],
});
