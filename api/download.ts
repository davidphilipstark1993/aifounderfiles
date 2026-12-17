// GET /api/download/?m=<magnet>&s=<subscriber>&e=<expiry>&t=<sig> → a 5-minute signed URL for a lead magnet
// in the PRIVATE "lead-magnets" storage bucket. Only for active subscribers and live magnets.
import { adminClient } from '../lib/newsletter/supabase.js';
import { SITE_URL } from '../lib/newsletter/env.js';
import { verifyDownload } from '../lib/newsletter/tokens.js';

const to = (location: string) => new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });

export async function GET(request: Request): Promise<Response> {
  const ok = verifyDownload(new URL(request.url).searchParams);
  if (!ok) return to(`${SITE_URL}/subscribe/?problem=bad-link`);
  const supabase = adminClient();
  const [{ data: sub }, { data: magnet }] = await Promise.all([
    supabase.from('newsletter_subscribers').select('status').eq('id', ok.subscriberId).maybeSingle(),
    supabase.from('lead_magnets').select('file_path, status').eq('slug', ok.magnet).maybeSingle(),
  ]);
  if (sub?.status !== 'active' || magnet?.status !== 'live') return to(`${SITE_URL}/subscribe/?problem=bad-link`);
  const { data, error } = await supabase.storage.from('lead-magnets').createSignedUrl(magnet.file_path, 300);
  if (error || !data?.signedUrl) {
    console.error('download: could not sign URL:', error?.message);
    return to(`${SITE_URL}/subscribe/?problem=unavailable`);
  }
  return to(data.signedUrl);
}
