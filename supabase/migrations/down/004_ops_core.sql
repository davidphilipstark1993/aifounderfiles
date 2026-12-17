-- Undo 004. Drops operational data only (keep-alive state, kill switches, CSP counts); no subscriber or content data.
drop function if exists public.record_csp_report(text, text);
drop table if exists public.csp_reports_daily;
drop table if exists public.flags;
drop table if exists public.ops_state;
