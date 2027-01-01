// Fails when a Founder File (live or scheduled) has a missing or broken citation:
//  - a source without an id, or two sources with the same id;
//  - a marker whose source id or label doesn't exist, or that is mistyped;
//  - a paragraph, bullet or table row with a figure but no citation and no "unconfirmed" mark;
//  - an "unconfirmed" figure in a file that OWNER-TODO.md doesn't mention;
//  - in the built pages (when dist/ exists), a citation link or back link that goes nowhere.
// Warns about sources that are listed but never cited.
// Usage: node scripts/checks/citations.mjs [slug ...]
import fs from 'node:fs';
import { loadContent } from '../lib/content.mjs';
import { report } from '../lib/dist.mjs';
import { LABELS, citationsIn, glanceText, stripCitations } from '../../src/lib/citations.mjs';
import { effectiveStatus } from '../../src/lib/publishing.mjs';

const MONTH = '(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)';
/** True when the text states a figure: money, a percentage, a large or multi-digit number. Dates, years and names like GPT-4 don't count. */
export function hasFigure(text) {
  const t = stripCitations(text)
    .replace(/\]\([^)]*\)/g, ']')
    .replace(new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?(?:\\s?(?:to|and|–|-)\\s?\\d{1,2})?\\s${MONTH}\\b`, 'g'), ' ')
    .replace(new RegExp(`\\b${MONTH}\\s\\d{1,2}\\b`, 'g'), ' ')
    .replace(/#\d+/g, ' ')
    .replace(/\b[A-Za-z]+[-‑][\d.]+\w*/g, ' ')
    .replace(/\b(?:19|20)\d\d(?:s|[–-]\d{2,4})?\b/g, ' ');
  return /[$£€]\s?\d|\b\d[\d,.]*\+?\s?(?:%|percent|per cent|million|billion|trillion|bn|[kKmM]\b)|\b\d{1,3}(?:,\d{3})+\b|\b\d{2,}\b/.test(t);
}

/** The pieces of a body a citation must cover: paragraphs, bullets and table rows. Headings, the closing note and sign-off are left out. */
export function unitsOf(body) {
  const clean = body.replace(/<!--[\s\S]*?-->/g, '');
  const units = [];
  for (const block of clean.split(/\n\s*\n/)) {
    const b = block.trim();
    if (!b || /^#|^---$|^\*(?!\*)/.test(b) || /^(?:Hello again|That[’']s File #)/.test(b)) continue;
    if (/^\|/.test(b)) units.push(...b.split('\n').slice(2));
    else if (/^(?:[-*]|\d+\.)\s/.test(b)) units.push(...b.split(/\n(?=(?:[-*]|\d+\.)\s)/));
    else units.push(b);
  }
  return units;
}

const frontText = (d) => [glanceText(d.atAGlance), ...(d.copySteps ?? [])].join('\n');

export function checkFile(item, todo = '') {
  const errors = [];
  const warnings = [];
  const id = `files/${item.slug}`;
  const sources = item.data.sources ?? [];
  const ids = new Set();
  sources.forEach((s, i) => {
    if (!s.id) errors.push(`${id}: source ${i + 1} has no id`);
    else if (ids.has(s.id)) errors.push(`${id}: source id "${s.id}" is used twice`);
    ids.add(s.id);
  });
  const all = `${frontText(item.data)}\n${item.body}`;
  const used = new Set();
  for (const c of citationsIn(all)) {
    used.add(c.id);
    if (c.id !== 'unconfirmed' && !ids.has(c.id)) errors.push(`${id}: [^${c.id}] has no matching source`);
    if (c.label && !LABELS[c.label]) errors.push(`${id}: [^${c.id}:${c.label}] uses an unknown label`);
  }
  const left = all.replace(/\[\^[a-z0-9][a-z0-9-]*(?::[a-z]+)?\]/g, '').match(/\[\^[^\]]{0,40}\]?/);
  if (left) errors.push(`${id}: mistyped citation "${left[0]}"`);
  const units = [...unitsOf(item.body), ...Object.entries(item.data.atAGlance ?? {}).filter(([k]) => k !== 'copy').map(([, v]) => v)];
  for (const u of units) if (hasFigure(u) && !citationsIn(u).length) errors.push(`${id}: figure without a citation: "${u.replace(/\s+/g, ' ').slice(0, 110)}"`);
  if (used.has('unconfirmed') && !todo.includes(item.slug)) errors.push(`${id}: has unconfirmed figures but isn't listed in OWNER-TODO.md`);
  for (const s of sources) if (s.id && !used.has(s.id)) warnings.push(`${id}: source "${s.id}" is never cited`);
  return { errors, warnings };
}

/** Broken links between citations and the Sources list on a built page. */
export function checkBuilt(html, name) {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  return [...html.matchAll(/href="#((?:source|cite|glance|step)-[\d-]+)"/g)].filter((m) => !ids.has(m[1])).map((m) => `${name}: link to #${m[1]} goes nowhere`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv.slice(2);
  const todo = fs.existsSync('OWNER-TODO.md') ? fs.readFileSync('OWNER-TODO.md', 'utf8') : '';
  const items = loadContent(['files']).filter((i) => ['published', 'scheduled'].includes(effectiveStatus(i.data)) && (!only.length || only.includes(i.slug)));
  const errors = [];
  const warnings = [];
  for (const i of items) {
    const r = checkFile(i, todo);
    errors.push(...r.errors);
    warnings.push(...r.warnings);
    const page = `dist/files/${i.slug}/index.html`;
    if (!only.length && fs.existsSync(page)) errors.push(...checkBuilt(fs.readFileSync(page, 'utf8'), page));
  }
  report(`citations (${items.length} files)`, errors, warnings);
}
