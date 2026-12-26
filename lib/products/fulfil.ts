// Records a paid product order once and emails its download link. Shared by the Stripe and Lemon Squeezy webhooks.
import type { SupabaseClient } from '@supabase/supabase-js';
import { SITE_URL } from '../newsletter/env.js';
import { notifyAdmin, sendBatch } from '../newsletter/sendgrid.js';
import { renderOrder } from '../newsletter/templates.js';
import { sign } from '../newsletter/tokens.js';
import { productBySlug } from './catalog.js';
import type { PaidOrder } from './webhooks.js';

export function orderDownloadUrl(orderId: string, now = new Date(), days = 7, key?: string): string {
  const exp = Math.floor(now.getTime() / 1000) + days * 86_400;
  return `${SITE_URL}/api/product-download/?o=${orderId}&e=${exp}&t=${sign('order', `${orderId}|${exp}`, key)}`;
}

/** Throws when the order couldn't be saved or delivered, so the provider retries. */
export async function fulfilOrder(supabase: SupabaseClient, order: PaidOrder, livemode = true): Promise<string> {
  if (!/^[A-Z]{3}$/.test(order.currency)) return 'ignored: currency';
  const product = productBySlug(order.productSlug);
  if (!product) return 'ignored: unknown product';
  const { data, error } = await supabase
    .from('orders')
    .upsert(
      { provider: order.provider, provider_ref: order.providerRef, product_slug: order.productSlug, email: order.email, amount: order.amount, currency: order.currency, status: 'paid', ...(livemode ? {} : { livemode: false }) },
      { onConflict: 'provider,provider_ref', ignoreDuplicates: true },
    )
    .select('id, delivered_at');
  if (error) throw new Error(`could not save order: ${error.message}`);
  // A retry of an order we already saved comes back empty from the upsert: look it up, and deliver it if an
  // earlier attempt saved the order but failed to send the email.
  let saved = data?.[0] as { id: string; delivered_at: string | null } | undefined;
  if (!saved) {
    const { data: existing } = await supabase.from('orders').select('id, delivered_at').eq('provider', order.provider).eq('provider_ref', order.providerRef).maybeSingle();
    saved = existing ?? undefined;
  }
  if (!saved) throw new Error('order not found after saving');
  if (saved.delivered_at) return 'duplicate';
  if (product.status !== 'on-sale' || !product.deliveryFile) {
    // Paid for something we can't deliver: never email a dead link. A person has to sort it out.
    await notifyAdmin('Paid order needs attention', `Order ${saved.id} is for “${product.title}”, which is not on sale or has no delivery file. Deliver it by hand or refund it in Stripe.`);
    return 'held: product not deliverable';
  }
  await sendBatch([order.email], renderOrder({ title: product.title, url: orderDownloadUrl(saved.id) }), { unsubscribe: 'none' });
  await supabase.from('orders').update({ delivered_at: new Date().toISOString() }).eq('id', saved.id);
  return 'delivered';
}
