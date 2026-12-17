// GET /api/public-metrics/ → live audience figures for the /sponsor/ media kit. Aggregates only.
// Active subscribers and 30-day pageviews (first-party counts) are exact; below a threshold the answer is
// "early" so the page says "Early-stage publication: ask us for current figures" instead of a tiny number.
// Open rate is not offered: the SendGrid account is shared with other sites, so its stats can't be
// attributed to AI Founder Files reliably.
import { adminClient } from '../lib/newsletter/supabase.js';
import { flagEnabled } from '../lib/ops/privacy.js';
import { present, THRESHOLDS } from '../lib/ops/public-metrics.js';

const json = (body: unknown, maxAge: number) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, s-maxage=${maxAge}, max-age=300`, 'X-Robots-Tag': 'noindex' } });

export async function GET(): Promise<Response> {
  const asOf = new Date().toISOString().slice(0, 10);
  try {
    const supabase = adminClient();
    if (!(await flagEnabled(supabase, 'sponsor_metrics', false))) return json({ enabled: false }, 3600);
    // One database call: exact totals over all rows (a table select would stop at 1,000 rows).
    const { data, error } = await supabase.rpc('public_metrics');
    const row = error ? null : ((data as { active_subscribers: number; pageviews_30d: number }[] | null)?.[0] ?? null);
    return json(
      {
        enabled: true,
        subscribers: present(row ? Number(row.active_subscribers) : null, THRESHOLDS.subscribers, asOf),
        pageviews30d: present(row ? Number(row.pageviews_30d) : null, THRESHOLDS.pageviews30d, asOf),
        openRate: { unavailable: true },
      },
      3600,
    );
  } catch {
    return json({ enabled: false }, 300);
  }
}
