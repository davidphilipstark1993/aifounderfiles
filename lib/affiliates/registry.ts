// Affiliate registry (src/data/affiliates.json, public, no secrets) and the /go/<slug>/ decision.
// Only programmes that have approved us. Day-to-day status, URLs and pauses: applyProgramme below.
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

/** The operator's record for a programme (affiliate_programmes, migration 008). */
export interface ProgrammeRow {
  approval_status: string;
  link_enabled: boolean;
  approved_url: string | null;
}

/**
 * Applies the operator's record on top of the registry, so an approval, a new tracking URL or a pause takes effect
 * without a deploy. A record nobody has filled in yet ('not_applied', 'applied') changes nothing; 'rejected' or
 * 'closed' switches a registry link off. A slug that is only in the database works once approved and enabled.
 */
export function applyProgramme(slug: string, go: ReturnType<typeof resolveGo>, row: ProgrammeRow | null): ReturnType<typeof resolveGo> {
  if (!row || !SLUG_RE.test(slug)) return go;
  if (row.approval_status === 'approved' && row.link_enabled && /^https:\/\//.test(row.approved_url ?? '')) return { location: row.approved_url!, count: true, affiliate: go.affiliate };
  if (['rejected', 'closed'].includes(row.approval_status) || (row.approval_status === 'approved' && row.approved_url)) return { location: go.affiliate?.fallbackPath ?? '/tools/', count: false, affiliate: go.affiliate };
  return go;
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
