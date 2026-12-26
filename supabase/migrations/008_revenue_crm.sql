-- 008: sales CRM, service agreements, Stripe subscriptions, affiliate programmes, sponsorship packages and the
-- commercial dashboard. Idempotent and additive: it changes no existing row. Requires 004–007.
-- RLS on, no policies: service role only, like every other table here.

-- Functions below refer to tables created further down.
set check_function_bodies = off;

-- ---------- Ledger: new streams and refund/chargeback entries ----------
-- Refunds and chargebacks are separate NEGATIVE entries, so partial refunds net off correctly in v_monthly_pnl.
alter table public.revenue_entries drop constraint if exists revenue_entries_stream_check;
alter table public.revenue_entries add constraint revenue_entries_stream_check
  check (stream in ('affiliate', 'sponsorship', 'product', 'ads', 'other', 'service', 'subscription'));
alter table public.revenue_entries add column if not exists kind text not null default 'sale';
alter table public.revenue_entries drop constraint if exists revenue_entries_kind_check;
alter table public.revenue_entries add constraint revenue_entries_kind_check
  check (kind in ('sale', 'refund', 'chargeback', 'chargeback_reversed'));

-- Orders made with Stripe test keys must never reach the ledger.
alter table public.orders add column if not exists livemode boolean not null default true;
drop trigger if exists orders_to_revenue on public.orders;
create trigger orders_to_revenue after insert on public.orders for each row when (new.status = 'paid' and new.livemode) execute function public.order_to_revenue();

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- CRM ----------
create table if not exists public.leads (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (length(name) between 1 and 120),
  email             text check (email is null or email = lower(email)),
  phone             text,
  company           text,
  website           text,
  business_type     text not null default 'unknown' check (business_type in ('limited_company', 'llp', 'public_body', 'sole_trader', 'partnership', 'unknown')),
  source            text not null default 'manual',
  service_slug      text,
  estimated_value   numeric(12, 2) check (estimated_value is null or estimated_value >= 0),
  value_basis       text not null default 'one_off' check (value_basis in ('one_off', 'monthly')),
  stage             text not null default 'enquiry' check (stage in ('prospect', 'enquiry', 'qualified', 'proposal', 'won', 'lost')),
  stage_changed_at  timestamptz not null default now(),
  qualified_at      timestamptz,
  won_at            timestamptz,
  lost_reason       text,
  -- Why we may contact them. UK PECR: marketing email to sole traders and ordinary partnerships needs their
  -- consent; 'corporate_b2b' is therefore only accepted for corporate bodies, with a note of where the address came from.
  consent_basis     text not null default 'none' check (consent_basis in ('none', 'inbound_enquiry', 'consent', 'existing_customer', 'corporate_b2b')),
  consent_evidence  text,
  follow_up_on      date,
  onboarding_status text not null default 'not_started' check (onboarding_status in ('not_started', 'intake_sent', 'intake_complete', 'access_granted', 'live')),
  qualification     jsonb not null default '{}'::jsonb,
  notes             text,
  enquiry_id        uuid references public.enquiries (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint leads_lost_needs_reason check (stage <> 'lost' or coalesce(lost_reason, '') <> ''),
  constraint leads_b2b_is_corporate check (consent_basis <> 'corporate_b2b' or (business_type in ('limited_company', 'llp', 'public_body') and coalesce(consent_evidence, '') <> '')),
  constraint leads_consent_evidenced check (consent_basis <> 'consent' or coalesce(consent_evidence, '') <> '')
);
create index if not exists leads_stage_idx on public.leads (stage, follow_up_on);
create index if not exists leads_email_idx on public.leads (email);
alter table public.leads enable row level security;

create table if not exists public.lead_events (
  id         uuid primary key default gen_random_uuid(),
  lead_id    uuid not null references public.leads (id) on delete cascade,
  at         timestamptz not null default now(),
  kind       text not null check (kind in ('email', 'call', 'meeting', 'message', 'proposal', 'note', 'stage_change', 'enquiry')),
  direction  text not null default 'internal' check (direction in ('inbound', 'outbound', 'internal')),
  summary    text not null check (length(summary) between 1 and 2000),
  created_by text not null default 'lead'
);
create index if not exists lead_events_lead_idx on public.lead_events (lead_id, at desc);
alter table public.lead_events enable row level security;

-- Opt-outs from sales contact. An entry is an email address, or a whole domain written as "@example.com".
create table if not exists public.contact_suppressions (
  id         uuid primary key default gen_random_uuid(),
  address    text not null unique check (address = lower(address) and address ~ '^[^\s@]*@[^\s@]+\.[^\s@]+$'),
  reason     text not null check (reason in ('opt_out', 'complaint', 'bounced', 'erasure', 'do_not_contact')),
  note       text,
  created_at timestamptz not null default now()
);
alter table public.contact_suppressions enable row level security;

create or replace function public.contact_suppressed(p_email text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.contact_suppressions where address in (lower(p_email), '@' || split_part(lower(p_email), '@', 2)));
$$;

-- 'ok', or why this person must not be contacted.
create or replace function public.outreach_status(p_lead uuid) returns text language sql stable security definer set search_path = public as $$
  select case
    when l.id is null then 'unknown lead'
    when l.email is not null and public.contact_suppressed(l.email) then 'suppressed: this address or domain opted out'
    when l.consent_basis = 'none' then 'no lawful basis recorded (set consent_basis and consent_evidence)'
    else 'ok' end
  from (select p_lead as want) w left join public.leads l on l.id = w.want;
$$;

create or replace view public.v_leads with (security_invoker = true) as
  select l.*, public.outreach_status(l.id) as outreach,
         (select max(e.at) from public.lead_events e where e.lead_id = l.id and e.direction <> 'internal') as last_contact_at
  from public.leads l;

-- Contact history can't record an outbound message the rules don't allow.
create or replace function public.guard_outbound() returns trigger language plpgsql security definer set search_path = public as $$
declare s text;
begin
  if new.direction = 'outbound' then
    s := public.outreach_status(new.lead_id);
    if s <> 'ok' then raise exception 'outreach not allowed: %', s using errcode = 'check_violation'; end if;
  end if;
  return new;
end $$;
drop trigger if exists lead_events_guard on public.lead_events;
create trigger lead_events_guard before insert on public.lead_events for each row execute function public.guard_outbound();

create or replace function public.lead_stage_dates() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    new.stage_changed_at := now();
    if new.stage in ('qualified', 'proposal', 'won') then new.qualified_at := coalesce(new.qualified_at, now()); end if;
    if new.stage = 'won' then new.won_at := coalesce(new.won_at, now()); end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists leads_stage_dates on public.leads;
create trigger leads_stage_dates before insert or update on public.leads for each row execute function public.lead_stage_dates();

create or replace function public.log_stage_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.lead_events (lead_id, kind, summary, created_by) values (new.id, 'stage_change', old.stage || ' → ' || new.stage || coalesce(': ' || new.lost_reason, ''), 'system');
  return new;
end $$;
drop trigger if exists leads_log_stage on public.leads;
create trigger leads_log_stage after update on public.leads for each row when (old.stage is distinct from new.stage) execute function public.log_stage_change();

-- A website enquiry about a service: adds to the person's open lead, or opens one.
create or replace function public.capture_lead(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from public.leads where email = lower(p ->> 'email') and stage not in ('won', 'lost') order by created_at desc limit 1 for update;
  if v is null then
    insert into public.leads (name, email, company, website, source, service_slug, consent_basis, consent_evidence, qualification, enquiry_id, stage)
    values (left(p ->> 'name', 120), lower(p ->> 'email'), nullif(p ->> 'company', ''), nullif(p ->> 'website', ''), left(coalesce(nullif(p ->> 'source', ''), 'website'), 200),
            nullif(p ->> 'service_slug', ''), 'inbound_enquiry', 'Contacted us through the website form', coalesce(p -> 'qualification', '{}'::jsonb), (p ->> 'enquiry_id')::uuid, 'enquiry')
    returning id into v;
  else
    update public.leads set company = coalesce(company, nullif(p ->> 'company', '')), website = coalesce(website, nullif(p ->> 'website', '')),
      service_slug = coalesce(nullif(p ->> 'service_slug', ''), service_slug), qualification = qualification || coalesce(p -> 'qualification', '{}'::jsonb),
      enquiry_id = coalesce((p ->> 'enquiry_id')::uuid, enquiry_id), stage = case when stage = 'prospect' then 'enquiry' else stage end,
      consent_basis = case when consent_basis in ('none', 'corporate_b2b') then 'inbound_enquiry' else consent_basis end where id = v;
  end if;
  insert into public.lead_events (lead_id, kind, direction, summary, created_by) values (v, 'enquiry', 'inbound', 'Website enquiry' || coalesce(' about ' || nullif(p ->> 'service_slug', ''), ''), 'website');
  return v;
end $$;

-- Right to erasure. Agreements and ledger rows are kept (tax records), so a customer's lead is anonymised instead.
create or replace function public.erase_lead(p_lead uuid) returns text language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.leads where id = p_lead) then return 'not found'; end if;
  delete from public.enquiries where id = (select enquiry_id from public.leads where id = p_lead);
  if exists (select 1 from public.service_agreements where lead_id = p_lead) then
    delete from public.lead_events where lead_id = p_lead;
    update public.leads set name = 'Erased', email = null, phone = null, company = null, website = null, notes = null, qualification = '{}'::jsonb,
      consent_basis = 'none', consent_evidence = null where id = p_lead;
    return 'anonymised';
  end if;
  delete from public.leads where id = p_lead;
  return 'deleted';
end $$;

-- ---------- Service agreements: scope and price in writing, accepted before any charge ----------
create table if not exists public.service_agreements (
  id                  uuid primary key default gen_random_uuid(),
  lead_id             uuid not null references public.leads (id),
  service_slug        text not null,
  billing             text not null check (billing in ('monthly', 'one_off')),
  amount              numeric(12, 2) not null check (amount > 0),          -- per month, or the one-off price
  onboarding_fee      numeric(12, 2) not null default 0 check (onboarding_fee >= 0),
  currency            text not null default 'GBP' check (currency = 'GBP'),
  scope               text not null check (length(scope) between 40 and 8000),
  excluded            text,
  support_allowance   text,
  status              text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'active', 'ended', 'withdrawn')),
  expires_at          timestamptz,
  sent_at             timestamptz,
  accepted_at         timestamptz,
  accepted_name       text,
  accepted_terms      text,
  accepted_snapshot   jsonb,
  checkout_session_id text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint agreements_monthly_allowance check (billing <> 'monthly' or coalesce(support_allowance, '') <> ''),
  constraint agreements_accepted_complete check (status not in ('accepted', 'active') or (accepted_at is not null and accepted_snapshot is not null))
);
create index if not exists service_agreements_lead_idx on public.service_agreements (lead_id);
alter table public.service_agreements enable row level security;

