// POST /api/product-webhook/ from the product checkout provider (PRODUCT_PROVIDER = stripe | lemonsqueezy).
// Off unless the product_webhook flag is on AND the provider's signing secret is set (docs/OWNER-ACTIONS.md).
// If Stripe is used, prefer the single endpoint /api/stripe-webhook/, which also delivers products; this one stays
// for Lemon Squeezy. Verifies the signature on the raw body. Never logs the buyer's email.
import { adminClient } from '../lib/newsletter/supabase.js';
import { env } from '../lib/newsletter/env.js';
import { flagEnabled } from '../lib/ops/privacy.js';
import { fulfilOrder } from '../lib/products/fulfil.js';
import { parseLemonSqueezy, parseStripe, verifyLemonSqueezy, verifyStripe, type PaidOrder } from '../lib/products/webhooks.js';

const reply = (status: number, body = '') => new Response(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request): Promise<Response> {
  const provider = env('PRODUCT_PROVIDER');
  const raw = await request.text();
  if (raw.length > 256_000) return reply(413);
  let order: PaidOrder | null = null;
  if (provider === 'stripe') {
    if (!verifyStripe(raw, request.headers.get('stripe-signature'), env('STRIPE_WEBHOOK_SECRET'))) return reply(400, 'bad signature');
    const event = JSON.parse(raw);
    if (!event.livemode) return reply(200, 'ignored: test mode');
    order = parseStripe(event);
  } else if (provider === 'lemonsqueezy') {
    if (!verifyLemonSqueezy(raw, request.headers.get('x-signature'), env('LEMONSQUEEZY_WEBHOOK_SECRET'))) return reply(400, 'bad signature');
    order = parseLemonSqueezy(JSON.parse(raw));
  } else {
    return reply(404);
  }
  const supabase = adminClient();
  if (!(await flagEnabled(supabase, 'product_webhook', false))) return reply(503, 'product webhook is off');
  if (!order) return reply(200, 'ignored'); // other event types: acknowledge so the provider doesn't retry
  try {
    return reply(200, await fulfilOrder(supabase, order));
  } catch (err) {
    console.error('product-webhook failed:', err instanceof Error ? err.message : err);
    return reply(500); // retried by the provider; the order row is not duplicated
  }
}
