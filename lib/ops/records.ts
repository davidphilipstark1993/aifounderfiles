// The commercial records Grok and the admin page manage: one validated list/create/update API for all of them
// (/api/ops/records/ with a token, /api/admin/records/ when signed in). Database constraints have the last word:
// outreach without a lawful basis, an affiliate link without an approval, or a price without evidence is refused there.
import type { SupabaseClient } from '@supabase/supabase-js';
import { serviceBySlug } from '../services/catalog.js';
import { PLACEMENT_KEYS } from '../ads/shared.js';
import type { Scope } from './auth.js';

type Check = (v: unknown) => { ok: true; value: unknown } | { ok: false; error: string };
const ok = (value: unknown) => ({ ok: true as const, value });
const no = (error: string) => ({ ok: false as const, error });

const text = (max: number, min = 0): Check => (v) => (typeof v !== 'string' ? no('must be text') : v.trim().length > max ? no(`is over ${max} characters`) : v.trim().length < min ? no(`needs at least ${min} characters`) : ok(v.trim()));
const nullable = (c: Check): Check => (v) => (v === null || v === '' ? ok(null) : c(v));
const oneOf = (...xs: string[]): Check => (v) => (xs.includes(v as string) ? ok(v) : no(`must be one of ${xs.join(', ')}`));
const amount: Check = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e9 ? ok(Math.round(v * 100) / 100) : no('must be a number, 0 or more'));
const int: Check = (v) => (Number.isInteger(v) && Math.abs(v as number) <= 100 ? ok(v) : no('must be a whole number up to 100'));
const bool: Check = (v) => (typeof v === 'boolean' ? ok(v) : no('must be true or false'));
const day: Check = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? ok(v) : no('must be YYYY-MM-DD'));
const when: Check = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? ok(new Date(v).toISOString()) : no('must be a date and time'));
const uuid: Check = (v) => (typeof v === 'string' && UUID.test(v) ? ok(v) : no('must be a record id'));
const email: Check = (v) => (typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) && v.length <= 254 ? ok(v.trim().toLowerCase()) : no('must be an email address'));
const https: Check = (v) => {
  try {
    const u = new URL(String(v));
    return u.protocol === 'https:' && !u.username && !u.password ? ok(u.href) : no('must be an https address');
  } catch {
    return no('must be an https address');
  }
};
const slug: Check = (v) => (typeof v === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 80 ? ok(v) : no('must be lowercase words joined by hyphens'));
const service: Check = (v) => (serviceBySlug(v) ? ok(v) : no('must be a service slug from src/data/services.json'));
const plainObject: Check = (v) => (v && typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length <= 10_000 ? ok(v) : no('must be an object'));
const placements: Check = (v) => (Array.isArray(v) && v.every((p) => PLACEMENT_KEYS.includes(p)) ? ok([...new Set(v)]) : no(`must be a list from ${PLACEMENT_KEYS.join(', ')}`));
const address: Check = (v) => (typeof v === 'string' && /^[^\s@]*@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? ok(v.trim().toLowerCase()) : no('must be an email address, or a domain written as @example.com'));

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Resource {
  table: string;
  /** What GET reads, if not the table itself. */
  view?: string;
  read: Scope;
  /** null = read-only here. */
  write: Scope | null;
  fields: Record<string, Check>;
  required: string[];
  /** Fields that can be set when creating but never changed. */
  createOnly?: string[];
  create?: false;
  remove?: true;
  filters: string[];
  order: [string, boolean];
}

