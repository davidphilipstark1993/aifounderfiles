// Weekly commercial summary → the private table commercial_summaries (JSON + Markdown), read by Grok through
// GET /api/ops/dashboard/?week=latest. The repo and its issues are public, so nothing about money or leads is
// printed here or posted to GitHub.   --print shows it locally instead of saving.
import { rpc, supabaseConfigured, upsert } from '../lib/supabase-rest.mjs';
import { commercialMarkdown } from '../../lib/ops/summary.mjs';
import { isoWeekLabel } from './weekly.mjs';

if (!supabaseConfigured()) console.log('::notice::Commercial summary skipped: Supabase secrets are not set.');
else {
  const week = isoWeekLabel(new Date(Date.now() - 86_400_000)); // Monday's run reports on the week just ended
  try {
    const data = await rpc('commercial_dashboard', {});
    const markdown = commercialMarkdown(data, week);
    if (process.argv.includes('--print') && !process.env.GITHUB_ACTIONS) console.log(markdown);
    else {
      await upsert('commercial_summaries', [{ week, generated_at: new Date().toISOString(), data, markdown }], 'week');
      console.log(`Commercial summary ${week} saved (private).`);
    }
  } catch (err) {
    if (!err.missing) throw new Error(`Commercial summary failed: ${err.status ?? err.name}`); // no response body: it could hold figures
    console.log('::notice::Commercial summary skipped: migration 008 is not applied yet.');
  }
}
