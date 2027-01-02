// Editorial policy, enforced (master prompt §19). Fails the build when PUBLIC content:
//  - has fewer sources than the minimum for its type (files 10, blog 3, tools 2, comparisons 4, ideas 3);
//  - has no fact-check verdict, or one other than PASS (frontmatter factCheck, else src/data/factcheck.json);
//  - is sponsored but is a Founder File (file format, file number) or uses the FactBox;
//  - uses an evidence label outside the five in the policy;
//  - states someone's age as "Name Surname, 41," (goes stale; write "born 1985" or an "as of" date).
// Warns (never fails) on paragraphs with figures but no link or footnote nearby, a heuristic.
// Content live before the gate (src/data/editorial-gate.json) gets warnings instead of failures.
// Affiliate disclosure is checked on the built pages by scripts/checks/affiliate-disclosure.mjs.
import fs from 'node:fs';
import { COLLECTIONS, loadContent, proseOf } from '../lib/content.mjs';
import { report } from '../lib/dist.mjs';

export const EVIDENCE_LABELS = ['Confirmed', 'Company-reported', 'Independently reported', 'Estimate', 'Our view'];
export const AGE_PATTERN = /\b[A-Z][\w'’-]+ [A-Z][\w'’-]+, \d{2},/;

const readJson = (p, fallback) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fallback);

export function verdictFor(item, factcheck) {
  return item.data.factCheck ?? factcheck.verdicts?.[`${item.collection}/${item.slug}`];
}

/** Evidence labels used in structured places: <EvidenceLabel kind="…">, data-evidence="…", and frontmatter `label` fields. */
export function evidenceLabelsIn(item) {
  const found = [...item.body.matchAll(/<EvidenceLabel[^>]*\bkind=["']([^"']+)["']/g), ...item.body.matchAll(/data-evidence=["']([^"']+)["']/g)].map((m) => m[1]);
  (function walk(v, key) {
    if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
    else if (key === 'label' && typeof v === 'string') found.push(v);
  })(item.data, '');
  return found;
}

