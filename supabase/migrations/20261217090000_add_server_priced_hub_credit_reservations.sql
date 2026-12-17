-- Resolve the action price in the database; clients must never choose the credit amount.
create table public.workspace_hub_action_prices (
  hub_key text not null check (hub_key in ('seller', 'affiliate')),
  action_key text not null check (action_key ~ '^[a-z][a-z0-9._-]{2,119}$'),
  version integer not null check (version > 0),
  credits_per_use bigint not null check (credits_per_use > 0),
  is_active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  primary key (hub_key, action_key, version),
  constraint workspace_hub_action_price_period check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create unique index workspace_hub_action_prices_one_active
  on public.workspace_hub_action_prices (hub_key, action_key)
  where is_active;

alter table public.workspace_hub_action_prices enable row level security;
revoke all on table public.workspace_hub_action_prices from anon, public, authenticated;
grant all on table public.workspace_hub_action_prices to service_role;

-- The amount-taking primitive is internal to trusted database functions.
revoke all on function public.reserve_hub_credits(uuid, text, bigint, text) from public, anon, authenticated, service_role;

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

comment on table public.workspace_hub_action_prices is
  'Versioned server-owned credit prices. No active prices are seeded by migrations.';
comment on column public.workspace_hub_action_prices.credits_per_use is
  'Positive credit cost resolved by action key inside the reservation transaction; never supplied by a client.';
comment on function public.reserve_hub_action_credits(uuid, text, text, text) is
  'Reserves credits using the active server-owned price for a hub action; clients cannot choose the amount. Missing or expired prices fail closed; costs are action-specific.';
