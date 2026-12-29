-- Undo 009. Refuses while subscriptions without an agreement are live: 008 alone can't tell whose they are.
do $$
begin
  if exists (select 1 from public.subscriptions where agreement_id is null and livemode and status in ('active', 'past_due', 'trialing')) then raise exception 'down/009: live payment-link subscriptions exist'; end if;
end $$;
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
revoke all on function public.upsert_subscription(jsonb) from public, anon, authenticated;
grant execute on function public.upsert_subscription(jsonb) to service_role;
alter table public.subscriptions drop column if exists service_slug;
