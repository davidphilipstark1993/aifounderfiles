-- Undo 007. Drops ops tokens (every token stops working), the audit log and login-failure history.
drop function if exists public.ops_snapshot();
drop function if exists public.record_admin_login_failure(text);
drop function if exists public.admin_login_blocked(text, integer, integer);
drop table if exists public.admin_login_failures;
drop table if exists public.ops_audit_log;
drop table if exists public.ops_tokens;
