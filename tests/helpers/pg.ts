// An in-memory Postgres with every migration applied, and a supabase.rpc() stand-in that calls the real functions.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export async function migratedDb() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);`);
  for (const f of fs.readdirSync('supabase/migrations').filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(`supabase/migrations/${f}`, 'utf8'));
  const rpc = async (fn: string, args: Record<string, any> = {}) => {
    const keys = Object.keys(args);
    const cast = (k: string) => (k === 'p_refs' ? '::text[]' : args[k] && typeof args[k] === 'object' && !Array.isArray(args[k]) ? '::jsonb' : '');
    const r = await db.query<{ r: any }>(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}${cast(k)}`).join(', ')}) r`, keys.map((k) => args[k]));
    return r.rows[0]?.r;
  };
  const one = async <T = any>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params as any[])).rows[0];
  return { db, rpc, one };
}
