// One publishing model for files, posts and the new collections, shared by the Astro pages
// (src/lib/files.ts, blog.ts), astro.config.mjs (sitemap) and the CI/ops scripts (scripts/lib/content.mjs).
//
// status: 'draft' | 'scheduled' | 'published' | 'retired'. Old content has no status:
//   draft: true → 'draft'; draft: false (or absent) → 'published'.
// A date's day starts at 00:00 Europe/London (the publication's time zone), not UTC.
//
// - draft      never public.
// - scheduled  public from 00:00 London on publishDate. Before that, a Founder File appears only as a
//              teaser card under "Coming up" (no page, no sitemap entry), unless earlyRead: true, which
//              publishes the page early as an "early read" (the behaviour src/lib/files.ts already had).
// - published  public now. A Founder File dated in the future is an early read (kept from before).
//              A blog post dated in the future waits for its date (kept from src/lib/blog.ts).
// - retired    never public; docs/CONTENT.md says to add a 301 in vercel.json (CI checks it exists).

/** @param {{status?: string, draft?: boolean}} data */
export function effectiveStatus(data) {
  if (data.status) return data.status;
  return data.draft ? 'draft' : 'published';
}

/** The instant 00:00 Europe/London begins on the calendar day of `date` (read as a UTC date). */
export function londonDayStart(date) {
  const d = new Date(date);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  // London is UTC+0 or UTC+1. Try both and keep the one that reads as 00:00 in London.
  for (const offsetHours of [0, 1]) {
    const candidate = new Date(Date.UTC(y, m, day, 0 - offsetHours));
    const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(candidate);
    if (hour === '00') return candidate;
  }
  return new Date(Date.UTC(y, m, day));
}

const dateReached = (publishDate, now) => londonDayStart(publishDate).getTime() <= now.getTime();

/**
 * Whether an entry has a public page.
 * @param {string} collection 'files' | 'blog' | 'tools' | 'ideas' | 'comparisons' | 'products' | ...
 * @param {{status?: string, draft?: boolean, publishDate?: Date|string, earlyRead?: boolean}} data
 */
export function isLive(collection, data, now = new Date()) {
  const status = effectiveStatus(data);
  if (status === 'draft' || status === 'retired') return false;
  const hasDate = data.publishDate != null;
  if (status === 'scheduled') return !hasDate || dateReached(data.publishDate, now) || (collection === 'files' && data.earlyRead === true);
  // published
  if (collection === 'blog' && hasDate) return dateReached(data.publishDate, now);
  return true;
}

/** A scheduled Founder File that is not live yet: shown only as a "Coming up" teaser. */
export function isTeaser(collection, data, now = new Date()) {
  return collection === 'files' && effectiveStatus(data) === 'scheduled' && !isLive(collection, data, now);
}
