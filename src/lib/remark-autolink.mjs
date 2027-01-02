// Markdown plugin: links the first mention of a founder, company or tool that has an INDEXABLE page
// (src/lib/entity-index.mjs) in Founder Files, blog posts and guide bodies. Conservative by design:
// - exact, case-sensitive, whole-word names (and aliases) of 4+ characters, longest first;
// - only the first mention of each entity, at most MAX_LINKS (8) per document, never to the page itself;
// - never inside headings, quotes, links, code, HTML/JSX components, or at/after the "Sources" heading.
// With no indexable entity pages (today) it changes nothing.
import { entityIndex } from './entity-index.mjs';

export const MAX_LINKS = 8;
const SKIP = new Set(['heading', 'blockquote', 'link', 'linkReference', 'definition', 'code', 'inlineCode', 'html', 'mdxJsxFlowElement', 'mdxJsxTextElement', 'mdxFlowExpression', 'mdxTextExpression', 'image', 'imageReference', 'yaml']);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Targets from an index: [{name, url}] for indexable founders, companies and tools. */
export function targetsFrom(index) {
  return index.entities
    .filter((e) => ['founders', 'companies', 'tools'].includes(e.collection) && e.indexable)
    .flatMap((e) => e.names.filter((n) => n && n.length >= 4).map((name) => ({ name, url: e.url })))
    .sort((a, b) => b.name.length - a.name.length);
}

/** The page URL a content file becomes, e.g. src/content/files/x.md → /files/x/. */
export function pageUrlFor(filePath = '') {
  const m = String(filePath).match(/src\/content\/(\w+)\/([^/]+)\.mdx?$/);
  if (!m) return undefined;
  const prefix = { files: '/files/', blog: '/blog/', tools: '/tools/', ideas: '/ideas/', comparisons: '/compare/', founders: '/founders/', companies: '/companies/', solutions: '/solutions/', guides: '/guides/' }[m[1]]; // guides live under their hub, but are never a link target
  return prefix ? `${prefix}${m[2]}/` : undefined;
}

const textOf = (node) => (node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join(''));

/**
 * Find mentions to link in an mdast tree (read-only walk). For each text node that gets links,
 * calls replace(textNode, newNodes, parent). Returns the number of links.
 */
export function autolinkPlan(tree, targets, selfUrl, replace) {
  const usable = targets.filter((t) => t.url !== selfUrl);
  if (!usable.length) return 0;
  const done = new Set();
  let added = 0;
  const re = new RegExp(`(?<![\\w-])(${usable.map((t) => escapeRe(t.name)).join('|')})(?![\\w-])`);
  const urlOf = new Map(usable.map((t) => [t.name, t.url]));

  const linkText = (value) => {
    const out = [];
    let rest = value;
    let changed = false;
    while (rest && added < MAX_LINKS) {
      const m = rest.match(re);
      if (!m) break;
      const url = urlOf.get(m[1]);
      const before = rest.slice(0, m.index);
      if (done.has(url)) {
        out.push({ type: 'text', value: before + m[1] });
      } else {
        if (before) out.push({ type: 'text', value: before });
        out.push({ type: 'link', url, title: null, children: [{ type: 'text', value: m[1] }] });
        done.add(url);
        added++;
        changed = true;
      }
      rest = rest.slice(m.index + m[1].length);
    }
    if (rest) out.push({ type: 'text', value: rest });
    // Merge adjacent text nodes.
    const merged = [];
    for (const n of out) {
      const last = merged.at(-1);
      if (n.type === 'text' && last?.type === 'text') last.value += n.value;
      else merged.push(n);
    }
    return changed ? merged : null;
  };

  const walk = (node) => {
    for (const child of node.children ?? []) {
      if (added >= MAX_LINKS) return;
      if (SKIP.has(child.type)) continue;
      if (child.type === 'text') {
        const pieces = linkText(child.value);
        if (pieces) replace(child, pieces, node);
      } else walk(child);
    }
  };

  for (const child of tree.children ?? []) {
    if (child.type === 'heading' && /^sources\b/i.test(textOf(child).trim())) break;
    if (SKIP.has(child.type)) continue;
    if (child.type === 'text') continue;
    walk(child);
    if (added >= MAX_LINKS) break;
  }
  return added;
}

/** Plain-mdast version (tests, remark): mutates the tree in place. */
export function autolinkTree(tree, targets, selfUrl) {
  const jobs = [];
  const n = autolinkPlan(tree, targets, selfUrl, (node, pieces, parent) => jobs.push({ node, pieces, parent }));
  for (const { node, pieces, parent } of jobs) parent.children.splice(parent.children.indexOf(node), 1, ...pieces);
  return n;
}

/**
 * Sätteri mdast plugin (Astro 7's default Markdown processor), registered in astro.config.mjs via
 * satteri({ mdastPlugins: [autolinkPlugin] }). A factory, so each document knows its own URL.
 */
export function autolinkPlugin(factoryCtx) {
  const targets = targetsFrom(entityIndex());
  if (!targets.length) return null;
  const selfUrl = factoryCtx?.fileURL ? pageUrlFor(decodeURIComponent(factoryCtx.fileURL.pathname)) : undefined;
  if (!selfUrl) return null; // only content collection documents
  return {
    name: 'aiff-autolink',
    before(root, ctx) {
      autolinkPlan(root, targets, selfUrl, (node, pieces) => ctx.replaceNode(node, pieces));
    },
  };
}

/**
 * Sätteri mdast plugin: a Markdown link to /go/<slug>/ is an affiliate link, so it gets
 * rel="sponsored nofollow noopener" and opens in a new tab, like <AffiliateLink>.
 */
export const affiliateLinkPlugin = {
  name: 'aiff-affiliate-links',
  link(node, ctx) {
    if (!/^\/go\/[a-z0-9-]+\/?/.test(node.url ?? '')) return;
    ctx.setProperty(node, 'data', { ...(node.data ?? {}), hProperties: { rel: 'sponsored nofollow noopener', target: '_blank' } });
  },
};
