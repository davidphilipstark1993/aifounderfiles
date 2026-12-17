// POST /api/product-webhook/ from the checkout provider (PRODUCT_PROVIDER = stripe | lemonsqueezy).
// Off unless the product_webhook flag is on AND the provider's signing secret is set (docs/OWNER-ACTIONS.md).
// Verifies the signature on the raw body, records the order once (unique provider + ref; the database turns a
// paid order into a revenue entry), then emails a 7-day signed download link. Never logs the buyer's email.
import { adminClient } from '../lib/newsletter/supabase.js';
import { env, SITE_URL } from '../lib/newsletter/env.js';
import { sendBatch } from '../lib/newsletter/sendgrid.js';
import { renderOrder } from '../lib/newsletter/templates.js';
import { sign } from '../lib/newsletter/tokens.js';
import { flagEnabled } from '../lib/ops/privacy.js';
import { parseLemonSqueezy, parseStripe, verifyLemonSqueezy, verifyStripe, type PaidOrder } from '../lib/products/webhooks.js';
import { productBySlug } from '../lib/products/catalog.js';

const reply = (status: number, body = '') => new Response(body, { status, headers: { 'Cache-Control': 'no-store' } });

export function orderDownloadUrl(orderId: string, now = new Date(), days = 7, key?: string): string {
  const exp = Math.floor(now.getTime() / 1000) + days * 86_400;
  return `${SITE_URL}/api/product-download/?o=${orderId}&e=${exp}&t=${sign('order', `${orderId}|${exp}`, key)}`;
}

export async function POST(request: Request): Promise<Response> {
  const provider = env('PRODUCT_PROVIDER');
  const raw = await request.text();
  if (raw.length > 256_000) return reply(413);
  let order: PaidOrder | null = null;
  if (provider === 'stripe') {
    if (!verifyStripe(raw, request.headers.get('stripe-signature'), env('STRIPE_WEBHOOK_SECRET'))) return reply(400, 'bad signature');
    order = parseStripe(JSON.parse(raw));
  } else if (provider === 'lemonsqueezy') {
    if (!verifyLemonSqueezy(raw, request.headers.get('x-signature'), env('LEMONSQUEEZY_WEBHOOK_SECRET'))) return reply(400, 'bad signature');
    order = parseLemonSqueezy(JSON.parse(raw));
  } else {
    return reply(404);
  }
  const supabase = adminClient();
  if (!(await flagEnabled(supabase, 'product_webhook', false))) return reply(503, 'product webhook is off');
  if (!order) return reply(200, 'ignored'); // other event types: acknowledge so the provider doesn't retry
  if (!/^[A-Z]{3}$/.test(order.currency)) return reply(200, 'ignored: currency');

  const product = productBySlug(order.productSlug);
  if (!product) {
    console.error('product-webhook: unknown product slug', order.productSlug);
    return reply(200, 'ignored: unknown product');
  }
  const { data, error } = await supabase
    .from('orders')
    .upsert(
      { provider: order.provider, provider_ref: order.providerRef, product_slug: order.productSlug, email: order.email, amount: order.amount, currency: order.currency, status: 'paid' },
      { onConflict: 'provider,provider_ref', ignoreDuplicates: true },
    )
    .select('id, delivered_at');
  if (error) {
    console.error('product-webhook: could not save order:', error.message);
    return reply(500); // the provider retries
  }
  // A retry of an order we already saved comes back empty from the upsert: look it up, and deliver it if an
  // earlier attempt saved the order but failed to send the email.
  let saved = data?.[0] as { id: string; delivered_at: string | null } | undefined;
  if (!saved) {
    const { data: existing } = await supabase.from('orders').select('id, delivered_at').eq('provider', order.provider).eq('provider_ref', order.providerRef).maybeSingle();
    saved = existing ?? undefined;
  }
  if (!saved) return reply(500);
  if (saved.delivered_at) return reply(200, 'duplicate'); // already recorded and delivered
  try {
    await sendBatch([order.email], renderOrder({ title: product.title, url: orderDownloadUrl(saved.id) }), { unsubscribe: 'none' });
    await supabase.from('orders').update({ delivered_at: new Date().toISOString() }).eq('id', saved.id);
  } catch (err) {
    console.error('product-webhook: delivery email failed (order saved):', err instanceof Error ? err.message : err);
    return reply(500); // retried by the provider; the order row is not duplicated
  }
  return reply(200, 'ok');
}
