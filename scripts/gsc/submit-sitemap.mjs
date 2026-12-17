// Resubmits https://aifounderfiles.com/sitemap-index.xml to Search Console (sitemaps.submit).
// Called after a deploy that adds URLs. Skips cleanly without GOOGLE_SERVICE_ACCOUNT_JSON.
// The service account needs Owner (or Full) permission on the property to submit sitemaps.
import { SITE_PROPERTY, accessToken, serviceAccount } from './google-auth.mjs';

export const SITEMAP = 'https://aifounderfiles.com/sitemap-index.xml';

export async function submitSitemap({ log = console.log } = {}) {
  const sa = serviceAccount();
  if (!sa) return log('::notice::Sitemap submit skipped: GOOGLE_SERVICE_ACCOUNT_JSON is not set.'), false;
  const token = await accessToken(sa, 'https://www.googleapis.com/auth/webmasters');
  const res = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE_PROPERTY)}/sitemaps/${encodeURIComponent(SITEMAP)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GSC sitemaps.submit: ${res.status}`);
  log(`Sitemap submitted: ${SITEMAP}`);
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) await submitSitemap();
