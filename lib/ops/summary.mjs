// Turns commercial_dashboard() into the weekly summary: the same figures as JSON (machine) and Markdown (human).
// Confirmed money, pending money and forecasts are never added together.
const gbp = (n) => (n == null ? 'unavailable' : new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(Number(n)));
const pct = (n) => (n == null ? 'not enough data' : `${n}%`);
const list = (o, f = (v) => v) => Object.entries(o ?? {}).map(([k, v]) => `${k} ${f(v)}`).join(' · ') || 'none';

export function commercialMarkdown(d, week) {
  const rev = (s, k = 'all_time') => Number(d.confirmed_revenue?.[s]?.[k] ?? 0);
  const g = d.search_console ?? {};
  const l = d.leads ?? {};
  return `# Commercial summary ${week}
Generated ${String(d.generated_at).slice(0, 16).replace('T', ' ')} UTC. All figures come from the database. GBP.

## Target
Active MRR **${gbp(d.target.active_mrr)}** of ${gbp(d.target.mrr)} by ${d.target.deadline} (${d.target.progress_pct ?? 0}%). Gap ${gbp(d.target.gap)}, ${d.target.days_left} days left.

## Recurring revenue (confirmed)
- Paying subscriptions: ${d.mrr.paying_subscriptions}
- New MRR, last 30 days: ${gbp(d.mrr.new_30d)} · lost: ${gbp(d.mrr.lost_30d)}
- At risk (payment failed, being retried; not in active MRR): ${gbp(d.mrr.at_risk_past_due)}
- Cancelling at the end of the period (still in active MRR): ${gbp(d.mrr.cancelling_at_period_end)}

## One-off and other confirmed revenue (never MRR)
| Stream | Last 30 days | All time |
|---|---|---|
${[['service', 'Services (one-off)'], ['product', 'Digital products'], ['affiliate', 'Affiliate commission'], ['sponsorship', 'Sponsorship'], ['ads', 'Adverts'], ['other', 'Other'], ['subscription', 'Subscription payments received']].map(([k, n]) => `| ${n} | ${gbp(rev(k, 'last_30d'))} | ${gbp(rev(k))} |`).join('\n')}

Before Stripe fees. Refunds: ${gbp(d.refunds_and_chargebacks.refunds_all_time)} · chargebacks: ${gbp(d.refunds_and_chargebacks.chargebacks_all_time)} (all time; not yet deducted above).${d.unconverted_entries ? `\n${d.unconverted_entries} ledger entries have no exchange rate and are left out of the GBP totals.` : ''}

## Pending (not counted as revenue)
- Expected ledger entries: ${gbp(d.pending_not_counted.expected_ledger)}, of which affiliate ${gbp(d.pending_not_counted.affiliate_expected)}
- Reported by affiliate networks: ${list(d.pending_not_counted.affiliate_reported_by_networks)}

## Pipeline (forecast, not revenue)
- Open one-off work: ${gbp(d.pipeline_forecast_not_revenue.open_one_off)} · open monthly: ${gbp(d.pipeline_forecast_not_revenue.open_monthly)} a month · open leads with no value: ${d.pipeline_forecast_not_revenue.open_without_value}
- Leads by stage: ${list(l.by_stage)}
- Last 30 days: ${l.new_30d} new, ${l.qualified_30d} qualified · follow-ups due now: **${l.follow_ups_due}**
- Conversion: enquiry to qualified ${pct(d.conversion.enquiry_to_qualified_pct)}, qualified to won ${pct(d.conversion.qualified_to_won_pct)}
- Lost because: ${list(l.lost_reasons)}

## Audience
- Newsletter: ${d.newsletter.active} active · ${d.newsletter.confirmed_30d} confirmed and ${d.newsletter.left_30d} left in the last 30 days
- Sign-ups by source: ${list(d.newsletter.by_source_30d)}
- Search Console: ${g.unavailable ? `unavailable. ${g.unavailable}` : `${g.clicks_28d} clicks, ${g.impressions_28d} impressions (latest data ${g.latest_date})`}
`;
}
