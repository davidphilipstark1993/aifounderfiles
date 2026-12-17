// Typed JSON-LD builders. Phase 1 starts with WebPage and BreadcrumbList for simple pages; the inline
// builders in the page files move here in Phase 4 without changing their output.
import { SITE } from './site';
import { notAfterNow, type FileEntry } from './files';
import type { BlogEntry } from './blog';

type Ld = Record<string, unknown>;
const abs = (path: string) => new URL(path, SITE.url).href;

export const publisherLd = (): Ld => ({
  '@type': 'Organization',
  '@id': `${SITE.url}/#organization`,
  name: SITE.name,
  url: SITE.url,
  logo: `${SITE.url}/icon-512.png`,
});

/** A breadcrumb trail from Home to the page. `trail` excludes Home. */
export function breadcrumbLd(trail: { name: string; path: string }[]): Ld {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: 'Home', path: '/' }, ...trail].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: abs(c.path) })),
  };
}

/** WebPage (or a subtype such as ContactPage) plus its breadcrumb. */
export function simplePageLd(opts: { name: string; path: string; description: string; type?: 'WebPage' | 'ContactPage' | 'AboutPage'; dateModified?: string }): Ld[] {
  return [
    {
      '@context': 'https://schema.org',
      '@type': opts.type ?? 'WebPage',
      name: opts.name,
      url: abs(opts.path),
      description: opts.description,
      inLanguage: 'en-GB',
      isPartOf: { '@id': `${SITE.url}/#website` },
      publisher: publisherLd(),
      ...(opts.dateModified ? { dateModified: opts.dateModified } : {}),
    },
    breadcrumbLd([{ name: opts.name, path: opts.path }]),
  ];
}

/**
 * Founder File page: an Article about the founder (Person) and, where there is one, their company (Organization).
 * Each entity has an @id so the Article can point at it; the publication's Organization is defined on the home page.
 */