export const RESOURCES: Record<string, Resource> = {
  leads: {
    table: 'leads', view: 'v_leads', read: 'read:crm', write: 'write:crm', required: ['name'], filters: ['id', 'stage', 'source', 'email', 'service_slug'], order: ['updated_at', false],
    fields: {
      name: text(120, 1), email: nullable(email), phone: nullable(text(40)), company: nullable(text(150)), website: nullable(https),
      business_type: oneOf('limited_company', 'llp', 'public_body', 'sole_trader', 'partnership', 'unknown'), source: text(200, 1), service_slug: nullable(service), estimated_value: nullable(amount), value_basis: oneOf('one_off', 'monthly'),
      stage: oneOf('prospect', 'enquiry', 'qualified', 'proposal', 'won', 'lost'), lost_reason: nullable(text(300)), consent_basis: oneOf('none', 'inbound_enquiry', 'consent', 'existing_customer', 'corporate_b2b'), consent_evidence: nullable(text(500)),
      follow_up_on: nullable(day), onboarding_status: oneOf('not_started', 'intake_sent', 'intake_complete', 'access_granted', 'live'), qualification: plainObject, notes: nullable(text(5000)),
    },
  },
  'lead-events': {
    table: 'lead_events', read: 'read:crm', write: 'write:crm', required: ['lead_id', 'kind', 'direction', 'summary'], filters: ['lead_id'], order: ['at', false], createOnly: ['lead_id', 'at', 'kind', 'direction', 'summary'],
    fields: { lead_id: uuid, at: when, kind: oneOf('email', 'call', 'meeting', 'message', 'proposal', 'note'), direction: oneOf('inbound', 'outbound', 'internal'), summary: text(2000, 1) },
  },
  suppressions: {
    table: 'contact_suppressions', read: 'read:crm', write: 'write:crm', required: ['address', 'reason'], filters: ['address'], order: ['created_at', false], createOnly: ['address'],
    fields: { address, reason: oneOf('opt_out', 'complaint', 'bounced', 'erasure', 'do_not_contact'), note: nullable(text(300)) },
  },
  agreements: {
    table: 'service_agreements', read: 'read:billing', write: 'write:billing', required: ['lead_id', 'service_slug', 'billing', 'amount', 'scope'], filters: ['id', 'lead_id', 'status'], order: ['created_at', false], createOnly: ['lead_id'],
    // Status moves by sending, accepting and paying. The only one set by hand is withdrawing an offer.
    fields: { lead_id: uuid, service_slug: service, billing: oneOf('monthly', 'one_off'), amount, onboarding_fee: amount, scope: text(8000, 40), excluded: nullable(text(4000)), support_allowance: nullable(text(2000)), status: oneOf('withdrawn') },
  },
  subscriptions: { table: 'subscriptions', read: 'read:billing', write: null, required: [], filters: ['agreement_id', 'status'], order: ['created_at', false], fields: {} },
  affiliates: {
    table: 'affiliate_programmes', read: 'read:metrics', write: 'write:affiliates', required: ['slug', 'merchant'], filters: ['slug', 'approval_status'], order: ['merchant', true], createOnly: ['slug'],
    fields: {
      slug, merchant: text(120, 1), programme: nullable(text(200)), network: nullable(text(120)), approval_status: oneOf('not_applied', 'applied', 'approved', 'rejected', 'closed'), approved_url: nullable(https), link_enabled: bool,
      commission_terms: nullable(text(1000)), terms_url: nullable(https), placements: nullable(text(1000)), last_verified_on: nullable(day), notes: nullable(text(2000)),
    },
  },
  packages: {
    table: 'sponsorship_packages', read: 'read:crm', write: 'write:sponsorship', required: ['slug', 'name', 'description'], filters: ['slug', 'availability'], order: ['sort', true], createOnly: ['slug'],
    fields: { slug, name: text(120, 1), description: text(1000, 1), deliverables: nullable(text(2000)), price: nullable(amount), availability: oneOf('hidden', 'enquire', 'available', 'sold_out'), audience_evidence: nullable(text(1000)), sort: int },
  },
  deals: {
    table: 'sponsorship_deals', read: 'read:crm', write: 'write:sponsorship', required: ['company'], filters: ['id', 'stage'], order: ['updated_at', false],
    fields: {
      company: text(150, 1), package_slug: nullable(slug), enquiry_id: nullable(uuid), stage: oneOf('lead', 'proposal', 'won', 'lost', 'delivered', 'invoiced', 'paid'), value: nullable(amount), currency: nullable(oneOf('GBP', 'USD', 'EUR')),
      start_date: nullable(day), end_date: nullable(day), deliverables: nullable(text(2000)), invoice_ref: nullable(text(120)), report: plainObject,
    },
  },
  // Adverts are created on /admin/ (they need an image). Here they can be switched, scheduled and re-placed.
  ads: {
    table: 'advertisements', read: 'read:metrics', write: 'write:ads', create: false, required: [], filters: ['id', 'ad_type'], order: ['updated_at', false],
    fields: { is_active: bool, priority: (v) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100 ? ok(v) : no('must be 0 to 100')), placements, site_wide: bool, starts_at: nullable(when), ends_at: nullable(when) },
  },
  summaries: { table: 'commercial_summaries', read: 'read:crm', write: null, required: [], filters: ['week'], order: ['week', false], fields: {} },
};

export function validate(r: Resource, body: Record<string, unknown>, creating: boolean): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  const value: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body)) {
    if (k === 'id' || k === 'type') continue;
    const check = r.fields[k];
    if (!check) return { ok: false, error: `unknown field "${k}". Fields: ${Object.keys(r.fields).join(', ')}` };
    if (!creating && r.createOnly?.includes(k)) return { ok: false, error: `${k} can't be changed after creation` };
    const c = check(v);
    if (!c.ok) return { ok: false, error: `${k} ${c.error}` };
    value[k] = c.value;
  }
  if (creating) for (const k of r.required) if (value[k] == null) return { ok: false, error: `${k} is required` };
  if (!Object.keys(value).length) return { ok: false, error: 'nothing to save' };
  return { ok: true, value };
}

