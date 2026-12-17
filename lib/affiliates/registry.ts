// Affiliate registry (src/data/affiliates.json, public, no secrets) and the /go/<slug>/ decision.
// Ships EMPTY: no affiliate link goes live until the owner has joined a programme (docs/OWNER-ACTIONS.md).
import fs from 'node:fs';
import path from 'node:path';

export type Affiliate = {
  slug: string;
  name: string;
  destinationUrl: string;
  programme: string;
  network: string;
  commissionNote?: string;
  status: 'active' | 'paused';
  addedDate: string;
  disclosureRequired: true;
  /** Where to send people when the link is paused: a tool page or other on-site path. */
  fallbackPath?: string;
};

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PLACEMENT_RE = /^[a-z0-9-]{1,40}$/;

// The registry's shape is validated in CI (scripts/checks/affiliates.mjs).
/** Read at runtime from the repo copy (bundled into the functions by vercel.json includeFiles). */
export function loadAffiliates(file = path.join(process.cwd(), 'src/data/affiliates.json')): Affiliate[] {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as Affiliate[];
  } catch {
    return [];
  }
}
export const AFFILIATES: Affiliate[] = loadAffiliates();

/**
 * Where /go/<slug>/ sends a visitor. The destination only ever comes from the registry (never the URL),
 * so this can't be used as an open redirect. Unknown slugs go home; paused ones to their fallback path.
 */
export function resolveGo(slug: string, list: Affiliate[] = AFFILIATES): { location: string; count: boolean; affiliate?: Affiliate } {
  const a = SLUG_RE.test(slug) ? list.find((x) => x.slug === slug) : undefined;
  if (!a) return { location: '/', count: false };
  if (a.status !== 'active') return { location: a.fallbackPath ?? '/', count: false, affiliate: a };
  return { location: a.destinationUrl, count: true, affiliate: a };
}

/** The page a click came from, as a path only (no query, no other hosts), for the daily aggregate. */
export function clickPage(referer: string | null, siteHost: string): string {
  if (!referer) return '';
  try {
    const u = new URL(referer);
    return u.hostname === siteHost || u.hostname === `www.${siteHost}` ? u.pathname.slice(0, 200) : '';
  } catch {
    return '';
  }
}
