// Reads the content collections straight from disk (no Astro), for CI checks and reports.
// Uses the site's own publishing rules (src/lib/publishing.mjs). `_template-*` files are skipped.
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

export const COLLECTIONS = {
  files: { dir: 'src/content/files', urlPrefix: '/files/', minSources: 10 },
  blog: { dir: 'src/content/blog', urlPrefix: '/blog/', minSources: 3 },
  tools: { dir: 'src/content/tools', urlPrefix: '/tools/', minSources: 2 },
  comparisons: { dir: 'src/content/comparisons', urlPrefix: '/compare/', minSources: 4 },
  ideas: { dir: 'src/content/ideas', urlPrefix: '/ideas/', minSources: 3 },
  founders: { dir: 'src/content/founders', urlPrefix: '/founders/', minSources: 2 },
  companies: { dir: 'src/content/companies', urlPrefix: '/companies/', minSources: 2 },
  solutions: { dir: 'src/content/solutions', urlPrefix: '/solutions/', minSources: 2 },
  // A guide's address starts with its hub: see loadContent.
  guides: { dir: 'src/content/guides', urlPrefix: '/', minSources: 3 },
  // Products are our own: no source minimum or fact-check verdict (checked by checkTypeRules instead).
  products: { dir: 'src/content/products', urlPrefix: '/products/', minSources: 0, ownProduct: true },
};

/** Body text without HTML comments, code blocks or the "Sources" section: what a reader sees as prose. */
export function proseOf(body) {
  const noComments = body.replace(/<!--[\s\S]*?-->/g, '').replace(/```[\s\S]*?```/g, '');
  const i = noComments.search(/^##\s+Sources\b/m);
  return i === -1 ? noComments : noComments.slice(0, i);
}

import { isLive } from '../../src/lib/publishing.mjs';

/** Same rules as the site (src/lib/publishing.mjs). */
export const isPublic = (collection, data, now = new Date()) => isLive(collection, data, now);

/** Every entry of the given collections: {collection, slug, file, data, body, public, url}. */
export function loadContent(names = Object.keys(COLLECTIONS), now = new Date()) {
  const out = [];
  for (const name of names) {
    const { dir, urlPrefix } = COLLECTIONS[name];
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((f) => /^[^_].*\.mdx?$/.test(f)).sort()) {
      const file = path.join(dir, f);
      const { data, content } = matter(fs.readFileSync(file, 'utf8'));
      const slug = f.replace(/\.mdx?$/, '');
      out.push({ collection: name, slug, file, data, body: content, public: isPublic(name, data, now), url: name === 'guides' ? `/${data.hub}/${slug}/` : `${urlPrefix}${slug}/` });
    }
  }
  return out;
}
