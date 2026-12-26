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
export function simplePageLd(opts: { name: string; path: string; description: string; type?: 'WebPage' | 'ContactPage' | 'AboutPage'; dateModified?: string; section?: { name: string; path: string } }): Ld[] {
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
    breadcrumbLd([...(opts.section ? [opts.section] : []), { name: opts.name, path: opts.path }]),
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

// ---------- Entity and directory pages (Phase 4b) ----------
const iso = (d?: Date) => (d ? d.toISOString().slice(0, 10) : undefined);

export function collectionLd(o: { name: string; path: string; description: string; items: { name: string; path: string }[]; trail: { name: string; path: string }[] }): Ld[] {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: o.name,
      url: abs(o.path),
      description: o.description,
      inLanguage: 'en-GB',
      isPartOf: { '@id': `${SITE.url}/#website` },
      mainEntity: { '@type': 'ItemList', numberOfItems: o.items.length, itemListElement: o.items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(it.path), name: it.name })) },
    },
    breadcrumbLd(o.trail) /* trail excludes Home */,
  ];
}

export function founderProfileLd(o: {
  path: string;
  name: string;
  description: string;
  roles: string[];
  birthYear?: number;
  links: Record<string, string | undefined>;
  companies: { name: string; path: string }[];
  lastVerified: Date;
  updated?: Date;
}): Ld[] {
  const url = abs(o.path);
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      name: o.name,
      url,
      description: o.description,
      inLanguage: 'en-GB',
      dateModified: iso(o.updated ?? o.lastVerified),
      isPartOf: { '@id': `${SITE.url}/#website` },
      mainEntity: {
        '@type': 'Person',
        '@id': `${url}#person`,
        name: o.name,
        jobTitle: o.roles[0],
        ...(o.birthYear ? { birthDate: String(o.birthYear) } : {}),
        ...(o.companies.length ? { worksFor: o.companies.map((c) => ({ '@type': 'Organization', name: c.name, url: abs(c.path) })) } : {}),
        sameAs: Object.values(o.links).filter(Boolean),
      },
    },
    breadcrumbLd([{ name: 'Founders', path: '/founders/' }, { name: o.name, path: o.path }]),
  ];
}

export function companyLd(o: { path: string; name: string; description: string; website?: string; founded?: string; founders: { name: string; path: string }[]; lastVerified: Date; updated?: Date }): Ld[] {
  const url = abs(o.path);
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: o.name,
      url,
      description: o.description,
      inLanguage: 'en-GB',
      dateModified: iso(o.updated ?? o.lastVerified),
      isPartOf: { '@id': `${SITE.url}/#website` },
      about: {
        '@type': 'Organization',
        '@id': `${url}#organization`,
        name: o.name,
        ...(o.website ? { url: o.website, sameAs: [o.website] } : {}),
        ...(o.founded && /^\d{4}$/.test(o.founded) ? { foundingDate: o.founded } : {}),
        ...(o.founders.length ? { founder: o.founders.map((f) => ({ '@type': 'Person', name: f.name, url: abs(f.path) })) } : {}),
      },
    },
    breadcrumbLd([{ name: 'Companies', path: '/companies/' }, { name: o.name, path: o.path }]),
  ];
}

/** No aggregateRating or review: we don't score tools (editorial policy). Offers only from sourced prices. */
export function toolLd(o: { path: string; name: string; description: string; website: string; category: string; vendor: string; prices: { plan: string; price: number; currency: string; sourceUrl: string }[]; lastVerified: Date; faq?: { q: string; a: string }[] }): Ld[] {
  const out: Ld[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: o.name,
      url: o.website,
      description: o.description,
      applicationCategory: 'BusinessApplication',
      applicationSubCategory: o.category,
      operatingSystem: 'Web',
      publisher: { '@type': 'Organization', name: o.vendor },
      ...(o.prices.length
        ? { offers: o.prices.map((p) => ({ '@type': 'Offer', name: p.plan, price: p.price, priceCurrency: p.currency, url: p.sourceUrl })) }
        : {}),
      mainEntityOfPage: abs(o.path),
    },
    breadcrumbLd([{ name: 'Tools', path: '/tools/' }, { name: o.name, path: o.path }]),
  ];
  if (o.faq?.length) out.push(faqLd(o.faq));
  return out;
}

/** /services/: the page, one Service per tier with its price, and the questions shown on the page. No ratings or reviews. */
export function servicesLd(o: { name: string; path: string; description: string; currency: string; tiers: { slug: string; name: string; summary: string; price: number; billing?: string; from?: boolean; page?: string }[]; faq: { q: string; a: string }[] }): Ld[] {
  return [
    ...simplePageLd({ name: o.name, path: o.path, description: o.description }),
    ...o.tiers.map((t) => ({
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': `${abs(o.path)}#${t.slug}`,
      name: t.name,
      description: t.summary,
      provider: publisherLd(),
      offers: serviceOfferLd(t.price, o.currency, t.page ? abs(t.page) : `${abs(o.path)}#${t.slug}`, t.billing === 'monthly', t.from),
    })),
    faqLd(o.faq),
  ];
}

/** A monthly service has a price per month: a fixed one, or a starting price (`from`). */
const serviceOfferLd = (price: number, currency: string, url: string, monthly: boolean, from = false): Ld =>
  monthly
    ? { '@type': 'Offer', url, priceSpecification: { '@type': 'UnitPriceSpecification', ...(from ? { minPrice: price } : { price }), priceCurrency: currency, unitCode: 'MON', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' } } }
    : { '@type': 'Offer', price, priceCurrency: currency, url };

/** One service's own page under /services/. */
export function servicePageLd(o: { name: string; heading: string; path: string; description: string; currency: string; price: number; monthly: boolean; from?: boolean; faq: { q: string; a: string }[] }): Ld[] {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': `${abs(o.path)}#service`,
      name: o.name,
      description: o.description,
      url: abs(o.path),
      areaServed: 'GB',
      provider: publisherLd(),
      offers: serviceOfferLd(o.price, o.currency, abs(o.path), o.monthly, o.from),
    },
    breadcrumbLd([{ name: 'Services', path: '/services/' }, { name: o.heading, path: o.path }]),
    faqLd(o.faq),
  ];
}

/** FAQPage for a page's "Questions" section: only questions and answers that appear on the page. */
function faqLd(faq: { q: string; a: string }[]): Ld {
  return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };
}

export function guideLd(o: { path: string; headline: string; description: string; published?: Date; modified: Date; section: { name: string; path: string }; faq?: { q: string; a: string }[] }): Ld[] {
  const url = abs(o.path);
  const out: Ld[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: o.headline,
      description: o.description,
      url,
      mainEntityOfPage: url,
      image: abs('/og-default.png'),
      datePublished: iso(o.published ?? o.modified),
      dateModified: iso(o.modified),
      author: publisherLd(),
      publisher: publisherLd(),
      inLanguage: 'en-GB',
    },
    breadcrumbLd([o.section, { name: o.headline, path: o.path }]),
  ];
  if (o.faq?.length) out.push(faqLd(o.faq));
  return out;
}
