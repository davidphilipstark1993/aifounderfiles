// Weekly freshness report (master prompt §17), run by .github/workflows/weekly-report.yml.
// Writes ONE rolling GitHub issue labelled `freshness`, updated in place, for the Lead to work through:
//  - public files and posts not verified for 180+ days; tools and comparisons for 60+ days; prices over 60 days old
//  - ages written as "Name Surname, 41," (they go stale)
//  - "this year", "upcoming", "heading for", "expected to"... in content verified 90+ days ago
//  - live "Coming up" items whose date has passed, and draft files whose publishDate has passed
//  - content published before the editorial gate that still needs re-verification
//  - external source URLs answering 4xx/5xx (403/429 from anti-bot sites listed separately)
// Flags: --no-links (skip the URL check), --print (print the report, don't touch GitHub).
import { loadContent, proseOf } from '../lib/content.mjs';
import { runEditorial, AGE_PATTERN } from './editorial.mjs';

const SITE = (process.env.SITE_URL || 'https://aifounderfiles.com').replace(/\/$/, '');
const DAY = 86_400_000;
export const LIMITS = { files: 180, blog: 180, tools: 60, comparisons: 60, ideas: 180, guides: 90 };
export const TIME_PHRASES = /\b(this year|next year|later this year|this month|upcoming|heading for|expected to|is set to|plans to|will soon)\b/i;
const ANTI_BOT = /(^|\.)(linkedin\.com|x\.com|twitter\.com|instagram\.com|facebook\.com|reddit\.com|forbes\.com|bloomberg\.com|wsj\.com|ft\.com|crunchbase\.com|medium\.com|cloudflare\.com)$/i;
const UA = 'AIFounderFilesLinkCheck/1.0 (+https://aifounderfiles.com/editorial-policy/)';

const days = (a, b = new Date()) => Math.floor((b.getTime() - new Date(a).getTime()) / DAY);
export const verifiedOn = (d) => d.lastVerified ?? d.updatedDate ?? d.publishDate;

export function contentFlags(items, now = new Date()) {
  const out = { stale: [], prices: [], ages: [], phrases: [], overdueDrafts: [] };
  for (const it of items) {
    const id = `${it.collection}/${it.slug}`;
    if (!it.public) {
      if (it.collection === 'files' && it.data.draft && new Date(it.data.publishDate) < now)
        out.overdueDrafts.push(`${id} (#${String(it.data.fileNumber).padStart(3, '0')}): publishDate ${new Date(it.data.publishDate).toISOString().slice(0, 10)} has passed, still draft`);
      continue;
    }
    const age = days(verifiedOn(it.data), now);
    if (age > (LIMITS[it.collection] ?? 180)) out.stale.push(`${id}: last verified ${age} days ago`);
    for (const p of it.data.pricing ?? []) if (p.verifiedDate && days(p.verifiedDate, now) > 60) out.prices.push(`${id}: "${p.plan}" price checked ${days(p.verifiedDate, now)} days ago`);
    const prose = proseOf(it.body);
    const a = prose.match(AGE_PATTERN);
    if (a) out.ages.push(`${id}: "${a[0]}"`);
    if (age > 90)
      for (const line of prose.split('\n')) {
        const m = line.match(TIME_PHRASES);
        if (m) out.phrases.push(`${id}: "${m[0]}" in: ${line.replace(/\s+/g, ' ').trim().slice(0, 160)}`);
      }
  }
  return out;
}

/** "Coming up" cards on the live home page whose date is already past. */
export function staleComingUp(html, now = new Date()) {
  const section = html.match(/aria-labelledby="coming-title"[\s\S]*?<\/section>/)?.[0] ?? '';
  return [...section.matchAll(/<time datetime="([^"]+)"/g)].map((m) => m[1]).filter((d) => new Date(d) < now);
}

