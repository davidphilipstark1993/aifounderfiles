// Daily: copy SendGrid's suppression lists onto newsletter_subscribers, WITHOUT touching the account's shared
// event webhook (it points at another site). Reads bounces, invalid emails, spam reports and the AIFF
// unsubscribe group; blocks are counted only (usually temporary). Only active/pending rows change status
// (apply_suppressions, migration 006); nothing is deleted. Logs counts, never addresses.
import { rpc, getState, setState, supabaseConfigured } from '../lib/supabase-rest.mjs';

const API = 'https://api.sendgrid.com/v3';
const SOURCES = [
  { path: 'suppression/bounces', status: 'bounced', label: 'bounces' },
  { path: 'suppression/invalid_emails', status: 'bounced', label: 'invalid emails' },
  { path: 'suppression/spam_reports', status: 'complained', label: 'spam reports' },
  { path: 'suppression/blocks', status: null, label: 'blocks (counted only)' },
];

/** @param {string} path @param {{key: string, startTime?: number, fetchImpl?: typeof fetch}} opts */
export async function fetchList(path, { key, startTime = undefined, fetchImpl = fetch }) {
  const out = [];
  for (let offset = 0; ; offset += 500) {
    const qs = new URLSearchParams({ limit: '500', offset: String(offset), ...(startTime ? { start_time: String(startTime) } : {}) });
    const res = await fetchImpl(`${API}/${path}?${qs}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30_000) });
    if (res.status === 401 || res.status === 403) return { emails: null, error: `no read access (${res.status})` };
    if (!res.ok) return { emails: null, error: `HTTP ${res.status}` };
    const page = await res.json();
    out.push(...page.map((x) => (typeof x === 'string' ? x : x.email)).filter(Boolean));
    if (page.length < 500) break;
  }
  return { emails: out.map((e) => e.toLowerCase()), error: null };
}

export async function fetchGroup(groupId, { key, fetchImpl = fetch }) {
  const res = await fetchImpl(`${API}/asm/groups/${groupId}/suppressions`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) return { emails: null, error: res.status === 401 || res.status === 403 ? `no read access (${res.status})` : `HTTP ${res.status}` };
  return { emails: (await res.json()).map((e) => String(e).toLowerCase()), error: null };
}

export async function apply(emails, status, applyFn) {
  let changed = 0;
  for (let i = 0; i < emails.length; i += 500) changed += Number(await applyFn(emails.slice(i, i + 500), status)) || 0;
  return changed;
}

async function main() {
  const key = process.env.SENDGRID_API_KEY;
  if (!key || !supabaseConfigured()) return console.log('::notice::SendGrid or Supabase not configured: suppression sync skipped.');
  const applyFn = (p_emails, p_status) => rpc('apply_suppressions', { p_emails, p_status });
  try {
    await applyFn([], 'bounced');
  } catch {
    return console.log('::notice::apply_suppressions is missing (migration 006 not applied yet): suppression sync skipped.');
  }
  const last = await getState('suppressions_synced_at').catch(() => null);
  // Look back a day before the last run, so nothing at the boundary is missed. First run: everything.
  const startTime = last ? Math.floor(new Date(last).getTime() / 1000) - 86_400 : undefined;
  const lines = [];
  for (const s of SOURCES) {
    const r = await fetchList(s.path, { key, startTime });
    if (r.error) lines.push(`${s.label}: skipped, ${r.error}`);
    else lines.push(`${s.label}: ${r.emails.length} listed${s.status ? `, ${await apply(r.emails, s.status, applyFn)} subscriber(s) updated` : ''}`);
  }
  const group = process.env.SENDGRID_UNSUBSCRIBE_GROUP_ID;
  if (group) {
    const r = await fetchGroup(group, { key });
    lines.push(r.error ? `unsubscribe group: skipped, ${r.error}` : `unsubscribe group: ${r.emails.length} listed, ${await apply(r.emails, 'unsubscribed', applyFn)} subscriber(s) updated`);
  }
  await setState('suppressions_synced_at', new Date().toISOString()).catch(() => {});
  console.log(lines.join('\n'));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
