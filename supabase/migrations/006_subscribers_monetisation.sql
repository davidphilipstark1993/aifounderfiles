-- 006: double opt-in, preferences, suppression sync, lead magnets (§13); products and orders (§14);
-- enquiries, sponsors and deals (§15); idempotent affiliate conversion imports (§11).
-- Idempotent. Requires 004 (flags) and 005 (revenue_entries). Never deletes data.

-- ---------- Subscribers: double opt-in and preferences ----------
alter table public.newsletter_subscribers add column if not exists confirm_token_hash text;
alter table public.newsletter_subscribers add column if not exists confirm_expires_at timestamptz;
alter table public.newsletter_subscribers add column if not exists confirmed_at timestamptz;
alter table public.newsletter_subscribers add column if not exists prefs jsonb not null default '{"weekly": true, "digest": false, "offers": false}'::jsonb;
alter table public.newsletter_subscribers add column if not exists prefs_updated_at timestamptz;
alter table public.newsletter_subscribers add column if not exists status_changed_at timestamptz;

alter table public.newsletter_subscribers drop constraint if exists newsletter_subscribers_status_check;
alter table public.newsletter_subscribers add constraint newsletter_subscribers_status_check
  check (status in ('pending', 'active', 'unsubscribed', 'bounced', 'complained', 'suppressed'));

create unique index if not exists newsletter_subscribers_confirm_token_uidx
  on public.newsletter_subscribers (confirm_token_hash) where confirm_token_hash is not null;

-- Everyone already active subscribed before double opt-in existed: keep them active, confirmed as of their consent.
update public.newsletter_subscribers
   set confirmed_at = coalesce(consent_at, created_at)
 where status = 'active' and confirmed_at is null;

-- Suppression sync (scripts/newsletter/sync-suppressions.mjs): sets a status for the given emails, but only
-- moves rows that are active or pending, never deletes, and returns how many changed. Emails travel in the
-- request body, never a URL.
create or replace function public.apply_suppressions(p_emails text[], p_status text)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if p_status not in ('unsubscribed', 'bounced', 'complained') then
    raise exception 'apply_suppressions: unsupported status %', p_status;
  end if;
  update public.newsletter_subscribers
     set status = p_status,
         status_changed_at = now(),
         unsubscribed_at = case when p_status = 'unsubscribed' then coalesce(unsubscribed_at, now()) else unsubscribed_at end,
         confirm_token_hash = null
   where email = any (select lower(e) from unnest(p_emails) e)
     and status in ('active', 'pending');
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.apply_suppressions(text[], text) from public, anon, authenticated;
grant execute on function public.apply_suppressions(text[], text) to service_role;

-- Double opt-in is on once this migration is applied. Turn it off here only as an emergency switch.
insert into public.flags (key, enabled, note) values
  ('double_opt_in', true, 'Signups must confirm by email (006). Off = old single opt-in.')
on conflict (key) do nothing;

-- ---------- Lead magnets (§13). Ships with none live. ----------
create table if not exists public.lead_magnets (
  slug        text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title       text not null,
  file_path   text not null,            -- path in the PRIVATE storage bucket "lead-magnets"
  status      text not null default 'draft' check (status in ('draft', 'live', 'retired')),
  created_at  timestamptz not null default now()
);
alter table public.lead_magnets enable row level security;

-- ---------- Products and orders (§14). Everything off until a checkout account exists. ----------
create table if not exists public.orders (
  id            uuid primary key default gen_random_uuid(),
  provider      text not null check (provider in ('stripe', 'lemonsqueezy')),
  provider_ref  text not null,
  product_slug  text not null,
  email         text not null check (email = lower(email)),
  amount        numeric(12, 2) not null,
  currency      text not null check (currency ~ '^[A-Z]{3}$'),
  status        text not null default 'paid' check (status in ('paid', 'refunded', 'disputed')),
  delivered_at  timestamptz,
  created_at    timestamptz not null default now(),
  unique (provider, provider_ref)
);
alter table public.orders enable row level security;

-- A paid order becomes a confirmed revenue entry once (keyed by provider + reference).
create or replace function public.order_to_revenue() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.revenue_entries (date, stream, source_ref, description, gross, currency, status, created_by)
  values ((new.created_at at time zone 'utc')::date, 'product', new.provider || ':' || new.provider_ref,
          'Product sale: ' || new.product_slug, new.amount, new.currency, 'confirmed', 'product-webhook')
  on conflict (stream, source_ref) where source_ref is not null do nothing;
  return new;
