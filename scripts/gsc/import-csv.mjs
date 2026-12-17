// Fallback without the API: imports the free GSC "Performance" CSV export into gsc_import_rows.
//   node scripts/gsc/import-csv.mjs --from 2026-09-01 --to 2026-12-01 Queries.csv Pages.csv Dates.csv
// Never commit these CSVs: the repo is public. The kind is read from each file's header row.
import fs from 'node:fs';
import { supabaseConfigured, upsert } from '../lib/supabase-rest.mjs';

/** RFC 4180-ish CSV parser (quoted fields, doubled quotes, CRLF). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') row.push(field), (field = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field), rows.push(row), (row = []), (field = '');
    } else field += c;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

const KINDS = { 'top queries': 'query', query: 'query', 'top pages': 'page', page: 'page', date: 'date', country: 'country', device: 'device' };
const num = (s) => Number(String(s).replace(/[,%\s]/g, '')) || 0;

export function rowsFromCsv(text, { importId, from, to }) {
  const [header, ...body] = parseCsv(text.replace(/^\uFEFF/, ''));
  const kind = KINDS[header[0].trim().toLowerCase()];
  if (!kind) throw new Error(`Unrecognised GSC export (first column "${header[0]}")`);
  const col = (name) => header.findIndex((h) => h.trim().toLowerCase() === name);
  const [ci, ii, ti, pi] = ['clicks', 'impressions', 'ctr', 'position'].map(col);
  return body.map((r) => ({
    import_id: importId,
    kind,
    key: r[0].trim(),
    date_from: kind === 'date' ? r[0].trim() : from,
    date_to: kind === 'date' ? r[0].trim() : to,
    clicks: num(r[ci]),
    impressions: num(r[ii]),
    ctr: ti >= 0 ? num(r[ti]) / (String(r[ti]).includes('%') ? 100 : 1) : null,
    position: pi >= 0 ? num(r[pi]) : null,
  }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (n) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : undefined);
  const files = args.filter((a, i) => a.endsWith('.csv') && !['--from', '--to'].includes(args[i - 1]));
  const from = opt('from');
  const to = opt('to');
  if (!files.length || !from || !to) {
    console.error('Usage: import-csv.mjs --from YYYY-MM-DD --to YYYY-MM-DD Queries.csv [Pages.csv Dates.csv ...]');
    process.exit(2);
  }
  if (!supabaseConfigured()) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  const importId = `${from}_${to}`;
  for (const f of files) {
    const rows = rowsFromCsv(fs.readFileSync(f, 'utf8'), { importId, from, to });
    await upsert('gsc_import_rows', rows, 'import_id,kind,key');
    console.log(`${f}: ${rows.length} ${rows[0]?.kind ?? ''} rows imported (${importId}).`);
  }
}