-- Once a customer has the link, what they were offered can't change under them: withdraw it and write a new one.
create or replace function public.freeze_agreement() returns trigger language plpgsql set search_path = public as $$
begin
  if old.status <> 'draft' and (new.amount, new.onboarding_fee, new.currency, new.scope, new.excluded, new.support_allowance, new.billing, new.service_slug, new.lead_id)
     is distinct from (old.amount, old.onboarding_fee, old.currency, old.scope, old.excluded, old.support_allowance, old.billing, old.service_slug, old.lead_id) then
    raise exception 'this agreement has been sent: withdraw it and create a new one' using errcode = 'check_violation';
  end if;
  if old.accepted_at is not null and (new.accepted_at, new.accepted_name, new.accepted_terms, new.accepted_snapshot) is distinct from (old.accepted_at, old.accepted_name, old.accepted_terms, old.accepted_snapshot) then
    raise exception 'an acceptance record cannot be changed' using errcode = 'check_violation';
  end if;
  if new.status = 'withdrawn' and old.status in ('active', 'ended') then
    raise exception 'a paid agreement cannot be withdrawn: cancel the subscription in Stripe' using errcode = 'check_violation';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists service_agreements_freeze on public.service_agreements;
create trigger service_agreements_freeze before update on public.service_agreements for each row execute function public.freeze_agreement();