const HINTS: Record<string, string> = {
  leads_lost_needs_reason: 'a lost lead needs lost_reason',
  leads_b2b_is_corporate: 'corporate_b2b is only for limited companies, LLPs and public bodies, and needs consent_evidence (where the address came from)',
  leads_consent_evidenced: 'consent needs consent_evidence (when and how they agreed)',
  programmes_enabled_needs_approval: 'link_enabled needs approval_status "approved", approved_url and last_verified_on',
  packages_available_needs_evidence: 'an available package needs a price, deliverables and audience_evidence',
  agreements_monthly_allowance: 'a monthly agreement needs support_allowance',
};

export type Result = [number, Record<string, unknown>, string?];
export function dbError(error: { code?: string; message: string }): Result {
  const hint = Object.entries(HINTS).find(([k]) => error.message.includes(k))?.[1];
  if (hint) return [422, { ok: false, error: hint }];
  if (error.code === '23514' || error.code === 'P0001') return [422, { ok: false, error: error.message }];
  if (error.code === '23505') return [409, { ok: false, error: 'already exists' }];
  if (error.code === '23503') return [422, { ok: false, error: 'refers to a record that does not exist, or is still referred to' }];
  if (/42P01|42703|42883|PGRST20[245]/.test(error.code ?? '')) return [503, { ok: false, error: 'not available until migration 008 is applied (docs/OWNER-ACTIONS.md)' }];
  return [500, { ok: false, error: 'database error' }];
}

export async function listRecords(supabase: SupabaseClient, type: string, q: URLSearchParams): Promise<Result> {
  const r = RESOURCES[type];
  const limit = Math.min(200, Math.max(1, Number(q.get('limit')) || 50));
  let query = supabase.from(r.view ?? r.table).select('*').order(r.order[0], { ascending: r.order[1] }).limit(limit);
  for (const f of r.filters) if (q.get(f)) query = query.eq(f, q.get(f)!);
  if (type === 'leads' && q.get('due') === '1') query = query.lte('follow_up_on', new Date().toISOString().slice(0, 10)).not('stage', 'in', '(won,lost)');
  const { data, error } = await query;
  if (error) return dbError(error);
  return [200, { ok: true, records: data }, `listed ${data.length} ${type}`];
}

export async function saveRecord(supabase: SupabaseClient, type: string, body: Record<string, unknown>, creating: boolean): Promise<Result> {
  const r = RESOURCES[type];
  if (creating && r.create === false) return [400, { ok: false, error: `${type} are created on /admin/` }];
  if (!creating && !UUID.test(String(body.id ?? ''))) return [400, { ok: false, error: 'id is required' }];
  const v = validate(r, body, creating);
  if (!v.ok) return [400, v];
  if (type === 'agreements') {
    const s = serviceBySlug(v.value.service_slug) as { price?: number; billing?: string; name: string } | null;
    if (s?.billing && v.value.billing && s.billing !== v.value.billing) return [422, { ok: false, error: `${s.name} is billed ${s.billing}` }];
    if (s?.price && typeof v.value.amount === 'number' && v.value.amount < s.price) return [422, { ok: false, error: `${s.name} starts at £${s.price}: a lower price needs the owner to change src/data/services.json` }];
  }
  const query = creating ? supabase.from(r.table).insert(v.value) : supabase.from(r.table).update(v.value).eq('id', String(body.id));
  const { data, error } = await query.select('*');
  if (error) return dbError(error);
  if (!data.length) return [404, { ok: false, error: 'not found' }];
  return [creating ? 201 : 200, { ok: true, record: data[0] }, `${creating ? 'created' : 'updated'} ${type} ${data[0].id}: ${Object.keys(v.value).join(', ')}`];
}

/** Named actions that are more than a field change. */
export async function runAction(supabase: SupabaseClient, action: string, id: string, days: unknown, agreementUrl: (id: string) => string): Promise<Result> {
  if (!UUID.test(id)) return [400, { ok: false, error: 'id is required' }];
  if (action === 'erase-lead') {
    const { data, error } = await supabase.rpc('erase_lead', { p_lead: id });
    if (error) return dbError(error);
    return data === 'not found' ? [404, { ok: false, error: 'not found' }] : [200, { ok: true, result: data }, `lead ${id} ${data}`];
  }
  if (action === 'send-agreement') {
    const { data, error } = await supabase.rpc('send_agreement', { p_id: id, p_days: Number.isInteger(days) ? days : 14 });
    if (error) return dbError(error);
    if (!data) return [409, { ok: false, error: 'only a draft or an open offer can be sent' }];
    return [200, { ok: true, url: agreementUrl(id), expires_at: data.expires_at, note: 'Nothing was emailed. Send this private link to the customer yourself.' }, `agreement ${id} opened for acceptance`];
  }
  return [400, { ok: false, error: 'unknown action' }];
}
export const ACTION_SCOPE: Record<string, Scope> = { 'erase-lead': 'write:crm', 'send-agreement': 'write:billing' };