/** Paragraphs that contain a figure (a number with 2+ digits or a currency amount) but no link or footnote. */
export function unsourcedFigureParagraphs(body) {
  return proseOf(body)
    .split(/\n\s*\n/)
    .filter((p) => !/^\s*(#|<|\||- \*\*(Who|What|Why))/.test(p))
    .filter((p) => /[£$€]\s?\d|\b\d{2,}[\d,.]*\s?(%|percent|million|billion|bn|m\b|k\b|users|customers)/i.test(p))
    .filter((p) => !/\]\(https?:|\[\^|\]\[|according to|reported|says|said|estimates?|filing|announced/i.test(p));
}

export function checkItem(item, { factcheck, grandfathered }) {
  const problems = [];
  const warnings = [];
  const id = `${item.collection}/${item.slug}`;
  const min = COLLECTIONS[item.collection].minSources;
  const sources = item.data.sources ?? [];
  if (sources.length < min) problems.push(`${id}: ${sources.length} sources (minimum ${min})`);
  const v = verdictFor(item, factcheck);
  if (!v) problems.push(`${id}: no fact-check verdict (add factCheck to the frontmatter or src/data/factcheck.json)`);
  else if (v.verdict !== 'PASS') problems.push(`${id}: fact-check verdict is ${v.verdict}, not PASS`);
  if (item.data.sponsored) {
    if (item.collection === 'files' || item.data.fileNumber != null) problems.push(`${id}: sponsored content can't be a Founder File or carry a file number`);
    if (/<FactBox\b/.test(item.body)) problems.push(`${id}: sponsored content can't use the FactBox`);
  }
  for (const label of evidenceLabelsIn(item)) if (!EVIDENCE_LABELS.includes(label)) problems.push(`${id}: evidence label "${label}" is not one of ${EVIDENCE_LABELS.join(', ')}`);
  const age = proseOf(item.body).match(AGE_PATTERN);
  if (age) problems.push(`${id}: age written as "${age[0]}" goes stale; use a birth year or an "as of" date`);
  if (item.data.spokeToFounder && /haven[’']t (?:spoken to|asked)/i.test(item.body)) problems.push(`${id}: labelled as spoken to the founder, but the text says we haven't`);
  const unsourced = unsourcedFigureParagraphs(item.body).length;
  if (unsourced) warnings.push(`${id}: ${unsourced} paragraph(s) with figures but no inline link or attribution (heuristic, check by hand)`);

  if (grandfathered.has(id) && problems.length) {
    return { errors: [], warnings: [...problems.map((p) => `${p} [live before the gate: re-verify]`), ...warnings] };
  }
  return { errors: problems, warnings };
}

export const MAX_PRICE_AGE_DAYS = 90;
const daysOld = (d, now) => (now.getTime() - new Date(d).getTime()) / 86_400_000;

/**
 * Rules for the directory types (master prompt §8–§10). Returns problems for one public item.
 * - tools: every price has a source and was verified in the last 90 days; pros/cons say how we know
 *   (schema enforces basis + source); an affiliate tool is marked disclosed.
 * - comparisons: every criterion has a source for both tools, verified in the last 90 days; at least
 *   3 criteria and one verdict; the two tools differ.
 * - ideas: time to first revenue is either "unknown" or backed by the sources; at least one piece of
 *   evidence; at least 3 steps.
 * - all three: searchIntent (ideas, comparisons) is unique across the site.
 */
export function checkTypeRules(item, now = new Date()) {
  const id = `${item.collection}/${item.slug}`;
  const d = item.data;
  const out = [];
  if (item.collection === 'tools') {
    for (const p of d.pricing ?? []) {
      if (!p.sourceUrl) out.push(`${id}: price "${p.plan}" has no sourceUrl`);
      if (!p.verifiedDate || daysOld(p.verifiedDate, now) > MAX_PRICE_AGE_DAYS) out.push(`${id}: price "${p.plan}" not verified in the last ${MAX_PRICE_AGE_DAYS} days`);
    }
    if (d.affiliate && d.affiliate.disclosed !== true) out.push(`${id}: affiliate tool must set affiliate.disclosed: true`);
  }
  if (item.collection === 'comparisons') {
    if (d.toolA === d.toolB) out.push(`${id}: toolA and toolB are the same`);
    if ((d.criteria ?? []).length < 3) out.push(`${id}: needs at least 3 sourced criteria`);
    if ((d.verdicts ?? []).length < 1) out.push(`${id}: needs at least one verdict by use case`);
    for (const c of d.criteria ?? []) {
      if (!c.sourceA || !c.sourceB) out.push(`${id}: criterion "${c.name}" needs a source for both tools`);
      if (!c.verifiedDate || daysOld(c.verifiedDate, now) > MAX_PRICE_AGE_DAYS) out.push(`${id}: criterion "${c.name}" not verified in the last ${MAX_PRICE_AGE_DAYS} days`);
    }
  }
  if (item.collection === 'products') {
    // On sale needs a real checkout link and a delivery file; nothing can be "on sale" without both.
    if (d.status === 'on-sale' && (!d.checkoutUrl || d.checkoutProvider === 'none')) out.push(`${id}: on sale but no checkoutProvider/checkoutUrl`);
    if (d.status === 'on-sale' && !d.deliveryFile) out.push(`${id}: on sale but no deliveryFile`);
    if (d.status === 'on-sale' && (d.price == null || !d.currency)) out.push(`${id}: on sale needs a numeric price and currency (shown in structured data)`);
  }
  if (item.collection === 'solutions') {
    if (!d.useCase?.text) out.push(`${id}: needs a real use case (useCase), or it stays a draft`);
    if ((d.steps ?? []).length < 3) out.push(`${id}: needs at least 3 workflow steps`);
    if ((d.limits ?? []).length < 2) out.push(`${id}: needs at least 2 limits (what it can't do, what a person must check)`);
    if (!d.searchIntent) out.push(`${id}: needs a searchIntent`);
    const n = [item.body, ...(d.steps ?? []).flatMap((s) => [s.text, s.check]), ...(d.limits ?? []), ...(d.faq ?? []).map((f) => f.a), d.useCase?.text].filter(Boolean).join(' ').split(/\s+/).length;
    if (n < 500) out.push(`${id}: only ${n} words of substance (minimum 500): too thin to publish`);
  }
  if (item.collection === 'guides') {
    const n = item.body.split(/\s+/).filter(Boolean).length;
    if (n < 600) out.push(`${id}: only ${n} words (minimum 600): too thin to publish`);
    if (!/\]\(\//.test(item.body)) out.push(`${id}: needs at least one link to another page on the site`);
  }
  if (item.collection === 'ideas') {
    if ((d.evidence ?? []).length < 1) out.push(`${id}: needs at least one piece of evidence (a Founder File or a source)`);
    if ((d.steps ?? []).length < 3) out.push(`${id}: needs at least 3 steps`);
    if (!d.timeToFirstRevenue) out.push(`${id}: timeToFirstRevenue must be sourced or "unknown"`);
  }
  return out;
}

/** searchIntent must be unique across ideas and comparisons, so two pages never compete for one search (solutions too). */
export function duplicateIntents(items) {
  const seen = new Map();
  const out = [];
  for (const i of items) {
    const intent = String(i.data.searchIntent ?? '').trim().toLowerCase();
    if (!intent) continue;
    if (seen.has(intent)) out.push(`${i.collection}/${i.slug}: searchIntent "${i.data.searchIntent}" is already used by ${seen.get(intent)}`);
    else seen.set(intent, `${i.collection}/${i.slug}`);
  }
  return out;
}

/** Retired content must keep its URL working: a permanent redirect from it in vercel.json. */
export function retiredWithoutRedirect(items, redirects) {
  const sources = new Set(redirects.filter((r) => r.permanent || [301, 308].includes(r.statusCode)).map((r) => r.source.replace(/\/?$/, '/')));
  return items.filter((i) => i.data.status === 'retired' && !sources.has(i.url)).map((i) => `${i.collection}/${i.slug}: retired, but vercel.json has no permanent redirect from ${i.url}`);
}

export function runEditorial(now = new Date()) {
  const factcheck = readJson('src/data/factcheck.json', { verdicts: {} });
  const grandfathered = new Set(readJson('src/data/editorial-gate.json', { liveBeforeGate: [] }).liveBeforeGate);
  const errors = [];
  const warnings = [];
  const all = loadContent(undefined, now);
  errors.push(...retiredWithoutRedirect(all, readJson('vercel.json', { redirects: [] }).redirects ?? []));
  errors.push(...duplicateIntents(all.filter((i) => i.data.status !== 'retired')));
  for (const item of all.filter((i) => i.public)) {
    errors.push(...checkTypeRules(item, now));
    if (COLLECTIONS[item.collection].ownProduct) continue;
    const r = checkItem(item, { factcheck, grandfathered });
    errors.push(...r.errors);
    warnings.push(...r.warnings);
  }
  return { errors, warnings };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { errors, warnings } = runEditorial();
  report('editorial', errors, warnings);
}