export function founderFileLd(o: { entry: FileEntry; canonical: string; path: string; headline: string; pillarName: string; ogPath: string }): Ld[] {
  const { entry, canonical, path, headline, ogPath } = o;
  const d = entry.data;
  const pillar = { name: o.pillarName };
  const isRealYear = (v?: string) => (v && /^\d{4}$/.test(v.trim()) ? v.trim() : undefined);
  const isNamed = (v?: string) => (v && !/^undisclosed$/i.test(v.trim()) ? v : undefined);

  // Structured data: an Article about the founder (Person) and, where there is one, their company (Organization).
  // Each entity has an @id so the Article can point at it; the publication's Organization is defined on the home page.
  const orgId = `${SITE.url}/#organization`;
  const publisherLd = {
    '@type': 'Organization',
    '@id': orgId,
    name: SITE.name,
    url: SITE.url,
    logo: { '@type': 'ImageObject', url: `${SITE.url}/icon-512.png`, width: 512, height: 512 },
  };
  // "Marc Lou (Marc Louvion)" → name "Marc Lou", alternateName "Marc Louvion"; "Maarten (surname withheld)" → "Maarten".
  const splitName = (raw: string) => {
    const m = raw.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    if (!m) return { name: raw };
    return /withheld/i.test(m[2]) ? { name: m[1] } : { name: m[1], alternateName: m[2] };
  };
  // A company is only marked up as one Organization when it is a single named company
  // (not "Withheld at his request", and not a list such as "Photo AI, Interior AI and Remote OK").
  const singleCompany = !/^withheld/i.test(d.company.name) && !/,| and /.test(d.company.name);
  const companyId = `${canonical}#company`;
  const people = (d.founder.people ?? [{ name: d.founder.name, jobTitle: d.founder.role }]).map((p, i) => ({
    '@type': 'Person',
    '@id': `${canonical}#founder${i ? i + 1 : ''}`,
    ...splitName(p.name),
    jobTitle: p.jobTitle,
    ...(d.founder.linkedin && !d.founder.people && { sameAs: [d.founder.linkedin] }),
    ...(singleCompany && { worksFor: { '@id': companyId } }),
  }));
  const companyLd = singleCompany && {
    '@type': 'Organization',
    '@id': companyId,
    name: d.company.name,
    ...(d.company.website && { url: d.company.website }),
    ...(isRealYear(d.company.founded) && { foundingDate: isRealYear(d.company.founded) }),
    ...(isNamed(d.company.hq) && { location: { '@type': 'Place', name: d.company.hq } }),
    founder: people.map((p) => ({ '@id': p['@id'] })),
  };

  // The byline is the publication itself unless a named person wrote it.
  const authorLd = d.author === SITE.name ? { '@type': 'Organization', '@id': orgId, name: SITE.name, url: SITE.url } : { '@type': 'Person', name: d.author };

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { name: 'Home', path: '/' },
      { name: 'Founders', path: '/founders/' },
      { name: headline, path: path },
    ].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: new URL(c.path, SITE.url).href })),
  };

  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${canonical}#article`,
    headline,
    alternativeHeadline: d.title,
    description: d.metaDescription ?? d.standfirst,
    image: [{ '@type': 'ImageObject', url: new URL(ogPath, SITE.url).href, width: 1200, height: 630 }],
    datePublished: notAfterNow(d.publishDate).toISOString(),
    dateModified: notAfterNow(d.updatedDate ?? d.publishDate).toISOString(),
    author: authorLd,
    publisher: publisherLd,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    isPartOf: { '@type': 'WebSite', '@id': `${SITE.url}/#website`, name: SITE.name, url: SITE.url },
    about: [...people.map((p) => ({ '@id': p['@id'] })), ...(companyLd ? [{ '@id': companyId }] : [])],
    keywords: d.tags.join(', '),
    articleSection: pillar.name,
    wordCount: (entry.body ?? '').split(/\s+/).filter(Boolean).length,
    inLanguage: 'en-GB',
    isAccessibleForFree: true,
    citation: d.sources.map((s) => ({ '@type': 'CreativeWork', name: s.title, url: s.url })),
  };
  const jsonLd: Ld[] = [
    articleLd,
    ...people.map((p) => ({ '@context': 'https://schema.org', ...p })),
    ...(companyLd ? [{ '@context': 'https://schema.org', ...companyLd }] : []),
    breadcrumbLd,
  ];
  return jsonLd;
}

/** Blog post page: BlogPosting + BreadcrumbList. */
export function blogPostLd(o: { entry: BlogEntry; canonical: string; path: string; ogImage: string }): Ld[] {
  const { canonical, path, ogImage } = o;
  const d = o.entry.data;
  const authorLd =
    d.author === SITE.name
      ? { '@type': 'Organization', '@id': `${SITE.url}/#organization`, name: SITE.name, url: SITE.url }
      : { '@type': 'Person', name: d.author };

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { name: 'Home', path: '/' },
      { name: 'Blog', path: '/blog/' },
      { name: d.title, path: path },
    ].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: new URL(c.path, SITE.url).href })),
  };

  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: d.title,
    description: d.description,
    image: [new URL(ogImage, SITE.url).href],
    datePublished: notAfterNow(d.publishDate).toISOString(),
    dateModified: notAfterNow(d.updatedDate ?? d.publishDate).toISOString(),
    author: authorLd,
    publisher: {
      '@type': 'Organization',
      '@id': `${SITE.url}/#organization`,
      name: SITE.name,
      url: SITE.url,
      logo: { '@type': 'ImageObject', url: `${SITE.url}/icon-512.png` },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    keywords: d.tags.join(', '),
    articleSection: 'Blog',
    inLanguage: 'en-GB',
    isAccessibleForFree: true,
    ...(d.sources.length
      ? { citation: d.sources.map((s) => ({ '@type': 'CreativeWork', name: s.title, url: s.url })) }
      : {}),
  };
  const jsonLd: Ld[] = [articleLd, breadcrumbLd];
  return jsonLd;
}
