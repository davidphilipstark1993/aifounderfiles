-- Down for 006. Run ONLY to roll back, and only after exporting anything you need: this drops the
-- enquiries, sponsors, deals, orders and lead_magnets tables and the subscriber preference columns.
-- It refuses to run while any subscriber is 'pending' or 'complained' (the old status check can't hold them):
-- decide what those rows should be first.
do $$
begin
  if exists (select 1 from public.newsletter_subscribers where status in ('pending', 'complained')) then
    raise exception 'down/006: pending or complained subscribers exist; resolve them before rolling back';
  end if;
end $$;

drop trigger if exists deals_to_revenue on public.sponsorship_deals;
drop function if exists public.deal_to_revenue();
drop trigger if exists orders_to_revenue on public.orders;
drop function if exists public.order_to_revenue();
alter table if exists public.sponsors drop constraint if exists sponsors_deal_fk;
drop table if exists public.sponsorship_deals;
drop table if exists public.sponsors;
drop table if exists public.enquiries;
drop table if exists public.orders;
drop table if exists public.lead_magnets;
drop function if exists public.apply_suppressions(text[], text);
drop function if exists public.public_metrics();
drop index if exists public.affiliate_conversions_report_uidx;
drop index if exists public.newsletter_subscribers_confirm_token_uidx;
delete from public.flags where key in ('double_opt_in', 'sponsor_metrics');

alter table public.newsletter_subscribers drop constraint if exists newsletter_subscribers_status_check;
alter table public.newsletter_subscribers add constraint newsletter_subscribers_status_check
  check (status in ('active', 'unsubscribed', 'bounced', 'suppressed'));
alter table public.newsletter_subscribers
  drop column if exists confirm_token_hash,
  drop column if exists confirm_expires_at,
  drop column if exists confirmed_at,
  drop column if exists prefs,
  drop column if exists prefs_updated_at,
  drop column if exists status_changed_at;
