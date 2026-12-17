// Every JSON-LD block on every built page parses, uses schema.org, and has the properties its type needs
// (Google's required + recommended fields for rich results, treated as required here).
import { builtPages, jsonLdBlocks, report } from '../lib/dist.mjs';

export const REQUIRED = {
  Article: ['headline', 'image', 'datePublished', 'dateModified', 'author', 'publisher'],
  BlogPosting: ['headline', 'image', 'datePublished', 'dateModified', 'author', 'publisher'],
  NewsArticle: ['headline', 'image', 'datePublished', 'dateModified', 'author', 'publisher'],
  Person: ['name'],
  Organization: ['name'],
  WebSite: ['name', 'url'],
  WebPage: ['name', 'url'],
  AboutPage: ['name', 'url'],
  ContactPage: ['name', 'url'],
  ProfilePage: ['name', 'url', 'mainEntity'],
  CollectionPage: ['name', 'url'],
  ItemList: ['itemListElement'],
  BreadcrumbList: ['itemListElement'],
  SoftwareApplication: ['name', 'applicationCategory'],
  Product: ['name'],
  FAQPage: ['mainEntity'],
  HowTo: ['name', 'step'],
};

export function checkBlock(raw) {
  const errs = [];
  let ld;
  try {
    ld = JSON.parse(raw);
  } catch (e) {
    return [`does not parse: ${e.message}`];
  }
  const nodes = Array.isArray(ld) ? ld : ld['@graph'] ? ld['@graph'] : [ld];
  if (!Array.isArray(ld) && ld['@context'] !== 'https://schema.org') errs.push(`${ld['@type']} has no https://schema.org @context`);
  for (const n of nodes) {
    const type = n['@type'];
    if (!type) {
      errs.push('a block has no @type');
      continue;
    }
    for (const k of REQUIRED[type] ?? []) if (n[k] == null || (Array.isArray(n[k]) && !n[k].length)) errs.push(`${type} has no ${k}`);
    if (type === 'BreadcrumbList' || type === 'ItemList')
      (n.itemListElement ?? []).forEach((li, i) => {
        if (li.position !== i + 1) errs.push(`${type} item ${i + 1} has position ${li.position}`);
        if (type === 'BreadcrumbList' && (!li.name || !li.item)) errs.push(`BreadcrumbList item ${i + 1} is incomplete`);
      });
    if (['Article', 'BlogPosting', 'NewsArticle'].includes(type)) {
      if (n.headline?.length > 110) errs.push(`${type} headline is over 110 characters`);
      if (n.author && !(Array.isArray(n.author) ? n.author.every((a) => a.name) : n.author.name)) errs.push(`${type} author has no name`);
      if (n.dateModified && n.datePublished && new Date(n.dateModified) < new Date(n.datePublished)) errs.push(`${type} dateModified is before datePublished`);
    }
    if (type === 'SoftwareApplication' && n.aggregateRating) errs.push('SoftwareApplication must not carry aggregateRating (no real ratings)');
  }
  return errs;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errors = [];
  let n = 0;
  for (const p of builtPages()) for (const b of jsonLdBlocks(p.html)) {
    n++;
    for (const e of checkBlock(b)) errors.push(`${p.urlPath}: ${e}`);
  }
  console.log(`${n} JSON-LD blocks checked.`);
  report('jsonld', errors);
}
