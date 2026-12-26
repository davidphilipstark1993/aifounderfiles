// Daily backup export (§24): every AIFF table through the Supabase REST API (service role), plus the Storage
// buckets (size-capped), into a directory that the workflow then tars and encrypts with `age`. The plaintext
// stays on the runner's disk only and is deleted after encryption: it is never uploaded or logged.
// Prints only table names, row counts and byte totals (manifest.json, safe to publish: no row data).
//
//   node scripts/backup/export.mjs <outDir>
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

/** Every table the migrations create, with a stable sort order for paging. */
export const TABLES = {
  newsletter_subscribers: 'id',
  newsletter_sends: 'id',
  newsletter_issues: 'id',
  advertisements: 'id',
  advertisement_stats: 'ad_id,day,placement',
  ops_state: 'key',
  flags: 'key',
  csp_reports_daily: 'day,directive,blocked_host',
  gsc_daily: 'date,page,query',
  gsc_import_rows: 'import_id,kind,key',
  analytics_daily: 'date,path,event,ref_host',
  affiliate_clicks_daily: 'date,slug,placement,page',
  affiliate_conversions: 'id',
  revenue_entries: 'id',
  cost_entries: 'id',
  fx_rates: 'date,currency',
  lead_magnets: 'slug',
  orders: 'id',
  enquiries: 'id',
  sponsors: 'id',
  sponsorship_deals: 'id',
  ops_tokens: 'id',
  ops_audit_log: 'id',
  leads: 'id',
  lead_events: 'id',
  contact_suppressions: 'id',
  service_agreements: 'id',
  subscriptions: 'id',
  mrr_movements: 'id',
  stripe_events: 'id',
  affiliate_programmes: 'id',
  sponsorship_packages: 'id',
  commercial_summaries: 'week',
};
/** Not worth restoring: short-lived counters keyed by salted hashes. */
export const SKIPPED = ['rate_limits', 'admin_login_failures'];
export const BUCKETS = ['issues', 'ads', 'products', 'lead-magnets'];
export const STORAGE_CAP_BYTES = Number(process.env.BACKUP_STORAGE_CAP_MB || 400) * 1024 * 1024;
const PAGE = 1000;

const base = () => (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
const headers = () => ({ apikey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '', Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''}` });

async function getJson(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { ...headers(), 'Content-Type': 'application/json', ...(init.headers ?? {}) }, signal: AbortSignal.timeout(60_000) });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`${res.status} ${url.replace(base(), '').split('?')[0]}`);
    err.missing = /42P01|PGRST20[25]|does not exist|Could not find the table|Bucket not found/.test(text) || res.status === 404;
    throw err;
  }
  return text ? JSON.parse(text) : null;
}

export async function exportTable(name, order, outDir) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await getJson(`${base()}/rest/v1/${name}?select=*&order=${order}&limit=${PAGE}&offset=${offset}`);
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  fs.writeFileSync(path.join(outDir, 'tables', `${name}.json`), JSON.stringify(rows));
  return rows.length;
}

async function listBucket(bucket, prefix = '') {
  const out = [];
  for (let offset = 0; ; offset += PAGE) {
    const items = await getJson(`${base()}/storage/v1/object/list/${bucket}`, { method: 'POST', body: JSON.stringify({ prefix, limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } }) });
    for (const it of items) {
      const full = prefix ? `${prefix}/${it.name}` : it.name;
      if (it.id == null) out.push(...(await listBucket(bucket, full))); // a folder
      else out.push({ path: full, size: Number(it.metadata?.size ?? 0) });
    }
    if (items.length < PAGE) break;
  }
  return out;
}

export async function exportBucket(bucket, outDir, budget) {
  const result = { files: 0, bytes: 0, skipped: 0 };
  let objects;
  try {
    objects = await listBucket(bucket);
  } catch (err) {
    if (err.missing) return { ...result, missing: true };
    throw err;
  }
  for (const o of objects) {
    if (o.path.includes('..') || o.size > budget.left) {
      result.skipped++;
      continue;
    }
    const res = await fetch(`${base()}/storage/v1/object/${bucket}/${o.path.split('/').map(encodeURIComponent).join('/')}`, { headers: headers(), signal: AbortSignal.timeout(120_000) });
    if (!res.ok) {
      result.skipped++;
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const dest = path.join(outDir, 'storage', bucket, o.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    budget.left -= buf.length;
    result.files++;
    result.bytes += buf.length;
  }
  return result;
}

export async function runExport(outDir) {
  if (!base() || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.');
  fs.mkdirSync(path.join(outDir, 'tables'), { recursive: true });
  const manifest = { format: 'aiff-backup/1', created_at: new Date().toISOString(), tables: {}, buckets: {}, storage_cap_bytes: STORAGE_CAP_BYTES };
  for (const [name, order] of Object.entries(TABLES)) {
    try {
      manifest.tables[name] = await exportTable(name, order, outDir);
    } catch (err) {
      if (!err.missing) throw err;
      manifest.tables[name] = 'missing'; // migration not applied yet
    }
  }
  const budget = { left: STORAGE_CAP_BYTES };
  for (const b of BUCKETS) manifest.buckets[b] = await exportBucket(b, outDir, budget);
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

export const sha256File = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2];
  if (!out) {
    console.error('Usage: node scripts/backup/export.mjs <outDir>');
    process.exit(2);
  }
  runExport(out).then(
    (m) => {
      for (const [t, n] of Object.entries(m.tables)) console.log(`${t}: ${n}`);
      for (const [b, r] of Object.entries(m.buckets)) console.log(`storage/${b}: ${r.missing ? 'missing' : `${r.files} files, ${r.bytes} bytes${r.skipped ? `, ${r.skipped} skipped` : ''}`}`);
    },
    (err) => {
      console.error(`Backup export failed: ${err.message}`);
      process.exit(1);
    },
  );
}
