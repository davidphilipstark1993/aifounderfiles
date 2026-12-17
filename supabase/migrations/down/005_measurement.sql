-- Undo 005. Drops measurement data and the revenue/cost ledger: export them first if they hold anything.
drop view if exists public.v_monthly_pnl;
drop view if exists public.gsc_opportunities;
drop function if exists public.record_affiliate_click(text, text, text);
drop function if exists public.hit_rate_limit(text, integer, integer);
drop function if exists public.record_analytics_event(text, text, text);
drop table if exists public.fx_rates;
drop table if exists public.cost_entries;
drop table if exists public.revenue_entries;
drop table if exists public.affiliate_conversions;
drop table if exists public.affiliate_clicks_daily;
drop table if exists public.rate_limits;
drop table if exists public.analytics_daily;
drop table if exists public.gsc_import_rows;
drop table if exists public.gsc_daily;