async function probe(url) {
  const opts = { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': UA } };
  try {
    let res = await fetch(url, { ...opts, method: 'HEAD' });
    if (res.status >= 400) res = await fetch(url, { ...opts, method: 'GET' });
    return res.status;
  } catch (err) {
    return err?.cause?.code ?? err?.name ?? 'error';
  }
}

export async function checkSources(items, concurrency = 4) {
  const urls = new Map();
  for (const it of items.filter((i) => i.public)) for (const s of it.data.sources ?? []) if (!urls.has(s.url)) urls.set(s.url, `${it.collection}/${it.slug}`);
  const list = [...urls];
  const broken = [];
  const blocked = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (i < list.length) {
        const [url, where] = list[i++];
        const status = await probe(url);
        if (typeof status === 'number' && status < 400) continue;
        const host = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
        const line = `${where}: ${status} ${url}`;
        if ((status === 403 || status === 429 || status === 999) && ANTI_BOT.test(host)) blocked.push(line);
        else broken.push(line);
      }
    }),
  );
  return { checked: list.length, broken: broken.sort(), blocked: blocked.sort() };
}

const section = (title, lines, empty = 'None.') => `### ${title} (${lines.length})\n${lines.length ? lines.map((l) => `- ${l}`).join('\n') : empty}\n`;

export function renderReport({ flags, coming, gate, links, now = new Date() }) {
  return [
    `<!-- freshness-report -->\n## Freshness report\nUpdated ${now.toISOString().slice(0, 16).replace('T', ' ')} UTC by the Weekly Report workflow. This issue is rewritten each week; close nothing by hand.\n`,
    section('Overdue drafts (publishDate passed, still draft)', flags.overdueDrafts),
    section('"Coming up" items on the live home page with a past date', coming.map((d) => `card dated ${d.slice(0, 10)}: the daily rebuild may have failed`)),
    section('Published before the editorial gate: re-verify', gate),
    section('Not verified recently (files/posts 180 days, tools/comparisons 60)', flags.stale),
    section('Prices checked over 60 days ago', flags.prices),
    section('Ages that will go stale', flags.ages),
    section('Time-relative phrases in content verified 90+ days ago', flags.phrases),
    links
      ? `${section(`Broken source links (of ${links.checked} checked)`, links.broken)}\n${section('Blocked by anti-bot sites (403/429): check by hand', links.blocked)}`
      : '### Source links\nSkipped this run.\n',
  ].join('\n');
}

async function upsertIssue(body) {
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) return console.log('::warning::No GITHUB_TOKEN/GITHUB_REPOSITORY: printing instead.\n' + body);
  const gh = async (path, init = {}) => {
    const res = await fetch(`https://api.github.com${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'aiff-ops' } });
    if (!res.ok) throw new Error(`GitHub ${init.method ?? 'GET'} ${path}: ${res.status}`);
    return res.json();
  };
  const open = (await gh(`/repos/${repo}/issues?state=open&labels=freshness&per_page=20`)).find((i) => (i.body ?? '').includes('<!-- freshness-report -->'));
  const payload = JSON.stringify({ title: 'Freshness report (rolling)', body: body.slice(0, 65_000), labels: ['freshness'] });
  const issue = open ? await gh(`/repos/${repo}/issues/${open.number}`, { method: 'PATCH', body: payload }) : await gh(`/repos/${repo}/issues`, { method: 'POST', body: payload });
  console.log(`Freshness report: ${issue.html_url}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = new Set(process.argv.slice(2));
  const items = loadContent();
  const flags = contentFlags(items);
  const home = await fetch(`${SITE}/`, { signal: AbortSignal.timeout(20_000) }).then((r) => r.text()).catch(() => '');
  const coming = staleComingUp(home);
  const gate = runEditorial().warnings.filter((w) => w.includes('[live before the gate'));
  const links = args.has('--no-links') ? null : await checkSources(items);
  const body = renderReport({ flags, coming, gate, links });
  if (args.has('--print')) console.log(body);
  else await upsertIssue(body);
}
