// Imports conversions from an affiliate network's own report (CSV) into affiliate_conversions.
// Figures are copied, never estimated. Run locally with the service key; the CSV is never committed.
//   node scripts/affiliates/import-conversions.mjs report.csv --programme "Network X" [--dry-run]
// CSV columns (header row, any order): date, slug, orders, revenue, currency[, note]
import fs from 'node:fs';
import { upsert } from '../lib/supabase-rest.mjs';

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') row.push(cell), (cell = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell), rows.push(row), (row = []), (cell = '');
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

export function toConversions(text, programme) {
  const [head, ...rows] = parseCsv(text);
  const idx = Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), i]));
  for (const k of ['date', 'slug', 'orders', 'revenue', 'currency']) if (!(k in idx)) throw new Error(`CSV is missing the "${k}" column`);
  return rows.map((r, n) => {
    const get = (k) => (r[idx[k]] ?? '').trim();
    const rec = {
      date: get('date'),
      slug: get('slug'),
      programme,
      orders: Number(get('orders')),
      revenue: Number(get('revenue')),
      currency: get('currency').toUpperCase(),
      source: 'network-report',
      note: 'note' in idx ? get('note') || null : null,
    };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.date)) throw new Error(`row ${n + 2}: date must be YYYY-MM-DD`);
    if (!/^[a-z0-9-]+$/.test(rec.slug)) throw new Error(`row ${n + 2}: bad slug`);
    if (!Number.isInteger(rec.orders) || rec.orders < 0) throw new Error(`row ${n + 2}: orders must be a whole number`);
    if (!Number.isFinite(rec.revenue)) throw new Error(`row ${n + 2}: revenue must be a number`);
    if (!/^[A-Z]{3}$/.test(rec.currency)) throw new Error(`row ${n + 2}: currency must be a 3-letter code`);
    return rec;
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  const programme = args[args.indexOf('--programme') + 1];
  if (!file || !args.includes('--programme') || !programme) {
    console.error('Usage: node scripts/affiliates/import-conversions.mjs report.csv --programme "Network" [--dry-run]');
    process.exit(1);
  }
  const rows = toConversions(fs.readFileSync(file, 'utf8'), programme);
  console.log(`${rows.length} row(s) parsed.`);
  if (!args.includes('--dry-run')) {
    // Re-importing the same report updates rows rather than duplicating them (unique index, migration 006).
    await upsert('affiliate_conversions', rows, 'date,slug,programme,source');
    console.log('Imported.');
  }
}
