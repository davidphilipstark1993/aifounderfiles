// Weekly performance report → a GitHub issue labelled `report` ("Weekly report 2026-W52"), for the Lead to
// read with `gh issue view`. Only live numbers from Supabase; anything unavailable says why instead of
// showing a number. Counts only: no email addresses or other personal data.
// Flags: --print (print instead of posting).
import { count, select, supabaseConfigured } from '../lib/supabase-rest.mjs';

const DAY = 86_400_000;
const iso = (d) => d.toISOString().slice(0, 10);

export function isoWeekLabel(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const week = Math.ceil(((d - new Date(Date.UTC(d.getUTCFullYear(), 0, 1))) / DAY + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function sumBy(rows, key, filter = () => true) {
  const m = new Map();
  for (const r of rows.filter(filter)) m.set(r[key], (m.get(r[key]) ?? 0) + (r.count ?? r.clicks ?? 0));
  return [...m].sort((a, b) => b[1] - a[1]);
}

/** Queries whose clicks or average position moved most between the two windows. */
export function gscMovers(thisWeek, lastWeek, n = 10) {
  const agg = (rows) => {
    const m = new Map();
    for (const r of rows) {
      const a = m.get(r.query) ?? { clicks: 0, impressions: 0, posWeighted: 0 };
      a.clicks += r.clicks;
      a.impressions += r.impressions;
      a.posWeighted += (r.position ?? 0) * r.impressions;
      m.set(r.query, a);
    }
    return m;
  };
  const a = agg(thisWeek);
  const b = agg(lastWeek);
  const rows = [];
  for (const [q, x] of a) {
    const y = b.get(q) ?? { clicks: 0, impressions: 0, posWeighted: 0 };
    const pos = x.impressions ? x.posWeighted / x.impressions : null;
    const prevPos = y.impressions ? y.posWeighted / y.impressions : null;
    rows.push({ query: q, clicks: x.clicks, delta: x.clicks - y.clicks, pos, prevPos });
  }
  return rows.sort((p, q) => Math.abs(q.delta) - Math.abs(p.delta) || q.clicks - p.clicks).slice(0, n);
}

export const table = (head, rows) => (rows.length ? `| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}\n` : 'Not enough data yet.\n');

async function safe(fn, label) {
  try {
    return { ok: true, value: await fn() };
  } catch (err) {
    return { ok: false, why: err.missing ? `${label}: table not created yet (apply the pending migration, see docs/OWNER-ACTIONS.md)` : `${label}: ${err.message}` };
  }
}

export async function buildReport(now = new Date()) {
  const end = iso(new Date(now.getTime() - DAY));
  const start = iso(new Date(now.getTime() - 7 * DAY));
  const prevStart = iso(new Date(now.getTime() - 14 * DAY));
  const out = [`## Weekly report ${isoWeekLabel(now)}\nWindow: ${start} to ${end} (UTC), compared with the 7 days before. Generated ${now.toISOString().slice(0, 16).replace('T', ' ')} UTC.\n`];

  // Traffic (first-party counts)
  const an = await safe(() => select('analytics_daily', `date=gte.${prevStart}&date=lte.${end}&select=date,path,event,ref_host,count&limit=50000`), 'Traffic');
  if (!an.ok) out.push(`### Traffic\n${an.why}\n`);
  else {
    const cur = an.value.filter((r) => r.date >= start);
    const prev = an.value.filter((r) => r.date < start);
    const pv = (rows) => rows.filter((r) => r.event === 'pageview').reduce((s, r) => s + r.count, 0);
    const ev = (rows, e) => rows.filter((r) => r.event === e).reduce((s, r) => s + r.count, 0);
    out.push(`### Traffic\nPageviews: **${pv(cur)}** (previous 7 days: ${pv(prev)}).\n`);
    out.push(`#### Top pages\n${table(['Page', 'Views'], sumBy(cur, 'path', (r) => r.event === 'pageview').slice(0, 15))}`);
    out.push(`#### Top referrers\n${table(['Referrer', 'Visits'], sumBy(cur, 'ref_host', (r) => r.event === 'pageview' && r.ref_host).slice(0, 10))}`);
    const views = ev(cur, 'subscribe_view');
    const submits = ev(cur, 'subscribe_submit');
    const confirmed = ev(cur, 'subscribe_confirmed');
    out.push(`#### Subscribe funnel\nForm seen ${views} · submitted ${submits} · confirmed ${confirmed}${views ? ` · conversion ${((confirmed / views) * 100).toFixed(1)}% of views` : ''}.\n`);
    out.push(`#### Outbound and affiliate clicks\nAffiliate clicks (browser count): ${ev(cur, 'affiliate_click')} · outbound clicks: ${ev(cur, 'outbound_click')}.\n${table(['Destination', 'Clicks'], sumBy(cur, 'ref_host', (r) => r.event === 'outbound_click').slice(0, 10))}`);
  }

  // Subscribers (counts only)
  const subs = await safe(async () => ({
    active: await count('newsletter_subscribers', 'status=eq.active'),
    newThisWeek: await count('newsletter_subscribers', `created_at=gte.${start}`),
  }), 'Subscribers');
  out.push(`### Subscribers\n${subs.ok ? `Active: **${subs.value.active}** · new sign-ups in the window: ${subs.value.newThisWeek}.` : subs.why}\n`);

  // Affiliate clicks logged by /go/ (server side)
  const aff = await safe(() => select('affiliate_clicks_daily', `date=gte.${start}&date=lte.${end}&select=slug,count&limit=10000`), 'Affiliate redirects');
  out.push(`### Affiliate redirects (/go/)\n${aff.ok ? table(['Slug', 'Clicks'], sumBy(aff.value, 'slug')) : aff.why}`);

  // Search Console
  const g = await safe(() => select('gsc_daily', `date=gte.${prevStart}&date=lte.${end}&select=date,query,clicks,impressions,position&limit=100000`), 'Search Console');
  if (!g.ok) out.push(`### Search Console\n${g.why}\n`);
  else if (!g.value.length) out.push('### Search Console\nNo GSC data yet (the API fetch needs GOOGLE_SERVICE_ACCOUNT_JSON, or import a CSV export).\n');
  else {
    const cur = g.value.filter((r) => r.date >= start);
    const prev = g.value.filter((r) => r.date < start);
    const tot = (rows, k) => rows.reduce((s, r) => s + r[k], 0);
    out.push(`### Search Console\nClicks **${tot(cur, 'clicks')}** (prev ${tot(prev, 'clicks')}) · impressions **${tot(cur, 'impressions')}** (prev ${tot(prev, 'impressions')}). GSC lags about 3 days.\n`);
    out.push(`#### Movers\n${table(['Query', 'Clicks', 'Change', 'Avg position', 'Before'], gscMovers(cur, prev).map((m) => [m.query, m.clicks, m.delta > 0 ? `+${m.delta}` : m.delta, m.pos?.toFixed(1) ?? '–', m.prevPos?.toFixed(1) ?? '–']))}`);
    const opp = await safe(() => select('gsc_opportunities', 'select=page,query,impressions,ctr,avg_position&limit=10'), 'Opportunities');
    if (opp.ok) out.push(`#### Opportunities (positions 5–20, low CTR, last 28 days)\n${table(['Page', 'Query', 'Impr.', 'CTR', 'Pos.'], opp.value.map((o) => [o.page.replace('https://aifounderfiles.com', ''), o.query, o.impressions, `${(o.ctr * 100).toFixed(1)}%`, o.avg_position]))}`);
  }
  return out.join('\n');
}

export async function postIssue(title, body, label = 'report') {
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) return console.log(body);
  const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'aiff-ops' },
    body: JSON.stringify({ title, body: body.slice(0, 65_000), labels: [label] }),
  });
  if (!res.ok) throw new Error(`Could not create the report issue: ${res.status}`);
  console.log(`Report: ${(await res.json()).html_url}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!supabaseConfigured()) {
    console.log('::notice::Weekly report skipped: Supabase secrets are not set.');
  } else {
    const body = await buildReport();
    if (process.argv.includes('--print')) console.log(body);
    else await postIssue(`Weekly report ${isoWeekLabel()}`, body);
  }
}
