-- Undo 008. DROPS leads, agreements, subscriptions, programmes, packages and summaries, with their data: back up first.
-- Refuses while the ledger holds entries only 008 understands, or live subscriptions exist.
do $$
begin
  if to_regclass('public.subscriptions') is not null then
    if exists (select 1 from public.subscriptions where livemode and status in ('active', 'past_due', 'trialing')) then raise exception 'down/008: live subscriptions exist'; end if;
    if exists (select 1 from public.revenue_entries where stream in ('service', 'subscription') or kind <> 'sale') then raise exception 'down/008: the ledger has service, subscription or refund entries'; end if;
  end if;
end $$;
drop view if exists public.v_leads;
drop function if exists public.commercial_dashboard(numeric, date);
drop function if exists public.to_gbp(numeric, text, date);
drop table if exists public.commercial_summaries, public.sponsorship_packages, public.affiliate_programmes, public.stripe_events, public.mrr_movements cascade;
drop table if exists public.subscriptions cascade;
drop table if exists public.service_agreements, public.contact_suppressions, public.lead_events, public.leads cascade;
drop function if exists public.contact_suppressed(text), public.outreach_status(uuid), public.capture_lead(jsonb), public.erase_lead(uuid), public.send_agreement(uuid, integer), public.get_agreement(uuid),
  public.accept_agreement(uuid, text, text, jsonb), public.set_agreement_checkout(uuid, text), public.upsert_subscription(jsonb), public.mark_subscription_payment(text, boolean),
  public.claim_stripe_event(text, text, boolean), public.finish_stripe_event(text, boolean, text), public.record_stripe_revenue(text, text, text, numeric, text, date, boolean),
  public.record_stripe_adjustment(text[], text, text, numeric, date), public.complete_one_off(uuid, boolean), public.is_our_payment(text[]), public.guard_outbound(), public.lead_stage_dates(), public.log_stage_change(),
  public.freeze_agreement(), public.log_mrr(), public.touch_updated_at() cascade;
alter table public.sponsorship_deals drop column if exists company, drop column if exists package_slug, drop column if exists report;
drop trigger if exists orders_to_revenue on public.orders;
alter table public.orders drop column if exists livemode;
create trigger orders_to_revenue after insert on public.orders for each row when (new.status = 'paid') execute function public.order_to_revenue();
alter table public.revenue_entries drop column if exists kind;
alter table public.revenue_entries drop constraint if exists revenue_entries_stream_check;
alter table public.revenue_entries add constraint revenue_entries_stream_check check (stream in ('affiliate', 'sponsorship', 'product', 'ads', 'other'));
update public.ops_tokens set revoked_at = coalesce(revoked_at, now()), scopes = array(select s from unnest(scopes) s where s = any (array['read:metrics', 'read:enquiries', 'write:enquiries', 'write:revenue', 'write:conversions', 'run:newsletter-test', 'run:deploy']))
 where not scopes <@ array['read:metrics', 'read:enquiries', 'write:enquiries', 'write:revenue', 'write:conversions', 'run:newsletter-test', 'run:deploy']::text[];
alter table public.ops_tokens drop constraint if exists ops_tokens_scopes_check;
alter table public.ops_tokens add constraint ops_tokens_scopes_check check (scopes <@ array['read:metrics', 'read:enquiries', 'write:enquiries', 'write:revenue', 'write:conversions', 'run:newsletter-test', 'run:deploy']::text[]);
delete from public.flags where key = 'service_billing';
