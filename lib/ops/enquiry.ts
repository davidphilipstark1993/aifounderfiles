// Validation for /api/enquiry (pure, tested). Spam protection: honeypot, minimum time on the form,
// size caps (plus a hashed per-IP rate limit in the endpoint).
import { serviceBySlug } from '../services/catalog.js';

export const ENQUIRY_TYPES = ['sponsorship', 'correction', 'submission', 'general'] as const;
export type EnquiryType = (typeof ENQUIRY_TYPES)[number];
export const MIN_SECONDS = 4;
export const MAX_BODY_BYTES = 20_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface EnquiryInput {
  type: EnquiryType;
  name: string;
  email: string;
  company: string | null;
  message: string;
}

/** The consultation and teardown forms' extra answers (all optional; only known values are kept). */
export const QUALIFICATION = {
  budget: { 'under-300': 'Under £300', '300-1250': '£300 to £1,250', '1250-5000': '£1,250 to £5,000', 'over-5000': 'Over £5,000', 'monthly': 'A monthly budget', 'unsure': 'Not sure yet' },
  timing: { now: 'As soon as possible', quarter: 'In the next three months', later: 'Later', exploring: 'Just exploring' },
} as const;
const QUAL_TEXT: [string, string, number][] = [['market', 'Market', 200], ['software', 'Current software', 1000], ['processes', 'Repetitive processes', 2000], ['outcome', 'Desired outcome', 1000]];

export function qualificationOf(raw: Record<string, unknown>): { data: Record<string, string>; lines: string[] } {
  const data: Record<string, string> = {};
  const lines: string[] = [];
  for (const [k, label, max] of QUAL_TEXT) {
    const v = typeof raw[k] === 'string' ? (raw[k] as string).trim().slice(0, max) : '';
    if (v) (data[k] = v), lines.push(`${label}: ${v}`);
  }
  for (const [k, options] of Object.entries(QUALIFICATION)) {
    const v = String(raw[k] ?? '');
    if (Object.hasOwn(options, v)) (data[k] = v), lines.push(`${k === 'budget' ? 'Budget' : 'Timing'}: ${(options as Record<string, string>)[v]}`);
  }
  return { data, lines };
}

/** Where the enquiry came from: a site path, plus an optional campaign tag. Nothing else is kept. */
export function enquirySource(raw: Record<string, unknown>): string {
  const page = typeof raw.page === 'string' && /^\/[a-z0-9\-/]{0,150}$/.test(raw.page) ? raw.page : '/contact/';
  const from = typeof raw.from === 'string' && /^[a-z0-9-]{1,40}$/.test(raw.from) ? raw.from : '';
  return `website:${page}${from ? `?from=${from}` : ''}`;
}

export function websiteOf(v: unknown): string | null {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > 200) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return u.hostname.includes('.') && !u.username ? `https://${u.host}${u.pathname}` : null;
  } catch {
    return null;
  }
}

export type EnquiryCheck = { ok: true; value: EnquiryInput; service?: string; lead?: Record<string, unknown> } | { ok: false; spam: true } | { ok: false; spam: false; error: string };

export function checkEnquiry(raw: Record<string, unknown>, now = Date.now()): EnquiryCheck {
  const str = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string).trim() : '');
  // Bots: a filled honeypot, or a form submitted faster than a person could (or without the JS-set start time).
  if (str('website')) return { ok: false, spam: true };
  const started = Number(raw.started);
  if (!Number.isFinite(started) || now - started < MIN_SECONDS * 1000 || now - started > 86_400_000) return { ok: false, spam: true };
  const type = ENQUIRY_TYPES.includes(str('type') as EnquiryType) ? (str('type') as EnquiryType) : 'general';
  const name = str('name');
  const email = str('email').toLowerCase();
  const company = str('company');
  const qual = qualificationOf(raw);
  const siteUrl = websiteOf(raw.site);
  // The consultation form has separate questions instead of one message box.
  const message = [str('message'), ...(siteUrl ? [`Website: ${siteUrl}`] : []), ...qual.lines].filter(Boolean).join('\n').slice(0, 5000);
  if (!name || name.length > 100) return { ok: false, spam: false, error: 'Please give your name (up to 100 characters).' };
  if (!EMAIL_RE.test(email) || email.length > 254) return { ok: false, spam: false, error: 'Please give a valid email address so we can reply.' };
  if (company.length > 150) return { ok: false, spam: false, error: 'Company name is too long.' };
  if (message.length < 20 || message.length > 5000) return { ok: false, spam: false, error: 'Please write a message of 20 to 5,000 characters.' };
  // A chosen service goes at the top of the stored message, so it shows in /admin/, the Ops API and the email
  // without a new database column. Unknown slugs are ignored.
  const service = serviceBySlug(str('service'));
  const wantsHelp = service || qual.lines.length > 0;
  const lead = wantsHelp ? { name, email, company, website: siteUrl, source: enquirySource(raw), service_slug: service?.slug ?? '', qualification: qual.data } : undefined;
  return { ok: true, value: { type, name, email, company: company || null, message: service ? `Service: ${service.name}\n\n${message}` : message }, ...(service ? { service: service.name } : {}), ...(lead ? { lead } : {}) };
}
