-- 005: measurement and money. Safe to run more than once. RLS on, no policies: service role only.
-- Nothing here stores personal data: counts are per day/path/event; rate-limit keys are salted hashes
-- that change daily and are deleted after 2 days.

-- ---------- Search Console ----------
create table if not exists public.gsc_daily (
  date        date    not null,
  page        text    not null,
  query       text    not null,
  clicks      integer not null default 0,
  impressions integer not null default 0,
  ctr         double precision,
  position    double precision,
  primary key (date, page, query)
);
alter table public.gsc_daily enable row level security;

-- Rows from the free GSC "Performance" CSV export (Queries.csv, Pages.csv, Dates.csv), which are not cross-joined.
create table if not exists public.gsc_import_rows (
  import_id   text    not null,
  kind        text    not null check (kind in ('query', 'page', 'date', 'country', 'device')),
  key         text    not null,
  date_from   date,
  date_to     date,
  clicks      integer not null default 0,
  impressions integer not null default 0,
  ctr         double precision,
  position    double precision,
  imported_at timestamptz not null default now(),
  primary key (import_id, kind, key)
);
alter table public.gsc_import_rows enable row level security;

-- Queries ranking 5–20 with real impressions but a low click-through rate, per page, last 28 days.
create or replace view public.gsc_opportunities with (security_invoker = true) as
select page,
       query,
       sum(impressions)::int as impressions,
       sum(clicks)::int as clicks,
       round((sum(clicks)::numeric / nullif(sum(impressions), 0)), 4) as ctr,
       round((sum(position * impressions) / nullif(sum(impressions), 0))::numeric, 1) as avg_position
from public.gsc_daily
where date >= current_date - 28
group by page, query
having sum(impressions) >= 50
   and sum(position * impressions) / nullif(sum(impressions), 0) between 5 and 20
   and sum(clicks)::numeric / nullif(sum(impressions), 0) < 0.03
order by sum(impressions) desc;

-- ---------- First-party, cookieless counts ----------
create table if not exists public.analytics_daily (
  date     date    not null,
  path     text    not null,
  event    text    not null,
  ref_host text    not null default '',
  count    integer not null default 0,
  primary key (date, path, event, ref_host)
);
alter table public.analytics_daily enable row level security;

create or replace function public.record_analytics_event(p_path text, p_event text, p_ref_host text)
returns void language sql security definer set search_path = public as $$
  insert into public.analytics_daily (date, path, event, ref_host, count)
  values ((now() at time zone 'utc')::date, left(p_path, 200), left(p_event, 40), left(coalesce(p_ref_host, ''), 120), 1)
  on conflict (date, path, event, ref_host) do update set count = public.analytics_daily.count + 1;
$$;

