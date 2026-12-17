-- 004: operations core. Safe to run more than once.
-- ops_state  : small key/value store for jobs (last keep-alive, last deployed public-set hash, ...).
-- flags      : kill switches the AI Founder Files Lead can flip with SQL (see docs/RUNBOOK.md).
-- csp_reports_daily : aggregate Content-Security-Policy violation counts. No URLs with query strings,
--                     no IPs, no user agents: only the directive and the blocked host, per day.
-- Only the service-role key touches these tables (RLS on, no policies), like 001–003.

create table if not exists public.ops_state (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.ops_state enable row level security;

create table if not exists public.flags (
  key        text primary key,
  enabled    boolean not null,
  note       text,
  updated_at timestamptz not null default now()
);
alter table public.flags enable row level security;

-- Defaults only: existing rows (the Lead's choices) are never overwritten.
insert into public.flags (key, enabled, note) values
  ('affiliate_redirects', true,  'Kill switch for /go/ redirects. Off = every /go/ link goes to the home page.'),
  ('enquiry_form',        true,  'Kill switch for /api/enquiry. Off = the form asks people to email instead.'),
  ('collect',             true,  'Kill switch for /api/collect (first-party page counts).'),
  ('product_webhook',     false, 'Product delivery webhook. Stays off until a checkout provider is set up.')
on conflict (key) do nothing;

create table if not exists public.csp_reports_daily (
  day          date not null,
  directive    text not null,
  blocked_host text not null,
  count        integer not null default 0,
  primary key (day, directive, blocked_host)
);
alter table public.csp_reports_daily enable row level security;

create or replace function public.record_csp_report(p_directive text, p_blocked_host text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.csp_reports_daily (day, directive, blocked_host, count)
  values ((now() at time zone 'utc')::date, left(coalesce(p_directive, 'unknown'), 60), left(coalesce(p_blocked_host, 'unknown'), 120), 1)
  on conflict (day, directive, blocked_host) do update set count = public.csp_reports_daily.count + 1;
$$;
revoke all on function public.record_csp_report(text, text) from public, anon, authenticated;
grant execute on function public.record_csp_report(text, text) to service_role;