end $$;
drop trigger if exists orders_to_revenue on public.orders;
create trigger orders_to_revenue after insert on public.orders for each row when (new.status = 'paid') execute function public.order_to_revenue();

-- ---------- Enquiries, sponsors and deals (§15) ----------
create table if not exists public.enquiries (
  id          uuid primary key default gen_random_uuid(),
  type        text not null check (type in ('sponsorship', 'correction', 'submission', 'general')),
  name        text not null,
  email       text not null,
  company     text,
  message     text not null,
  status      text not null default 'new' check (status in ('new', 'replied', 'won', 'lost', 'spam')),
  created_at  timestamptz not null default now()
);
create index if not exists enquiries_status_idx on public.enquiries (status, created_at desc);
alter table public.enquiries enable row level security;

create table if not exists public.sponsors (
  id          uuid primary key default gen_random_uuid(),
  company     text not null,
  start_date  date not null,
  end_date    date,
  amount      numeric(12, 2),
  currency    text check (currency is null or currency ~ '^[A-Z]{3}$'),
  deal_id     uuid,
  created_at  timestamptz not null default now()
);
alter table public.sponsors enable row level security;

create table if not exists public.sponsorship_deals (
  id            uuid primary key default gen_random_uuid(),
  enquiry_id    uuid references public.enquiries (id) on delete set null,
  stage         text not null default 'lead' check (stage in ('lead', 'proposal', 'won', 'lost', 'delivered', 'invoiced', 'paid')),
  value         numeric(12, 2),
  currency      text check (currency is null or currency ~ '^[A-Z]{3}$'),
  start_date    date,
  end_date      date,
  deliverables  text,
  invoice_ref   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.sponsorship_deals enable row level security;
alter table public.sponsors drop constraint if exists sponsors_deal_fk;
alter table public.sponsors add constraint sponsors_deal_fk foreign key (deal_id) references public.sponsorship_deals (id) on delete set null;

-- A won deal with a value becomes an expected revenue entry once; the Lead marks it paid in the ledger.
create or replace function public.deal_to_revenue() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stage in ('won', 'delivered', 'invoiced', 'paid') and new.value is not null then
    insert into public.revenue_entries (date, stream, source_ref, description, gross, currency, status, created_by)
    values (coalesce(new.start_date, current_date), 'sponsorship', 'deal:' || new.id, 'Sponsorship deal', new.value, coalesce(new.currency, 'GBP'),
            case when new.stage = 'paid' then 'paid' else 'expected' end, 'deal-pipeline')
    on conflict (stream, source_ref) where source_ref is not null
    do update set gross = excluded.gross, currency = excluded.currency,
                  status = case when public.revenue_entries.status in ('paid', 'refunded') then public.revenue_entries.status else excluded.status end;
  end if;
  return new;
end $$;
drop trigger if exists deals_to_revenue on public.sponsorship_deals;
create trigger deals_to_revenue after insert or update of stage, value, currency on public.sponsorship_deals for each row execute function public.deal_to_revenue();

-- ---------- Affiliates: re-importing a network report updates rather than duplicates (§11) ----------
create unique index if not exists affiliate_conversions_report_uidx on public.affiliate_conversions (date, slug, programme, source);

-- ---------- Public metrics for /sponsor/ (§15): exact aggregates, computed in the database ----------
create or replace function public.public_metrics()
returns table (active_subscribers bigint, pageviews_30d bigint) language sql stable security definer set search_path = public as $$
  select (select count(*) from public.newsletter_subscribers where status = 'active'),
         (select coalesce(sum(count), 0) from public.analytics_daily where event = 'pageview' and date >= current_date - 29);
$$;
revoke all on function public.public_metrics() from public, anon, authenticated;
grant execute on function public.public_metrics() to service_role;

-- Flags for the features that stay off until the owner acts (OWNER-ACTIONS).
insert into public.flags (key, enabled, note) values
  ('sponsor_metrics', true, 'Show live metrics on /sponsor/ (public aggregate counts only).')
on conflict (key) do nothing;
