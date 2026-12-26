// GET /api/sponsor-packages/ → the packages the operator has made public (affects /sponsor/ within a minute, no deploy).
// A price is returned only for a package marked available, which the database allows only with deliverables and evidence.
import { adminClient } from '../lib/newsletter/supabase.js';

export async function GET(): Promise<Response> {
  let packages: Record<string, unknown>[] = [];
  try {
    const { data } = await adminClient().from('sponsorship_packages').select('slug, name, description, deliverables, price, currency, availability').neq('availability', 'hidden').order('sort').limit(12);
    packages = (data ?? []).map(({ price, currency, ...p }) => (p.availability === 'enquire' ? p : { ...p, price, currency }));
  } catch {
    // The page keeps its standard text.
  }
  return new Response(JSON.stringify({ ok: true, packages }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } });
}