create or replace function public.send_agreement(p_id uuid, p_days integer default 14) returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.service_agreements;
begin
  update public.service_agreements set status = 'sent', sent_at = coalesce(sent_at, now()), expires_at = now() + make_interval(days => least(greatest(p_days, 1), 60))
   where id = p_id and status in ('draft', 'sent') returning * into a;
  if a.id is null then return null; end if;
  update public.leads set stage = 'proposal' where id = a.lead_id and stage in ('prospect', 'enquiry', 'qualified');
  return to_jsonb(a);
end $$;

create or replace function public.get_agreement(p_id uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(a) || jsonb_build_object('lead_name', l.name, 'lead_email', l.email, 'lead_company', l.company,
    'customer_ref', (select s.customer_ref from public.subscriptions s where s.agreement_id = a.id order by s.created_at desc limit 1),
    'subscription_status', (select s.status from public.subscriptions s where s.agreement_id = a.id order by s.created_at desc limit 1))
  from public.service_agreements a join public.leads l on l.id = a.lead_id where a.id = p_id;
$$;

-- Records acceptance once. Returns false when the offer is no longer open.
create or replace function public.accept_agreement(p_id uuid, p_name text, p_terms text, p_snapshot jsonb) returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.service_agreements set status = 'accepted', accepted_at = now(), accepted_name = left(p_name, 120), accepted_terms = p_terms, accepted_snapshot = p_snapshot
   where id = p_id and status = 'sent' and expires_at > now();
  return found or exists (select 1 from public.service_agreements where id = p_id and status = 'accepted');
end $$;

create or replace function public.set_agreement_checkout(p_id uuid, p_session text) returns void language sql security definer set search_path = public as $$
  update public.service_agreements set checkout_session_id = p_session where id = p_id;
$$;

-- ---------- Subscriptions ----------
create table if not exists public.subscriptions (
  id                     uuid primary key default gen_random_uuid(),
  agreement_id           uuid references public.service_agreements (id),
  provider_ref           text not null unique,
  customer_ref           text,
  livemode               boolean not null,
  status                 text not null check (status in ('incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused')),
  paused                 boolean not null default false,
  monthly_amount         numeric(12, 2) not null check (monthly_amount >= 0),
  currency               text not null check (currency ~ '^[A-Z]{3}$'),
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  started_at             timestamptz,
  ended_at               timestamptz,
  first_paid_at          timestamptz,
  last_payment_failed_at timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
alter table public.subscriptions enable row level security;

-- MRR = live-mode, has actually been paid at least once, not paused, active or in payment retry.
create or replace function public.sub_mrr(s public.subscriptions) returns numeric language sql immutable set search_path = public as $$
  select case when s.livemode and s.first_paid_at is not null and not s.paused and s.status in ('active', 'past_due') then s.monthly_amount else 0 end;
$$;

create table if not exists public.mrr_movements (
  id              bigserial primary key,
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  at              timestamptz not null default now(),
  kind            text not null check (kind in ('new', 'expansion', 'contraction', 'lost')),
  delta           numeric(12, 2) not null,
  currency        text not null
);
create index if not exists mrr_movements_at_idx on public.mrr_movements (at);
alter table public.mrr_movements enable row level security;

create or replace function public.log_mrr() returns trigger language plpgsql security definer set search_path = public as $$
declare was numeric := 0; is_now numeric := public.sub_mrr(new);
begin
  if tg_op = 'UPDATE' then was := public.sub_mrr(old); end if;
  if was <> is_now then
    insert into public.mrr_movements (subscription_id, kind, delta, currency)
    values (new.id, case when was = 0 then 'new' when is_now = 0 then 'lost' when is_now > was then 'expansion' else 'contraction' end, is_now - was, new.currency);
  end if;
  return new;
end $$;
drop trigger if exists subscriptions_mrr on public.subscriptions;
create trigger subscriptions_mrr after insert or update on public.subscriptions for each row execute function public.log_mrr();
drop trigger if exists subscriptions_touch on public.subscriptions;
create trigger subscriptions_touch before update on public.subscriptions for each row execute function public.touch_updated_at();

-- Saves the state Stripe reports. Only subscriptions that belong to one of our agreements are accepted: the
-- Stripe account may be shared with other businesses. Returns {known, status, previous}.
create or replace function public.upsert_subscription(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_agreement uuid := nullif(p ->> 'agreement_id', '')::uuid; prev text;
begin
  select status, coalesce(agreement_id, v_agreement) into prev, v_agreement from public.subscriptions where provider_ref = p ->> 'provider_ref' for update;
  if prev is null then
    v_agreement := nullif(p ->> 'agreement_id', '')::uuid;
    if v_agreement is null or not exists (select 1 from public.service_agreements where id = v_agreement) then return jsonb_build_object('known', false); end if;
  end if;
  insert into public.subscriptions (agreement_id, provider_ref, customer_ref, livemode, status, paused, monthly_amount, currency, current_period_end, cancel_at_period_end, started_at, ended_at)
  values (v_agreement, p ->> 'provider_ref', p ->> 'customer_ref', (p ->> 'livemode')::boolean, p ->> 'status', coalesce((p ->> 'paused')::boolean, false), (p ->> 'monthly_amount')::numeric, p ->> 'currency',
          (p ->> 'current_period_end')::timestamptz, coalesce((p ->> 'cancel_at_period_end')::boolean, false), (p ->> 'started_at')::timestamptz, (p ->> 'ended_at')::timestamptz)
  on conflict (provider_ref) do update set customer_ref = excluded.customer_ref, status = excluded.status, paused = excluded.paused, monthly_amount = excluded.monthly_amount, currency = excluded.currency,
    current_period_end = excluded.current_period_end, cancel_at_period_end = excluded.cancel_at_period_end, started_at = excluded.started_at, ended_at = excluded.ended_at;
  if p ->> 'status' in ('active', 'trialing') then
    update public.service_agreements set status = 'active' where id = v_agreement and status = 'accepted';
    if (p ->> 'livemode')::boolean then update public.leads set stage = 'won' where id = (select lead_id from public.service_agreements where id = v_agreement) and stage <> 'won'; end if;
  elsif p ->> 'status' in ('canceled', 'incomplete_expired') then
    update public.service_agreements set status = 'ended' where id = v_agreement and status = 'active';
  end if;
  return jsonb_build_object('known', true, 'status', p ->> 'status', 'previous', prev);
end $$;

create or replace function public.mark_subscription_payment(p_ref text, p_paid boolean) returns void language sql security definer set search_path = public as $$
  update public.subscriptions set first_paid_at = case when p_paid then coalesce(first_paid_at, now()) else first_paid_at end,
    last_payment_failed_at = case when p_paid then last_payment_failed_at else now() end where provider_ref = p_ref;
$$;

-- ---------- Stripe events: each is handled once ----------
create table if not exists public.stripe_events (
  id           text primary key,
  type         text not null,
  livemode     boolean not null,
  claimed_at   timestamptz not null default now(),
  processed_at timestamptz,
  outcome      text
);
alter table public.stripe_events enable row level security;

-- 'go' (handle it), 'done' (already handled) or 'busy' (another delivery is handling it now).
create or replace function public.claim_stripe_event(p_id text, p_type text, p_livemode boolean) returns text language plpgsql security definer set search_path = public as $$
declare e public.stripe_events;
begin
  insert into public.stripe_events (id, type, livemode) values (p_id, p_type, p_livemode) on conflict (id) do nothing;
  if found then return 'go'; end if;
  select * into e from public.stripe_events where id = p_id for update;
  if e.processed_at is not null then return 'done'; end if;
  if e.claimed_at > now() - interval '90 seconds' then return 'busy'; end if;
  update public.stripe_events set claimed_at = now() where id = p_id;
  return 'go';
end $$;

create or replace function public.finish_stripe_event(p_id text, p_ok boolean, p_outcome text) returns void language sql security definer set search_path = public as $$
  update public.stripe_events set processed_at = case when p_ok then now() end, claimed_at = case when p_ok then claimed_at else now() - interval '1 hour' end, outcome = left(p_outcome, 200) where id = p_id;
$$;

-- Money in. Test-mode payments are never written to the ledger. True when a new entry was added.
create or replace function public.record_stripe_revenue(p_stream text, p_ref text, p_description text, p_amount numeric, p_currency text, p_date date, p_livemode boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not p_livemode or p_amount <= 0 then return false; end if;
  insert into public.revenue_entries (date, stream, source_ref, description, gross, currency, status, created_by)
  values (p_date, p_stream, 'stripe:' || p_ref, left(p_description, 300), p_amount, p_currency, 'confirmed', 'stripe-webhook')
  on conflict (stream, source_ref) where source_ref is not null do nothing;
  return found;
end $$;

-- Money out: a refund or chargeback of a payment already in the ledger. p_refs are the ids the payment may have been
-- recorded under. p_amount is the running total for p_ref, so a second partial refund updates the entry.
create or replace function public.record_stripe_adjustment(p_refs text[], p_ref text, p_kind text, p_amount numeric, p_date date)
returns boolean language plpgsql security definer set search_path = public as $$
declare base public.revenue_entries;
begin
  select * into base from public.revenue_entries where kind = 'sale' and source_ref = any (select 'stripe:' || r from unnest(p_refs) r) limit 1;
  if base.id is null then return false; end if;
  insert into public.revenue_entries (date, stream, source_ref, description, gross, currency, status, created_by, kind)
  values (p_date, base.stream, 'stripe:' || p_ref, left(initcap(replace(p_kind, '_', ' ')) || ': ' || base.description, 300),
          case when p_kind = 'chargeback_reversed' then p_amount else -p_amount end, base.currency, 'confirmed', 'stripe-webhook', p_kind)
  on conflict (stream, source_ref) where source_ref is not null do update set gross = excluded.gross;
  if p_kind = 'refund' and p_amount >= base.gross then
    update public.orders set status = 'refunded' where provider = 'stripe' and provider_ref = any (p_refs);
  elsif p_kind = 'chargeback' then
    update public.orders set status = 'disputed' where provider = 'stripe' and provider_ref = any (p_refs) and status = 'paid';
  elsif p_kind = 'chargeback_reversed' then
    update public.orders set status = 'paid' where provider = 'stripe' and provider_ref = any (p_refs) and status = 'disputed';
  end if;
  return true;
end $$;

-- Is any of these ids a payment in our ledger?
create or replace function public.is_our_payment(p_refs text[]) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.revenue_entries where source_ref = any (select 'stripe:' || r from unnest(p_refs) r));
$$;

create or replace function public.complete_one_off(p_agreement uuid, p_livemode boolean) returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.service_agreements set status = 'active' where id = p_agreement and status = 'accepted';
  if not found then return exists (select 1 from public.service_agreements where id = p_agreement and status = 'active'); end if;
  if p_livemode then update public.leads set stage = 'won' where id = (select lead_id from public.service_agreements where id = p_agreement) and stage <> 'won'; end if;
  return true;
end $$;

-- ---------- Affiliate programmes ----------
create table if not exists public.affiliate_programmes (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  merchant         text not null,
  programme        text,
  network          text,
  approval_status  text not null default 'not_applied' check (approval_status in ('not_applied', 'applied', 'approved', 'rejected', 'closed')),
  approved_url     text check (approved_url is null or approved_url ~ '^https://[^\s]+$'),
  link_enabled     boolean not null default false,
  commission_terms text,
  terms_url        text,
  placements       text,
  last_verified_on date,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- A link can only be switched on with a real approval behind it.
  constraint programmes_enabled_needs_approval check (not link_enabled or (approval_status = 'approved' and approved_url is not null and last_verified_on is not null))
);
alter table public.affiliate_programmes enable row level security;
drop trigger if exists affiliate_programmes_touch on public.affiliate_programmes;
create trigger affiliate_programmes_touch before update on public.affiliate_programmes for each row execute function public.touch_updated_at();
-- Priority merchants to work through. Nothing is claimed about any of them: the operator records each status.
insert into public.affiliate_programmes (slug, merchant, notes) values
  ('kit', 'Kit', 'Priority. Record the real application status.'),
  ('beehiiv', 'beehiiv', 'Priority. Record the real application status.'),
  ('make', 'Make', 'Priority. Record the real application status.'),
  ('n8n', 'n8n', 'Priority. The live link is in src/data/affiliates.json: record its approval evidence here.')
on conflict (slug) do nothing;

-- ---------- Sponsorship packages ----------
create table if not exists public.sponsorship_packages (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name              text not null,
  description       text not null,
  deliverables      text,
  price             numeric(12, 2) check (price is null or price > 0),
  currency          text not null default 'GBP' check (currency ~ '^[A-Z]{3}$'),
  availability      text not null default 'hidden' check (availability in ('hidden', 'enquire', 'available', 'sold_out')),
  audience_evidence text,
  sort              integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  -- No price goes public without agreed deliverables and evidence of the audience.
  constraint packages_available_needs_evidence check (availability not in ('available', 'sold_out') or (price is not null and coalesce(deliverables, '') <> '' and coalesce(audience_evidence, '') <> ''))
);
alter table public.sponsorship_packages enable row level security;
drop trigger if exists sponsorship_packages_touch on public.sponsorship_packages;
create trigger sponsorship_packages_touch before update on public.sponsorship_packages for each row execute function public.touch_updated_at();

-- What was delivered, for reporting back to a sponsor.
alter table public.sponsorship_deals add column if not exists company text;
alter table public.sponsorship_deals add column if not exists package_slug text;
alter table public.sponsorship_deals add column if not exists report jsonb not null default '{}'::jsonb;

-- ---------- Weekly commercial summaries (the repo is public, so these stay in the database) ----------
create table if not exists public.commercial_summaries (
  week         text primary key check (week ~ '^\d{4}-W\d{2}$'),
  generated_at timestamptz not null default now(),
  data         jsonb not null,
  markdown     text not null
);
alter table public.commercial_summaries enable row level security;

-- ---------- Dashboard ----------
create or replace function public.to_gbp(p_amount numeric, p_currency text, p_date date) returns numeric language sql stable set search_path = public as $$
  select case when p_currency = 'GBP' then p_amount else round(p_amount * (select gbp_rate from public.fx_rates where currency = p_currency and date <= p_date order by date desc limit 1), 2) end;
$$;

create or replace function public.commercial_dashboard(p_target numeric default 1000, p_deadline date default '2027-03-31')
returns jsonb language sql stable security definer set search_path = public as $$
  with subs as (
    select s.*, public.sub_mrr(s) as mrr from public.subscriptions s where s.livemode
  ), mrr as (
    select coalesce(sum(public.to_gbp(mrr, currency, current_date)) filter (where status = 'active'), 0) as active,
           coalesce(sum(public.to_gbp(mrr, currency, current_date)) filter (where status = 'past_due'), 0) as at_risk,
           count(*) filter (where status = 'active' and mrr > 0) as customers,
           coalesce(sum(public.to_gbp(mrr, currency, current_date)) filter (where status = 'active' and cancel_at_period_end), 0) as cancelling
    from subs
  ), mv as (
    select coalesce(sum(public.to_gbp(delta, currency, at::date)) filter (where delta > 0 and at >= now() - interval '30 days'), 0) as new_30d,
           coalesce(-sum(public.to_gbp(delta, currency, at::date)) filter (where delta < 0 and at >= now() - interval '30 days'), 0) as lost_30d,
           coalesce(sum(public.to_gbp(delta, currency, at::date)) filter (where delta > 0 and at >= date_trunc('month', now())), 0) as new_month,
           coalesce(-sum(public.to_gbp(delta, currency, at::date)) filter (where delta < 0 and at >= date_trunc('month', now())), 0) as lost_month
    from public.mrr_movements
  ), rev as (
    select r.*, public.to_gbp(r.net, r.currency, r.date) as gbp from public.revenue_entries r
  ), confirmed as (
    select stream, sum(gbp) as total, sum(gbp) filter (where date >= date_trunc('month', current_date)) as month, sum(gbp) filter (where date >= current_date - 29) as d30
    from rev where status in ('confirmed', 'paid') and kind = 'sale' group by stream
  ), l as (select * from public.leads)
  select jsonb_build_object(
    'generated_at', now(),
    'currency', 'GBP',
    'target', jsonb_build_object('mrr', p_target, 'deadline', p_deadline, 'days_left', greatest(p_deadline - current_date, 0),
      'active_mrr', (select active from mrr), 'gap', greatest(p_target - (select active from mrr), 0), 'progress_pct', round((select active from mrr) / nullif(p_target, 0) * 100, 1)),
    'mrr', (select jsonb_build_object('active', active, 'at_risk_past_due', at_risk, 'cancelling_at_period_end', cancelling, 'paying_subscriptions', customers) from mrr)
      || (select jsonb_build_object('new_30d', new_30d, 'lost_30d', lost_30d, 'new_this_month', new_month, 'lost_this_month', lost_month) from mv),
    'confirmed_revenue', (select coalesce(jsonb_object_agg(stream, jsonb_build_object('all_time', coalesce(total, 0), 'this_month', coalesce(month, 0), 'last_30d', coalesce(d30, 0))), '{}'::jsonb) from confirmed),
    'refunds_and_chargebacks', (select jsonb_build_object('refunds_all_time', coalesce(-sum(gbp) filter (where kind = 'refund'), 0), 'chargebacks_all_time', coalesce(-sum(gbp) filter (where kind in ('chargeback', 'chargeback_reversed')), 0),
      'last_30d', coalesce(-sum(gbp) filter (where kind <> 'sale' and date >= current_date - 29), 0)) from rev),
    'pending_not_counted', jsonb_build_object(
      'expected_ledger', (select coalesce(sum(gbp), 0) from rev where status = 'expected'),
      'affiliate_expected', (select coalesce(sum(gbp), 0) from rev where status = 'expected' and stream = 'affiliate'),
      'affiliate_reported_by_networks', (select coalesce(jsonb_object_agg(currency, s), '{}'::jsonb) from (select currency, sum(revenue) s from public.affiliate_conversions group by currency) c)),
    'unconverted_entries', (select count(*) from rev where gbp is null),
    'pipeline_forecast_not_revenue', (select jsonb_build_object(
      'open_one_off', coalesce(sum(estimated_value) filter (where value_basis = 'one_off'), 0),
      'open_monthly', coalesce(sum(estimated_value) filter (where value_basis = 'monthly'), 0),
      'open_without_value', count(*) filter (where estimated_value is null)) from l where stage in ('enquiry', 'qualified', 'proposal')),
    'leads', jsonb_build_object(
      'by_stage', (select coalesce(jsonb_object_agg(stage, n), '{}'::jsonb) from (select stage, count(*) n from l group by stage) s),
      'new_30d', (select count(*) from l where created_at >= now() - interval '30 days' and stage <> 'prospect'),
      'qualified_30d', (select count(*) from l where qualified_at >= now() - interval '30 days'),
      'follow_ups_due', (select count(*) from l where follow_up_on <= current_date and stage not in ('won', 'lost')),
      'lost_reasons', (select coalesce(jsonb_object_agg(lost_reason, n), '{}'::jsonb) from (select lost_reason, count(*) n from l where stage = 'lost' group by lost_reason) r)),
    'conversion', (select jsonb_build_object(
      'enquiry_to_qualified_pct', round(100.0 * count(*) filter (where qualified_at is not null) / nullif(count(*) filter (where stage <> 'prospect'), 0), 1),
      'qualified_to_won_pct', round(100.0 * count(*) filter (where stage = 'won') / nullif(count(*) filter (where qualified_at is not null), 0), 1)) from l),
    'newsletter', jsonb_build_object(
      'active', (select count(*) from public.newsletter_subscribers where status = 'active'),
      'confirmed_30d', (select count(*) from public.newsletter_subscribers where status = 'active' and confirmed_at >= now() - interval '30 days'),
      'left_30d', (select count(*) from public.newsletter_subscribers where status in ('unsubscribed', 'bounced', 'complained') and coalesce(status_changed_at, unsubscribed_at) >= now() - interval '30 days'),
      'by_source_30d', (select coalesce(jsonb_object_agg(source, n), '{}'::jsonb) from (select coalesce(source, 'unknown') source, count(*) n from public.newsletter_subscribers where status = 'active' and confirmed_at >= now() - interval '30 days' group by 1) s)),
    'search_console', case when exists (select 1 from public.gsc_daily where date >= current_date - 30)
      then (select jsonb_build_object('clicks_28d', sum(clicks), 'impressions_28d', sum(impressions), 'latest_date', max(date)) from public.gsc_daily where date >= current_date - 30)
      else jsonb_build_object('unavailable', 'No Search Console data: the GOOGLE_SERVICE_ACCOUNT_JSON GitHub secret is not set (docs/OWNER-ACTIONS.md)') end
  );
$$;

-- ---------- Ops token scopes ----------
alter table public.ops_tokens drop constraint if exists ops_tokens_scopes_check;
alter table public.ops_tokens add constraint ops_tokens_scopes_check check (scopes <@ array['read:metrics', 'read:enquiries', 'write:enquiries', 'write:revenue', 'write:conversions', 'run:newsletter-test', 'run:deploy',
  'read:crm', 'write:crm', 'read:billing', 'write:billing', 'write:affiliates', 'write:sponsorship', 'write:ads']::text[]);

insert into public.flags (key, enabled, note) values
  ('service_billing', false, 'Take payment for accepted service agreements. Needs approved terms, STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET first.')
on conflict (key) do nothing;

do $$
declare f text;
begin
  foreach f in array array['contact_suppressed(text)', 'outreach_status(uuid)', 'capture_lead(jsonb)', 'erase_lead(uuid)', 'send_agreement(uuid, integer)', 'get_agreement(uuid)', 'accept_agreement(uuid, text, text, jsonb)',
    'set_agreement_checkout(uuid, text)', 'upsert_subscription(jsonb)', 'mark_subscription_payment(text, boolean)', 'claim_stripe_event(text, text, boolean)', 'finish_stripe_event(text, boolean, text)',
    'record_stripe_revenue(text, text, text, numeric, text, date, boolean)', 'record_stripe_adjustment(text[], text, text, numeric, date)', 'complete_one_off(uuid, boolean)', 'is_our_payment(text[])', 'commercial_dashboard(numeric, date)',
    'guard_outbound()', 'log_stage_change()', 'log_mrr()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
revoke all on public.v_leads from anon, authenticated;
