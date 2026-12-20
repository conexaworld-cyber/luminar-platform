-- Marketplace scope is part of every billable operation. Preserve ledger history.
-- Existing drafts remain disabled. Never turn a legacy price on automatically.
update public.workspace_hub_action_prices
set action_key = replace(action_key, 'affiliate.', 'affiliate.shopee.')
where hub_key = 'affiliate' and version = 1 and not is_active
  and action_key in ('affiliate.image.generate','affiliate.video.grok_lite.generate','affiliate.video.minimax.generate');

create or replace function public.reserve_hub_action_credits(
  p_workspace_id uuid,
  p_hub_key text,
  p_action_key text,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_price public.workspace_hub_action_prices%rowtype;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if p_hub_key is null or p_hub_key not in ('seller', 'affiliate')
     or p_action_key is null
     or p_action_key !~ '^[a-z][a-z0-9._-]{2,119}$' then
    raise exception using errcode = '22023', message = 'Invalid hub action pricing input';
  end if;

  if p_hub_key <> 'affiliate' or p_action_key not in (
    'affiliate.shopee.image.generate',
    'affiliate.shopee.video.grok_lite.generate',
    'affiliate.shopee.video.minimax.generate'
  ) then
    raise exception using errcode = '42501', message = 'Action does not consume credits';
  end if;

  select * into v_price
  from public.workspace_hub_action_prices as price
  where price.hub_key = p_hub_key
    and price.action_key = p_action_key
    and price.is_active = true
    and (price.starts_at is null or price.starts_at <= pg_catalog.now())
    and (price.ends_at is null or price.ends_at > pg_catalog.now())
  for share;

  if not found then
    raise exception using errcode = '42501', message = 'Hub action pricing is not active';
  end if;

  return public.reserve_hub_credits(
    p_workspace_id,
    p_hub_key,
    v_price.credits_per_use,
    p_idempotency_key
  );
end;
$$;

revoke all on function public.reserve_hub_action_credits(uuid, text, text, text) from public, anon, service_role;
grant execute on function public.reserve_hub_action_credits(uuid, text, text, text) to authenticated;

comment on function public.reserve_hub_action_credits(uuid,text,text,text) is
  'Only Shopee Affiliate image and video generation may reserve credits at an active price.';

create or replace function public.consume_hub_action_rate_limit(
  p_workspace_id uuid,
  p_hub_key text,
  p_action_key text,
  p_request_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_policy public.workspace_hub_action_rate_policies%rowtype;
  v_window_start timestamptz;
  v_existing public.workspace_hub_action_rate_attempts%rowtype;
  v_request_count integer;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if p_workspace_id is null or p_hub_key is null or p_hub_key not in ('seller', 'affiliate')
     or p_action_key is null
     or p_action_key !~ '^[a-z][a-z0-9._-]{2,119}$'
     or p_request_id is null then
    raise exception using errcode = '22023', message = 'Invalid hub action rate-limit input';
  end if;
  if not exists (
    select 1 from auth.users as u
    where u.id = v_user_id and u.email_confirmed_at is not null
      and coalesce(u.is_anonymous, true) = false
  ) then
    raise exception using errcode = '42501', message = 'A confirmed account is required';
  end if;
  if not exists (
    select 1 from public.workspace_members as wm
    where wm.workspace_id = p_workspace_id and wm.user_id = v_user_id
      and wm.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'Active workspace membership is required';
  end if;

  -- Garimpo used to rely on the wallet reservation to check the plan.
  if p_action_key = 'affiliate.shopee.garimpo.search' then
    perform 1 from public.workspace_hub_entitlements as e
    where e.workspace_id = p_workspace_id and e.hub_key = 'affiliate'
      and p_hub_key = 'affiliate' and e.status = 'active' and e.plan_code is not null
      and (e.starts_at is null or e.starts_at <= pg_catalog.now())
      and (e.ends_at is null or e.ends_at > pg_catalog.now())
    for share;
    if not found then
      raise exception using errcode = '42501', message = 'Hub entitlement is not active';
    end if;
  end if;

  select * into v_policy
  from public.workspace_hub_action_rate_policies as policy
  where policy.hub_key = p_hub_key
    and policy.action_key = p_action_key
    and policy.is_active = true
    and (policy.starts_at is null or policy.starts_at <= pg_catalog.now())
    and (policy.ends_at is null or policy.ends_at > pg_catalog.now())
  for share;

  if not found then
    raise exception using errcode = '42501', message = 'Hub action rate policy is not active';
  end if;

  v_window_start := pg_catalog.to_timestamp(
    (pg_catalog.floor(extract(epoch from pg_catalog.now()) / v_policy.window_seconds)
      * v_policy.window_seconds)::double precision
  );

  select * into v_existing
  from public.workspace_hub_action_rate_attempts as attempt
  where attempt.request_id = p_request_id
  for update;
  if found then
    if v_existing.workspace_id <> p_workspace_id
       or v_existing.hub_key <> p_hub_key
       or v_existing.action_key <> p_action_key
       or v_existing.user_id <> v_user_id
       or v_existing.window_start <> v_window_start then
      raise exception using errcode = '22023', message = 'Rate-limit request id was already used with different input';
    end if;
    return true;
  end if;

  insert into public.workspace_hub_action_rate_attempts (
    request_id, workspace_id, hub_key, action_key, user_id, window_start
  ) values (
    p_request_id, p_workspace_id, p_hub_key, p_action_key, v_user_id, v_window_start
  );

  insert into public.workspace_hub_action_rate_buckets (
    workspace_id, hub_key, action_key, user_id, window_start, request_count
  ) values (
    p_workspace_id, p_hub_key, p_action_key, v_user_id, v_window_start, 1
  )
  on conflict (workspace_id, hub_key, action_key, user_id, window_start)
  do update set
    request_count = public.workspace_hub_action_rate_buckets.request_count + 1,
    updated_at = pg_catalog.now()
  where public.workspace_hub_action_rate_buckets.request_count < v_policy.max_requests
  returning request_count into v_request_count;

  if not found then
    delete from public.workspace_hub_action_rate_attempts
    where request_id = p_request_id;
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.consume_hub_action_rate_limit(uuid, text, text, uuid)
  from public, anon, service_role;
grant execute on function public.consume_hub_action_rate_limit(uuid, text, text, uuid)
  to authenticated;

