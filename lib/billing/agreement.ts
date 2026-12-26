// Service agreements: what the customer sees, accepts and is then charged. Pure functions, tested.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SITE_URL } from '../newsletter/env.js';
import { isUuid, sign, verify } from '../newsletter/tokens.js';

export interface ServiceTerms {
  version: string;
  status: 'draft' | 'approved';
  approvedBy: string;
  approvedDate: string;
  intro: string;
  sections: { heading: string; paragraphs: string[] }[];
}

export interface Agreement {
  id: string;
  service_slug: string;
  billing: 'monthly' | 'one_off';
  amount: number;
  onboarding_fee: number;
  currency: string;
  scope: string;
  excluded: string | null;
  support_allowance: string | null;
  status: 'draft' | 'sent' | 'accepted' | 'active' | 'ended' | 'withdrawn';
  expires_at: string | null;
  accepted_at: string | null;
  checkout_session_id: string | null;
  lead_name: string;
  lead_email: string | null;
  lead_company: string | null;
  customer_ref: string | null;
  subscription_status: string | null;
}

export function loadTerms(file = path.join(process.cwd(), 'src/data/service-terms.json')): ServiceTerms | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as ServiceTerms;
  } catch {
    return null;
  }
}

/** Approved by a named person, with every owner decision filled in ("[…]" marks one still open). */
export const termsApproved = (t: ServiceTerms | null): t is ServiceTerms =>
  Boolean(t && t.status === 'approved' && t.approvedBy && /^\d{4}-\d{2}-\d{2}$/.test(t.approvedDate) && t.sections.length && !/\[[^\]]+\]/.test([t.intro, ...t.sections.flatMap((s) => [s.heading, ...s.paragraphs])].join(' ')));

export const termsHash = (t: ServiceTerms) => createHash('sha256').update(JSON.stringify([t.version, t.intro, t.sections])).digest('hex');

export const agreementUrl = (id: string, key?: string) => `${SITE_URL}/api/agreement/?a=${id}&t=${sign('agreement', id, key)}`;
export const agreementLinkOk = (id: string, sig: string, key?: string) => isUuid(id) && verify('agreement', id, sig, key);

/** What was accepted, word for word: stored with the acceptance. */
export const snapshot = (a: Agreement, t: ServiceTerms) => ({
  service: a.service_slug,
  billing: a.billing,
  amount: Number(a.amount),
  onboarding_fee: Number(a.onboarding_fee),
  currency: a.currency,
  scope: a.scope,
  excluded: a.excluded,
  support_allowance: a.support_allowance,
  terms: { version: t.version, sha256: termsHash(t), intro: t.intro, sections: t.sections },
});

export const pence = (n: number | string) => Math.round(Number(n) * 100);

/** Parameters for the Stripe Checkout Session of an ACCEPTED agreement. No payment_method_types, trials or discounts. */
export function checkoutParams(a: Agreement, serviceName: string): Record<string, unknown> {
  const metadata = { site: 'aifounderfiles', aiff_agreement: a.id, service: a.service_slug };
  const monthly = a.billing === 'monthly';
  const cur = a.currency.toLowerCase();
  return {
    mode: monthly ? 'subscription' : 'payment',
    integration_identifier: 'aiff-service-agreements-qkzvmtrw',
    client_reference_id: a.id,
    customer_email: a.lead_email ?? undefined,
    line_items: [
      { quantity: 1, price_data: { currency: cur, unit_amount: pence(a.amount), product_data: { name: serviceName }, ...(monthly ? { recurring: { interval: 'month' } } : {}) } },
      ...(Number(a.onboarding_fee) > 0 ? [{ quantity: 1, price_data: { currency: cur, unit_amount: pence(a.onboarding_fee), product_data: { name: `${serviceName}: onboarding (one-off)` } } }] : []),
    ],
    metadata,
    ...(monthly ? { subscription_data: { metadata } } : { payment_intent_data: { metadata }, customer_creation: 'always' }),
    success_url: `${SITE_URL}/services/welcome/`,
    cancel_url: agreementUrl(a.id),
  };
}
