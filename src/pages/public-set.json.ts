// The public set this build was made from (see scripts/publish/public-set.mjs). Read by the daily rebuild.
import { publicSet } from '../../scripts/publish/public-set.mjs';
import { loadContent } from '../../scripts/lib/content.mjs';

export function GET() {
  return new Response(JSON.stringify({ ...publicSet(loadContent()), builtAt: new Date().toISOString() }), { headers: { 'Content-Type': 'application/json' } });
}
