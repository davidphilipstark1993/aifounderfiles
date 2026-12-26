// The few Stripe API calls this site makes, over fetch (no SDK: signatures are already verified by hand in
// lib/products/webhooks.ts). STRIPE_SECRET_KEY should be a restricted key: docs/OWNER-ACTIONS.md lists its permissions.
import { env } from '../newsletter/env.js';

export const STRIPE_VERSION = '2026-09-30.endive';

export type StripeObject = Record<string, any>;
export type StripeCall = (method: 'GET' | 'POST', path: string, params?: Record<string, unknown>, idempotencyKey?: string) => Promise<StripeObject>;

/** Stripe's form encoding: {a: {b: [1]}} → a[b][0]=1. Null and undefined are left out. */
export function encodeForm(params: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(params).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}[${k}]` : k;
    if (v == null) return [];
    if (typeof v === 'object') return encodeForm(v as Record<string, unknown>, key);
    return [`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`];
  });
}

export const stripeReady = () => /^(sk|rk[a-z]*)_(live|test)_/.test(env('STRIPE_SECRET_KEY')) && /^whsec_/.test(env('STRIPE_WEBHOOK_SECRET'));
/** Production only acts on live events; a test key makes the whole billing flow a test, and nothing reaches the ledger. */
export const stripeLive = () => /^(sk|rk[a-z]*)_live_/.test(env('STRIPE_SECRET_KEY'));

export const stripeCall: StripeCall = async (method, path, params = {}, idempotencyKey) => {
  const form = encodeForm(params).join('&');
  const res = await fetch(`https://api.stripe.com/v1/${path}${method === 'GET' && form ? `?${form}` : ''}`, {
    method,
    headers: {
      Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}`,
      'Stripe-Version': STRIPE_VERSION,
      ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: method === 'POST' ? form : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await res.json().catch(() => ({}))) as StripeObject;
  // Stripe's error code and message carry no secrets or card data; the request is never logged.
  if (!res.ok) throw new Error(`Stripe ${method} ${path.split('/')[0]}: ${res.status} ${body.error?.code ?? body.error?.type ?? ''} ${body.error?.message ?? ''}`.trim());
  return body;
};
