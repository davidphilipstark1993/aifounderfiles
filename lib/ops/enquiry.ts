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

export type EnquiryCheck = { ok: true; value: EnquiryInput; service?: string } | { ok: false; spam: true } | { ok: false; spam: false; error: string };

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
  const message = str('message');
  if (!name || name.length > 100) return { ok: false, spam: false, error: 'Please give your name (up to 100 characters).' };
  if (!EMAIL_RE.test(email) || email.length > 254) return { ok: false, spam: false, error: 'Please give a valid email address so we can reply.' };
  if (company.length > 150) return { ok: false, spam: false, error: 'Company name is too long.' };
  if (message.length < 20 || message.length > 5000) return { ok: false, spam: false, error: 'Please write a message of 20 to 5,000 characters.' };
  // A chosen service goes at the top of the stored message, so it shows in /admin/, the Ops API and the email
  // without a new database column. Unknown slugs are ignored.
  const service = serviceBySlug(str('service'));
  return { ok: true, value: { type, name, email, company: company || null, message: service ? `Service: ${service.name}\n\n${message}` : message }, ...(service ? { service: service.name } : {}) };
}