-- Generic rate limiter. p_key is already a salted hash (never an IP). Returns true when allowed.
create table if not exists public.rate_limits (
  key          text        not null,
  window_start timestamptz not null,
  count        integer     not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;

create or replace function public.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n integer;
begin
  insert into public.rate_limits (key, window_start, count) values (left(p_key, 120), w, 1)
  on conflict (key, window_start) do update set count = public.rate_limits.count + 1
  returning count into n;
  -- Housekeeping: hashed keys older than 2 days are useless (the salt changes daily).
  if random() < 0.01 then delete from public.rate_limits where window_start < now() - interval '2 days'; end if;
  return n <= p_limit;
end;
$$;

-- ---------- Affiliates (registry lives in src/data/affiliates.json) ----------
create table if not exists public.affiliate_clicks_daily (
  date      date    not null,
  slug      text    not null,
  placement text    not null default '',
  page      text    not null default '',
  count     integer not null default 0,
  primary key (date, slug, placement, page)
);
alter table public.affiliate_clicks_daily enable row level security;

create or replace function public.record_affiliate_click(p_slug text, p_placement text, p_page text)
returns void language sql security definer set search_path = public as $$
  insert into public.affiliate_clicks_daily (date, slug, placement, page, count)
  values ((now() at time zone 'utc')::date, left(p_slug, 80), left(coalesce(p_placement, ''), 40), left(coalesce(p_page, ''), 200), 1)
  on conflict (date, slug, placement, page) do update set count = public.affiliate_clicks_daily.count + 1;
$$;

-- Figures copied from the networks' own dashboards. Never estimated.
create table if not exists public.affiliate_conversions (
  id        uuid primary key default gen_random_uuid(),
  date      date    not null,
  slug      text    not null,
  programme text    not null,
  orders    integer not null default 0 check (orders >= 0),
  revenue   numeric(12, 2) not null default 0,
  currency  text    not null default 'GBP' check (currency ~ '^[A-Z]{3}$'),
  source    text    not null check (source in ('network-report', 'manual')),
  note      text,
  created_at timestamptz not null default now()
);
alter table public.affiliate_conversions enable row level security;

-- ---------- Revenue and costs (§23). Seeded with nothing. ----------
create table if not exists public.revenue_entries (
  id           uuid primary key default gen_random_uuid(),
  date         date not null,
  stream       text not null check (stream in ('affiliate', 'sponsorship', 'product', 'ads', 'other')),
  source_ref   text,
  description  text not null,
  gross        numeric(12, 2) not null,
  fees         numeric(12, 2) not null default 0,
  net          numeric(12, 2) generated always as (gross - fees) stored,
  currency     text not null default 'GBP' check (currency ~ '^[A-Z]{3}$'),
  status       text not null check (status in ('expected', 'confirmed', 'paid', 'refunded')),
  evidence_url text,
  created_by   text not null default 'lead',
  created_at   timestamptz not null default now()
);
create unique index if not exists revenue_entries_source_ref_uidx on public.revenue_entries (stream, source_ref) where source_ref is not null;
alter table public.revenue_entries enable row level security;

create table if not exists public.cost_entries (
  id           uuid primary key default gen_random_uuid(),
  date         date not null,
  category     text not null check (category in ('domain', 'hosting', 'email', 'tools', 'other')),
  vendor       text not null,
  description  text,
  amount       numeric(12, 2) not null check (amount >= 0),
  currency     text not null default 'GBP' check (currency ~ '^[A-Z]{3}$'),
  recurring    text not null default 'none' check (recurring in ('none', 'monthly', 'yearly')),
  evidence_url text,
  created_at   timestamptz not null default now()
);
alter table public.cost_entries enable row level security;

-- GBP value of one unit of `currency` on `date` (e.g. USD → 0.79). Filled by hand or from the ECB feed.
create table if not exists public.fx_rates (
  date     date not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  gbp_rate numeric(12, 6) not null check (gbp_rate > 0),
  source   text not null,
  primary key (date, currency)
);
alter table public.fx_rates enable row level security;

-- Converts with the latest rate on or before the entry date. Entries in a currency with no rate yet show
-- up in `unconverted` instead of being guessed.
create or replace view public.v_monthly_pnl with (security_invoker = true) as
with rev as (
  select date_trunc('month', r.date)::date as month, r.net, r.currency,
         case when r.currency = 'GBP' then 1 else (select f.gbp_rate from public.fx_rates f where f.currency = r.currency and f.date <= r.date order by f.date desc limit 1) end as rate
  from public.revenue_entries r where r.status in ('confirmed', 'paid')
), cost as (
  select date_trunc('month', c.date)::date as month, c.amount, c.currency,
         case when c.currency = 'GBP' then 1 else (select f.gbp_rate from public.fx_rates f where f.currency = c.currency and f.date <= c.date order by f.date desc limit 1) end as rate
  from public.cost_entries c
), months as (select month from rev union select month from cost)
select m.month,
       coalesce((select round(sum(net * rate), 2) from rev where rev.month = m.month and rate is not null), 0) as revenue_gbp,
       coalesce((select round(sum(amount * rate), 2) from cost where cost.month = m.month and rate is not null), 0) as costs_gbp,
       coalesce((select round(sum(net * rate), 2) from rev where rev.month = m.month and rate is not null), 0)
         - coalesce((select round(sum(amount * rate), 2) from cost where cost.month = m.month and rate is not null), 0) as profit_gbp,
       (select count(*) from rev where rev.month = m.month and rate is null) + (select count(*) from cost where cost.month = m.month and rate is null) as unconverted
from months m
order by m.month desc;

revoke all on function public.record_analytics_event(text, text, text) from public, anon, authenticated;
revoke all on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.record_affiliate_click(text, text, text) from public, anon, authenticated;
grant execute on function public.record_analytics_event(text, text, text) to service_role;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;
grant execute on function public.record_affiliate_click(text, text, text) to service_role;
revoke all on public.gsc_opportunities, public.v_monthly_pnl from anon, authenticated;
