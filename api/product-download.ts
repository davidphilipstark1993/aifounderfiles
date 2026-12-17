// GET /api/product-download/?o=<order>&e=<expiry>&t=<sig> → 5-minute signed URL for the product file in the
// PRIVATE "products" storage bucket. Only for paid orders, within 7 days of the email.
import { adminClient } from '../lib/newsletter/supabase.js';
import { SITE_URL } from '../lib/newsletter/env.js';
import { isUuid, verify } from '../lib/newsletter/tokens.js';
import { productBySlug } from '../lib/products/catalog.js';

const to = (location: string) => new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
const problem = () => to(`${SITE_URL}/contact/?problem=download`);

export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const o = q.get('o') ?? '';
  const e = Number(q.get('e'));
  if (!isUuid(o) || !Number.isInteger(e) || e * 1000 < Date.now() || !verify('order', `${o}|${e}`, q.get('t') ?? '')) return problem();
  const supabase = adminClient();
  const { data: order } = await supabase.from('orders').select('product_slug, status').eq('id', o).maybeSingle();
  if (order?.status !== 'paid') return problem();
  const file = productBySlug(order.product_slug)?.deliveryFile;
  if (!file) return problem();
  const { data, error } = await supabase.storage.from('products').createSignedUrl(file, 300);
  if (error || !data?.signedUrl) return problem();
  return to(data.signedUrl);
}
