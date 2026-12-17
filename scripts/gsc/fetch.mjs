// Search Console → Supabase gsc_daily (date × page × query). First run: last 16 months; then the last
// 10 days on every run (GSC data settles over ~3 days, so recent days are re-fetched and upserted).
// Skips cleanly (exit 0, notice) when GOOGLE_SERVICE_ACCOUNT_JSON or Supabase secrets are missing.
import { SITE_PROPERTY, accessToken, serviceAccount } from './google-auth.mjs';
import { getState, setState, supabaseConfigured, upsert } from '../lib/supabase-rest.mjs';

const iso = (d) => d.toISOString().slice(0, 10);
export function dateRange(firstRun, now = new Date()) {
  const end = new Date(now.getTime() - 86_400_000); // yesterday
  const start = new Date(end);
  if (firstRun) start.setUTCMonth(start.getUTCMonth() - 16);
  else start.setUTCDate(start.getUTCDate() - 9);
  return { startDate: iso(start), endDate: iso(end) };
}

export const toRow = (r) => ({ date: r.keys[0], page: r.keys[1], query: r.keys[2], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position });

export async function run({ log = console.log } = {}) {
  let sa;
  try {
    sa = serviceAccount();
  } catch (err) {
    throw new Error(`GSC: ${err.message}`);
  }
  if (!sa) return log('::notice::GSC fetch skipped: GOOGLE_SERVICE_ACCOUNT_JSON is not set (see docs/OWNER-ACTIONS.md).');
  if (!supabaseConfigured()) return log('::notice::GSC fetch skipped: Supabase secrets are not set.');
  const token = await accessToken(sa, 'https://www.googleapis.com/auth/webmasters.readonly');
  const firstRun = !(await getState('gsc_last_fetch'));
  const range = dateRange(firstRun);
  let total = 0;
  for (let startRow = 0; ; startRow += 25_000) {
    const res = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE_PROPERTY)}/searchAnalytics/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...range, dimensions: ['date', 'page', 'query'], rowLimit: 25_000, startRow, dataState: 'all' }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`GSC searchAnalytics.query: ${res.status} ${(await res.text()).slice(0, 200)}`);
    const rows = (await res.json()).rows ?? [];
    total += await upsert('gsc_daily', rows.map(toRow), 'date,page,query');
    if (rows.length < 25_000) break;
  }
  await setState('gsc_last_fetch', { at: new Date().toISOString(), ...range, rows: total });
  log(`GSC: ${total} rows upserted for ${range.startDate} to ${range.endDate}${firstRun ? ' (first run: 16 months)' : ''}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) await run();
