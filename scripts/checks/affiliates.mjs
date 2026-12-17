// CI: the affiliate registry is valid, and every affiliate slug used in content or tool frontmatter exists in it
// and is active. (Pages showing the disclosure is checked on the built site by affiliate-disclosure.mjs.)
import fs from 'node:fs';
import { loadContent } from '../lib/content.mjs';
import { report } from '../lib/dist.mjs';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validateRegistry(list) {
  const problems = [];
  if (!Array.isArray(list)) return ['src/data/affiliates.json must be an array'];
  const seen = new Set();
  list.forEach((a, i) => {
    const at = `affiliates[${i}]${a?.slug ? ` (${a.slug})` : ''}`;
    if (!a || typeof a !== 'object') return problems.push(`${at}: not an object`);
    if (typeof a.slug !== 'string' || !SLUG_RE.test(a.slug)) problems.push(`${at}: bad slug`);
    else if (seen.has(a.slug)) problems.push(`${at}: duplicate slug`);
    else seen.add(a.slug);
    for (const k of ['name', 'programme', 'network', 'addedDate']) if (typeof a[k] !== 'string' || !a[k]) problems.push(`${at}: ${k} is required`);
    let url;
    try {
      url = new URL(a.destinationUrl);
    } catch {
      problems.push(`${at}: destinationUrl is not a URL`);
    }
    if (url && url.protocol !== 'https:') problems.push(`${at}: destinationUrl must be https`);
    if (!['active', 'paused'].includes(a.status)) problems.push(`${at}: status must be active or paused`);
    if (a.disclosureRequired !== true) problems.push(`${at}: disclosureRequired must be true`);
    if (a.fallbackPath !== undefined && !/^\/[a-z0-9/-]*$/.test(a.fallbackPath)) problems.push(`${at}: fallbackPath must be an on-site path`);
  });
  return problems;
}

/** Affiliate slugs a content entry uses: <AffiliateLink slug="x">, [..](/go/x/), and tools' affiliate.slug. */
export function slugsUsed(item) {
  const out = new Set();
  for (const m of item.body.matchAll(/<AffiliateLink[^>]*\bslug=["']([^"']+)["']/g)) out.add(m[1]);
  for (const m of item.body.matchAll(/(?:\]\(|href=["'])\/go\/([a-z0-9-]+)/g)) out.add(m[1]);
  if (item.data.affiliate?.slug) out.add(item.data.affiliate.slug);
  return [...out];
}

export function runAffiliates(registry, items) {
  const problems = validateRegistry(registry);
  const status = new Map((Array.isArray(registry) ? registry : []).map((a) => [a.slug, a.status]));
  for (const item of items.filter((i) => i.public)) {
    for (const slug of slugsUsed(item)) {
      if (!status.has(slug)) problems.push(`${item.collection}/${item.slug}: affiliate "${slug}" is not in src/data/affiliates.json`);
      else if (status.get(slug) !== 'active') problems.push(`${item.collection}/${item.slug}: affiliate "${slug}" is ${status.get(slug)}`);
    }
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const registry = JSON.parse(fs.readFileSync('src/data/affiliates.json', 'utf8'));
  report('affiliates', runAffiliates(registry, loadContent()), []);
}
