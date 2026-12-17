// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import fs from 'node:fs';
import matter from 'gray-matter';
// One source of truth for the hub threshold, shared with the /topics/ pages.
import { HUB_MIN_FILES } from './src/lib/site.ts';
import { isLive } from './src/lib/publishing.mjs';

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

export default defineConfig({
  site: 'https://aifounderfiles.com',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) =>
        !page.includes('/subscribed/') &&
        !page.includes('/admin/') &&
        !isThinHub(page) &&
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
