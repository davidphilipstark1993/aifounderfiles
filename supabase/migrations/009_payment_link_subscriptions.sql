-- 009: subscriptions bought through a Stripe Payment Link (the AI Operations Retainer button), which have no agreement.
-- Needs 008. Idempotent.
alter table public.subscriptions add column if not exists service_slug text;

-- As in 008, but a subscription is also ours when the webhook has matched it to one of our services (service_slug).
-- Returns {known, status, previous, service}.
create or replace function public.upsert_subscription(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_agreement uuid := nullif(p ->> 'agreement_id', '')::uuid; v_service text := nullif(p ->> 'service_slug', ''); prev text;
begin
  select status, coalesce(agreement_id, v_agreement), coalesce(service_slug, v_service) into prev, v_agreement, v_service from public.subscriptions where provider_ref = p ->> 'provider_ref' for update;
  if prev is null then
    v_agreement := nullif(p ->> 'agreement_id', '')::uuid;
    v_service := nullif(p ->> 'service_slug', '');
    if v_agreement is not null then
      if not exists (select 1 from public.service_agreements where id = v_agreement) then return jsonb_build_object('known', false); end if;
    elsif v_service is null then
      return jsonb_build_object('known', false);
    end if;
  end if;
  insert into public.subscriptions (agreement_id, provider_ref, customer_ref, livemode, status, paused, monthly_amount, currency, current_period_end, cancel_at_period_end, started_at, ended_at, service_slug)
  values (v_agreement, p ->> 'provider_ref', p ->> 'customer_ref', (p ->> 'livemode')::boolean, p ->> 'status', coalesce((p ->> 'paused')::boolean, false), (p ->> 'monthly_amount')::numeric, p ->> 'currency',
          (p ->> 'current_period_end')::timestamptz, coalesce((p ->> 'cancel_at_period_end')::boolean, false), (p ->> 'started_at')::timestamptz, (p ->> 'ended_at')::timestamptz, v_service)
  on conflict (provider_ref) do update set customer_ref = excluded.customer_ref, status = excluded.status, paused = excluded.paused, monthly_amount = excluded.monthly_amount, currency = excluded.currency,
    current_period_end = excluded.current_period_end, cancel_at_period_end = excluded.cancel_at_period_end, started_at = excluded.started_at, ended_at = excluded.ended_at, service_slug = excluded.service_slug;
  if p ->> 'status' in ('active', 'trialing') then
    update public.service_agreements set status = 'active' where id = v_agreement and status = 'accepted';
    if (p ->> 'livemode')::boolean then update public.leads set stage = 'won' where id = (select lead_id from public.service_agreements where id = v_agreement) and stage <> 'won'; end if;
  elsif p ->> 'status' in ('canceled', 'incomplete_expired') then
    update public.service_agreements set status = 'ended' where id = v_agreement and status = 'active';
  end if;
  return jsonb_build_object('known', true, 'status', p ->> 'status', 'previous', prev, 'service', v_service);
end $$;
revoke all on function public.upsert_subscription(jsonb) from public, anon, authenticated;
grant execute on function public.upsert_subscription(jsonb) to service_role;
