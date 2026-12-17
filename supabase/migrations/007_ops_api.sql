-- 007: Ops API tokens and audit log (§20), admin login protection (§22), one aggregate snapshot for the
-- ops API and the admin Overview. Idempotent. Requires 004–006.

-- Tokens are created through Supabase MCP (docs/OPERATIONS.md): only the SHA-256 of the token is stored.
create table if not exists public.ops_tokens (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  scopes       text[] not null default '{}',
  created_at   timestamptz not null default now(),
  expires_at   timestamptz,
  revoked_at   timestamptz,
  last_used_at timestamptz,
  constraint ops_tokens_scopes_check check (scopes <@ array['read:metrics', 'read:enquiries', 'write:enquiries', 'write:revenue', 'write:conversions', 'run:newsletter-test', 'run:deploy']::text[])
);
alter table public.ops_tokens enable row level security;

-- Every ops API call and every admin action. No secrets and no personal data in `summary`.
create table if not exists public.ops_audit_log (
  id        bigserial primary key,
  token_id  uuid references public.ops_tokens (id) on delete set null,
  actor     text not null default 'token' check (actor in ('token', 'admin')),
  route     text not null,
  method    text not null,
  status    integer not null,
  at        timestamptz not null default now(),
  summary   text check (summary is null or length(summary) <= 300)
);
create index if not exists ops_audit_log_at_idx on public.ops_audit_log (at desc);
alter table public.ops_audit_log enable row level security;

-- Failed admin sign-ins, keyed by a salted daily IP hash (never the IP). 5 failures per 15 minutes blocks.
create table if not exists public.admin_login_failures (
  key  text not null,
  at   timestamptz not null default now()
);
create index if not exists admin_login_failures_key_idx on public.admin_login_failures (key, at desc);
alter table public.admin_login_failures enable row level security;

create or replace function public.admin_login_blocked(p_key text, p_limit integer default 5, p_window_seconds integer default 900)
returns boolean language sql stable security definer set search_path = public as $$
  select count(*) >= p_limit from public.admin_login_failures where key = p_key and at > now() - make_interval(secs => p_window_seconds);
$$;

create or replace function public.record_admin_login_failure(p_key text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.admin_login_failures (key) values (left(p_key, 120));
  -- Keep a week, for the Overview's "failed sign-ins" count.
  if random() < 0.05 then delete from public.admin_login_failures where at < now() - interval '7 days'; end if;
end $$;

-- One snapshot for /api/ops/metrics and the admin Overview. Aggregates only.
create or replace function public.ops_snapshot()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'subscribers', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.newsletter_subscribers group by status) s),
    'pageviews_7d', (select coalesce(sum(count), 0) from public.analytics_daily where event = 'pageview' and date >= current_date - 6),
    'pageviews_30d', (select coalesce(sum(count), 0) from public.analytics_daily where event = 'pageview' and date >= current_date - 29),
    'top_pages_30d', (select coalesce(jsonb_agg(t order by t.views desc), '[]'::jsonb) from (
        select path, sum(count) views from public.analytics_daily where event = 'pageview' and date >= current_date - 29 group by path order by views desc limit 10) t),
    'events_30d', (select coalesce(jsonb_object_agg(event, n), '{}'::jsonb) from (
        select event, sum(count) n from public.analytics_daily where date >= current_date - 29 and event <> 'pageview' group by event) e),
    'affiliate_clicks_30d', (select coalesce(jsonb_agg(a order by a.clicks desc), '[]'::jsonb) from (
        select slug, sum(count) clicks from public.affiliate_clicks_daily where date >= current_date - 29 group by slug) a),
    'enquiries_new', (select count(*) from public.enquiries where status = 'new'),
    'gsc_28d', (select jsonb_build_object('clicks', coalesce(sum(clicks), 0), 'impressions', coalesce(sum(impressions), 0), 'rows', count(*))
                  from public.gsc_daily where date >= current_date - 30),
    'last_issue', (select to_jsonb(i) from (select issue_number, title, status, sent_at, sent_count from public.newsletter_issues order by issue_number desc limit 1) i),
    'failed_admin_logins_7d', (select count(*) from public.admin_login_failures where at > now() - interval '7 days'),
    'ops_tokens_expiring_30d', (select count(*) from public.ops_tokens where revoked_at is null and expires_at is not null and expires_at < now() + interval '30 days'),
    'generated_at', now()
  );
$$;

revoke all on function public.admin_login_blocked(text, integer, integer) from public, anon, authenticated;
revoke all on function public.record_admin_login_failure(text) from public, anon, authenticated;
revoke all on function public.ops_snapshot() from public, anon, authenticated;
grant execute on function public.admin_login_blocked(text, integer, integer) to service_role;
grant execute on function public.record_admin_login_failure(text) to service_role;
grant execute on function public.ops_snapshot() to service_role;
