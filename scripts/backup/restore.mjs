// Restore from an encrypted backup (§24). DRY RUN BY DEFAULT: nothing is written unless --apply is given.
//
// Drill (no private key needed; the monthly workflow runs this):
//   node scripts/backup/restore.mjs --drill --archive aiff-backup.tar.gz.age --manifest manifest.json [--json out.json]
//   Checks the file is an age-encrypted archive, its SHA-256 matches the manifest, the backup is recent, every
//   table is accounted for, and compares the backup's row counts with the live database.
//
// Real restore (owner, on their own machine, with the offline private key):
//   node scripts/backup/restore.mjs --archive aiff-backup.tar.gz.age --identity ~/aiff-backup-key.txt
//       → decrypts to a temporary folder and prints, per table, rows in the backup and rows live now
//   ... --apply --tables flags,revenue_entries
//       → upserts those tables' rows into the live database (matching on the primary key). It never deletes
//         rows, so newer rows survive. Generated columns (issue_number, net) are recomputed by Postgres: a
//         re-created newsletter issue gets a new number. Restore Storage files by uploading them from the printed folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { SKIPPED, TABLES, sha256File } from './export.mjs';
import { count, supabaseConfigured, upsert } from '../lib/supabase-rest.mjs';

const AGE_HEADER = 'age-encryption.org/v1';
/** Generated columns Postgres will not accept on insert: dropped before upserting (it recomputes them). */
export const GENERATED = { newsletter_issues: ['issue_number'], revenue_entries: ['net'] };
export const withoutGenerated = (t, rows) => (GENERATED[t] ? rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !GENERATED[t].includes(k)))) : rows);
export const MAX_AGE_HOURS = 48;

function args(argv) {
  const out = { apply: false, drill: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apply') out.apply = true;
    else if (a === '--drill') out.drill = true;
    else if (a.startsWith('--')) out[a.slice(2)] = argv[++i];
  }
  return out;
}

/** Pure checks on an archive + manifest pair; returns a list of problems (empty = good). */
export function drillProblems({ header, sha256, manifest, now = new Date() }) {
  const problems = [];
  if (!header.startsWith(AGE_HEADER)) problems.push('archive is not age-encrypted');
  if (manifest.format !== 'aiff-backup/1') problems.push('unknown manifest format');
  if (manifest.archive_sha256 && manifest.archive_sha256 !== sha256) problems.push('archive SHA-256 does not match the manifest');
  if (!manifest.archive_sha256) problems.push('manifest has no archive_sha256');
  const ageHours = (now.getTime() - new Date(manifest.created_at).getTime()) / 3_600_000;
  if (!(ageHours <= MAX_AGE_HOURS)) problems.push(`latest backup is ${Math.round(ageHours)} hours old (limit ${MAX_AGE_HOURS})`);
  const missing = Object.keys(TABLES).filter((t) => !(t in (manifest.tables ?? {})));
  if (missing.length) problems.push(`tables not in the backup: ${missing.join(', ')}`);
  return problems;
}

async function liveCounts(names) {
  const out = {};
  if (!supabaseConfigured()) return out;
  for (const t of names) {
    try {
      out[t] = await count(t);
    } catch (err) {
      out[t] = err.missing ? 'missing' : 'error';
    }
  }
  return out;
}

function table(rows) {
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
  return rows.map((r) => r.map((c, i) => String(c).padEnd(w[i])).join('  ')).join('\n');
}

async function drill(o) {
  const manifest = JSON.parse(fs.readFileSync(o.manifest, 'utf8'));
  const fd = fs.openSync(o.archive, 'r');
  const buf = Buffer.alloc(64);
  fs.readSync(fd, buf, 0, 64, 0);
  fs.closeSync(fd);
  const problems = drillProblems({ header: buf.toString('utf8'), sha256: sha256File(o.archive), manifest });
  const live = await liveCounts(Object.keys(TABLES));
  const rows = [['table', 'backup', 'live now']];
  for (const t of Object.keys(TABLES)) rows.push([t, manifest.tables?.[t] ?? '—', live[t] ?? '—']);
  const result = { ok: problems.length === 0, created_at: manifest.created_at, problems, tables: rows.slice(1), buckets: manifest.buckets };
  console.log(table(rows));
  console.log(problems.length ? `\nDRILL FAILED:\n- ${problems.join('\n- ')}` : `\nDrill passed: backup from ${manifest.created_at} verified (encrypted, checksum matches, all tables present).`);
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(result, null, 2));
  return result.ok;
}

async function restore(o) {
  if (!o.identity) throw new Error('--identity <private key file> is required to decrypt (or use --drill).');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiff-restore-'));
  execFileSync('sh', ['-c', 'age -d -i "$1" "$2" | tar xzf - -C "$3"', 'sh', o.identity, o.archive, dir], { stdio: ['ignore', 'inherit', 'inherit'] });
  const root = fs.existsSync(path.join(dir, 'backup')) ? path.join(dir, 'backup') : dir;
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  console.log(`Backup from ${manifest.created_at}, decrypted to ${root}\n`);
  const live = await liveCounts(Object.keys(TABLES));
  const rows = [['table', 'backup', 'live now']];
  for (const t of Object.keys(TABLES)) rows.push([t, manifest.tables[t] ?? '—', live[t] ?? '—']);
  console.log(table(rows));

  const chosen = (o.tables ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!o.apply) {
    console.log('\nDry run: nothing was written. To restore, add --apply --tables <name,name>.');
    return true;
  }
  if (!chosen.length) throw new Error('--apply needs --tables <name,name> (restore is never all-or-nothing by accident).');
  for (const t of chosen) {
    if (!(t in TABLES)) throw new Error(`Unknown or skipped table: ${t}${SKIPPED.includes(t) ? ' (not backed up on purpose)' : ''}`);
    const data = JSON.parse(fs.readFileSync(path.join(root, 'tables', `${t}.json`), 'utf8'));
    if (data.length) await upsert(t, withoutGenerated(t, data), TABLES[t]);
    console.log(`Restored ${t}: ${data.length} row(s) upserted.`);
  }
  console.log(`\nStorage files (if needed) are in ${path.join(root, 'storage')}. Delete ${dir} when finished.`);
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const o = args(process.argv.slice(2));
  if (!o.archive || (o.drill && !o.manifest)) {
    console.error('Usage: restore.mjs --drill --archive <file.age> --manifest <manifest.json>  |  restore.mjs --archive <file.age> --identity <key> [--apply --tables a,b]');
    process.exit(2);
  }
  (o.drill ? drill(o) : restore(o)).then(
    (ok) => process.exit(ok ? 0 : 1),
    (err) => {
      console.error(`Restore failed: ${err.message}`);
      process.exit(1);
    },
  );
}
