// Signature verifiers and event parsers for the two supported checkout providers (§14). Pure, tested.
import { createHmac, timingSafeEqual } from 'node:crypto';

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Stripe: header "t=<unix>,v1=<hex>[,v1=…]"; signed payload is `${t}.${rawBody}`; 5-minute tolerance. */
export function verifyStripe(rawBody: string, header: string | null, secret: string, now = Date.now(), toleranceSec = 300): boolean {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !/^\d+$/.test(t) || !sigs.length) return false;
  if (Math.abs(now / 1000 - Number(t)) > toleranceSec) return false;
  const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  return sigs.some((s) => safeEqual(s, expected));
}

/** Lemon Squeezy: header X-Signature = hex HMAC-SHA256 of the raw body. */
export function verifyLemonSqueezy(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  return safeEqual(header, createHmac('sha256', secret).update(rawBody).digest('hex'));
}

export interface PaidOrder {
  provider: 'stripe' | 'lemonsqueezy';
  providerRef: string;
  productSlug: string;
  email: string;
  amount: number;
  currency: string;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** checkout.session.completed with payment_status "paid". Product slug from metadata.product or client_reference_id. */
export function parseStripe(event: Record<string, any>): PaidOrder | null {
  if (event?.type !== 'checkout.session.completed') return null;
  const s = event.data?.object ?? {};
  if (s.payment_status !== 'paid') return null;
  const slug = s.metadata?.product ?? s.client_reference_id;
  const email = (s.customer_details?.email ?? s.customer_email ?? '').toLowerCase();
  if (!SLUG_RE.test(slug ?? '') || !email || typeof s.amount_total !== 'number' || !s.id) return null;
  return { provider: 'stripe', providerRef: String(s.id), productSlug: slug, email, amount: s.amount_total / 100, currency: String(s.currency ?? '').toUpperCase() };
}

/** order_created with status "paid". Product slug from meta.custom_data.product. */
export function parseLemonSqueezy(event: Record<string, any>): PaidOrder | null {
  if (event?.meta?.event_name !== 'order_created') return null;
  const a = event.data?.attributes ?? {};
  if (a.status !== 'paid') return null;
  const slug = event.meta?.custom_data?.product;
  const email = String(a.user_email ?? '').toLowerCase();
  if (!SLUG_RE.test(slug ?? '') || !email || typeof a.total !== 'number' || !event.data?.id) return null;
  return { provider: 'lemonsqueezy', providerRef: String(event.data.id), productSlug: slug, email, amount: a.total / 100, currency: String(a.currency ?? '').toUpperCase() };
}
