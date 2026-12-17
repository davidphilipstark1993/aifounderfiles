// Typed JSON-LD builders. Phase 1 starts with WebPage and BreadcrumbList for simple pages; the inline
// builders in the page files move here in Phase 4 without changing their output.
import { SITE } from './site';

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
