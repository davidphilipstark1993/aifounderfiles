// Minimal Supabase REST client for scripts (service-role key). Node built-ins only.
const base = () => (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
export const supabaseConfigured = () => Boolean(base() && key());

async function call(path, init = {}) {
  const res = await fetch(`${base()}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`Supabase ${init.method ?? 'GET'} ${path.split('?')[0]}: ${res.status} ${text.slice(0, 200)}`);
    err.status = res.status;
    // PostgREST: 42P01 / PGRST205 = table or view missing (migration not applied yet).
    err.missing = /42P01|PGRST20[25]|does not exist|Could not find the table/.test(text);
    throw err;
  }
  return text ? JSON.parse(text) : null;
}

export const select = (table, query = '') => call(`${table}?${query}`);

/** Upsert rows in chunks of 500. `onConflict` is the comma-separated primary key. */
export async function upsert(table, rows, onConflict) {
  for (let i = 0; i < rows.length; i += 500) {
    await call(`${table}?on_conflict=${onConflict}`, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows.slice(i, i + 500)),
    });
  }
  return rows.length;
}

export const rpc = (fn, args) => call(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });

/** Exact row count with a filter, e.g. count('newsletter_subscribers', 'status=eq.active'). */
export async function count(table, filter = '') {
  const res = await fetch(`${base()}/rest/v1/${table}?select=*&limit=1${filter ? `&${filter}` : ''}`, {
    headers: { apikey: key(), Authorization: `Bearer ${key()}`, Prefer: 'count=exact', Range: '0-0' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw Object.assign(new Error(`count ${table}: ${res.status}`), { missing: res.status === 404 });
  return Number(res.headers.get('content-range')?.split('/')[1] ?? 0);
}

export async function getState(k) {
  try {
    return (await select('ops_state', `key=eq.${encodeURIComponent(k)}&select=value`))?.[0]?.value ?? null;
  } catch {
    return null;
  }
}
export async function setState(k, value) {
  try {
    await upsert('ops_state', [{ key: k, value, updated_at: new Date().toISOString() }], 'key');
  } catch {
    // ops_state is optional (migration 004)
  }
}
