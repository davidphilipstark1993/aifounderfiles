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
import { citationPlugin } from './src/lib/citations.mjs';
import { gitDates } from './scripts/lib/git-dates.mjs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// The Markdown processor Astro itself depends on (not a separately pinned copy), extended with one plugin.
const astroRequire = createRequire(createRequire(import.meta.url).resolve('astro/package.json'));
const { satteri } = await import(pathToFileURL(astroRequire.resolve('@astrojs/markdown-satteri')).href);

const SITE_URL = 'https://aifounderfiles.com';

// <lastmod> for the sitemap: each file and post's updatedDate (or publishDate); each tool and comparison's
// updatedDate ?? lastVerified ?? publishDate; index pages take the newest of those. A date in the future is skipped
// for the next candidate. Static pages (about, privacy, etc.) take the date
// their source file last changed in Git; if that can't be known they get no lastmod rather than a made-up one.
/** @type {Map<string, Date>} */
const lastmod = new Map();
const now = Date.now();
/** The first of `dates` that is a real date not in the future. @param {unknown[]} dates */
const pastDate = (dates) => dates.filter(Boolean).map((v) => new Date(/** @type {string} */ (v))).find((d) => !Number.isNaN(d.getTime()) && d.getTime() <= now);
/** @type {Map<string, Date>} newest live tool date per /tools/category/<slug>/ */
const categoryLastmod = new Map();
for (const [dir, prefix, collection] of [['src/content/files', '/files/', 'files'], ['src/content/blog', '/blog/', 'blog'], ['src/content/tools', '/tools/', 'tools'], ['src/content/comparisons', '/compare/', 'comparisons'], ['src/content/solutions', '/solutions/', 'solutions'], ['src/content/ideas', '/ideas/', 'ideas'], ['src/content/guides', '/', 'guides']]) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((f) => /^[^_].*\.mdx?$/.test(f))) {
    const { data } = matter(fs.readFileSync(`${dir}/${f}`, 'utf8'));
    if (!isLive(collection, data)) continue;
    const d =
      collection === 'files'
        ? // A Founder File dated in the future is a live early read: fall back to when it was last checked, then to the build.
          (pastDate([data.updatedDate, data.publishDate, data.lastVerified, data.factCheck?.checkedDate]) ?? new Date(now))
        : collection === 'blog'
          ? pastDate([data.updatedDate ?? data.publishDate])
          : pastDate([data.updatedDate, data.lastVerified, data.publishDate]);
    if (!d) continue;
    lastmod.set(`${SITE_URL}${prefix}${collection === 'guides' ? `${data.hub}/` : ''}${f.replace(/\.mdx?$/, '')}/`, d);
    if (collection === 'tools')
      for (const c of data.category ?? []) {
        const prev = categoryLastmod.get(c);
        if (!prev || d > prev) categoryLastmod.set(c, d);
      }
  }
}
for (const [c, d] of categoryLastmod) lastmod.set(`${SITE_URL}/tools/category/${c}/`, d);
const newest = (/** @type {string} */ prefix) =>
  [...lastmod].filter(([u]) => u.startsWith(`${SITE_URL}${prefix}`)).reduce((/** @type {Date | undefined} */ a, [, d]) => (!a || d > a ? d : a), undefined);
const newestFile = newest('/files/');
const newestAny = [newestFile, newest('/blog/')].reduce((a, d) => (d && (!a || d > a) ? d : a), undefined);
for (const p of ['/founders/', '/companies/', '/archive/', '/topics/']) if (newestFile) lastmod.set(`${SITE_URL}${p}`, newestFile);
if (newestAny) lastmod.set(`${SITE_URL}/`, newestAny);
const blogNewest = newest('/blog/');
if (blogNewest) lastmod.set(`${SITE_URL}/blog/`, blogNewest);
for (const p of ['/tools/', '/compare/', '/solutions/', '/ideas/']) {
  const d = newest(p);
  if (d) lastmod.set(`${SITE_URL}${p}`, d);
}

const STATIC_PAGES = ['about', 'contact', 'editorial-policy', 'privacy', 'proof', 'proof/renovation-enquiries', 'sponsor', 'subscribe', 'terms', 'ai-for-letting-agents', 'ai-for-trades', 'ai-for-business', 'ai-automation', 'make-money-with-ai'];
for (const [file, d] of gitDates(STATIC_PAGES.map((p) => `src/pages/${p}.astro`))) lastmod.set(`${SITE_URL}/${file.slice('src/pages/'.length, -'.astro'.length)}/`, d);
// The Opportunity Finder's advice lives in a data file, so either file changing counts.
const finderDate = [...gitDates(['src/pages/services/automation-calculator.astro', 'src/data/automation-jobs.ts']).values()].sort((a, b) => b.getTime() - a.getTime())[0];
// /services/ gets its prices and copy from a data file, so either file changing counts.
const servicesDate = [...gitDates(['src/pages/services.astro', 'src/data/services.json']).values()].sort((a, b) => b.getTime() - a.getTime())[0];
if (servicesDate) lastmod.set(`${SITE_URL}/services/`, servicesDate);

for (const [file, d] of gitDates(['consultation', 'ai-time-audit'].map((p) => `src/pages/services/${p}.astro`))) lastmod.set(`${SITE_URL}/${file.slice('src/pages/'.length, -'.astro'.length)}/`, d);
if (finderDate) lastmod.set(`${SITE_URL}/services/automation-calculator/`, finderDate);
if (servicesDate) lastmod.set(`${SITE_URL}/services/ai-operations-management/`, servicesDate);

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
// or the citation code changes, drop the cache and re-render everything rather than serve stale or broken links.
{
  const hash = createHash('sha256').update(JSON.stringify(targetsFrom(entityIndex())) + fs.readFileSync('src/lib/citations.mjs', 'utf8')).digest('hex');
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
    // Astro's default processor (Sätteri) with three additions: numbered citations
    // (src/lib/citations.mjs), link the first mention of a founder, company or
    // tool that has an indexable page, and mark /go/ links as sponsored (src/lib/remark-autolink.mjs).
    processor: satteri({ mdastPlugins: [citationPlugin, autolinkPlugin, affiliateLinkPlugin] }),
  },
  // Vite inlines assets under 4 KB as data: URIs, which our CSP's font-src 'self' blocks (small JetBrains Mono
  // subsets were caught by this). Fonts are always served as files; everything else keeps the default.
  vite: { build: { assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined) } },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) =>
        !page.includes('/subscribed/') &&
        !page.includes('/check-your-inbox/') &&
        !page.includes('/preferences/') &&
        !page.includes('/services/welcome/') &&
        !page.includes('/subscribe/starter-worksheet/') &&
        !page.includes('/admin/') &&
        !isThinHub(page) &&
        !thinPaths.has(new URL(page).pathname) &&
        (hasPublishedFiles || !emptyIndexes.some((p) => page.endsWith(p))) &&
        (hasPublishedPosts || !page.endsWith('/blog/')),
      // One sitemap per content type (sitemap-files-0.xml, sitemap-blog-0.xml, ...); everything else goes to
      // sitemap-pages-0.xml. sitemap-index.xml stays the entry point. Empty types write no file.
      chunks: Object.fromEntries(
        [['files', '/files/'], ['blog', '/blog/'], ['tools', '/tools/'], ['compare', '/compare/'], ['ideas', '/ideas/'], ['founders', '/founders/'], ['companies', '/companies/'], ['products', '/products/'], ['solutions', '/solutions/'], ['guides', '/ai-for-business/'], ['guides', '/ai-automation/'], ['guides', '/make-money-with-ai/']].map(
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
