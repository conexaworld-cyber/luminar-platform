-- Workspace- and hub-scoped integer credit wallets.
-- All mutations are performed by narrow transactional functions. Plan limits,
-- grant quantities and operation costs are supplied by trusted configuration.

create table public.hub_credit_wallets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  hub_id text not null check (hub_id in ('seller', 'affiliate')),
  available_credits bigint not null default 0 check (available_credits >= 0),
  reserved_credits bigint not null default 0 check (reserved_credits >= 0),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint hub_credit_wallets_workspace_hub_unique unique (workspace_id, hub_id),
  constraint hub_credit_wallets_id_workspace_hub_unique unique (id, workspace_id, hub_id)
);

create table public.hub_operation_credit_costs (
  hub_id text not null check (hub_id in ('seller', 'affiliate')),
  operation_key text not null check (operation_key ~ '^[a-z][a-z0-9_.:-]{1,79}
create table public.credit_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  hub_id text not null check (hub_id in ('seller', 'affiliate')),
  wallet_id uuid not null,
  operation_key text not null check (operation_key ~ '^[a-z][a-z0-9_.:-]{1,79}$'),
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,169}$'),
  reserved_credits bigint not null check (reserved_credits > 0),
  consumed_credits bigint not null default 0 check (consumed_credits >= 0 and consumed_credits <= reserved_credits),
  quantity integer not null default 1 check (quantity between 1 and 10000),
  status text not null default 'reserved' check (status in ('reserved', 'captured', 'released')),
  actor_user_id uuid references auth.users (id) on delete set null,
  source_ref uuid,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  completed_at timestamptz,
  constraint credit_reservations_wallet_fk
    foreign key (wallet_id, workspace_id, hub_id)
    references public.hub_credit_wallets (id, workspace_id, hub_id)
    on delete restrict,
  constraint credit_reservations_workspace_idempotency_unique
    unique (workspace_id, hub_id, idempotency_key),
  constraint credit_reservations_id_workspace_hub_unique
    unique (id, workspace_id, hub_id),
  constraint credit_reservations_state_valid check (
    (status = 'reserved' and completed_at is null and consumed_credits = 0)
    or (status = 'captured' and completed_at is not null)
    or (status = 'released' and completed_at is not null and consumed_credits = 0)
  )
);

create index credit_reservations_workspace_status_created_idx
  on public.credit_reservations (workspace_id, hub_id, status, created_at desc);

create index credit_reservations_actor_created_idx
  on public.credit_reservations (actor_user_id, created_at);

create trigger credit_reservations_set_updated_at
before update on public.credit_reservations
for each row execute function public.set_updated_at();

create table public.usage_ledger (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  hub_id text not null check (hub_id in ('seller', 'affiliate')),
  wallet_id uuid not null,
  reservation_id uuid,
  event_type text not null check (event_type in ('grant', 'reserve', 'capture', 'release')),
  credit_delta bigint not null,
  available_delta bigint not null,
  reserved_delta bigint not null,
  available_after bigint not null check (available_after >= 0),
  reserved_after bigint not null check (reserved_after >= 0),
  quantity integer not null default 1 check (quantity between 1 and 10000),
  operation_key text not null check (operation_key ~ '^[a-z][a-z0-9_.:-]{1,79}$'),
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$'),
  actor_user_id uuid,
  source_ref uuid,
  created_at timestamptz not null default pg_catalog.now(),
  constraint usage_ledger_wallet_fk
    foreign key (wallet_id, workspace_id, hub_id)
    references public.hub_credit_wallets (id, workspace_id, hub_id)
    on delete restrict,
  constraint usage_ledger_reservation_fk
    foreign key (reservation_id, workspace_id, hub_id)
    references public.credit_reservations (id, workspace_id, hub_id)
    on delete restrict,
  constraint usage_ledger_workspace_idempotency_unique
    unique (workspace_id, hub_id, idempotency_key),
  constraint usage_ledger_credit_delta_matches_balances
    check (credit_delta = available_delta + reserved_delta),
  constraint usage_ledger_reservation_consistency check (
    (event_type = 'grant' and reservation_id is null)
    or (event_type in ('reserve', 'capture', 'release') and reservation_id is not null)
  )
);

create index usage_ledger_workspace_created_idx
  on public.usage_ledger (workspace_id, hub_id, created_at desc);

create index usage_ledger_reservation_created_idx
  on public.usage_ledger (reservation_id, created_at);

create or replace function public.reject_usage_ledger_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'usage_ledger is append-only';
end;
$$;

revoke all on function public.reject_usage_ledger_mutation() from public, anon, authenticated, service_role;

create trigger usage_ledger_reject_row_mutations
before update or delete on public.usage_ledger
for each row execute function public.reject_usage_ledger_mutation();

create trigger usage_ledger_reject_truncate
before truncate on public.usage_ledger
for each statement execute function public.reject_usage_ledger_mutation();

alter table public.hub_credit_wallets enable row level security;
alter table public.hub_operation_credit_costs enable row level security;
alter table public.credit_reservations enable row level security;
alter table public.usage_ledger enable row level security;

create policy hub_credit_wallets_select_active_workspace_member
  on public.hub_credit_wallets
  for select to authenticated
  using (
    exists (
      select 1 from public.workspace_members as wm
      where wm.workspace_id = hub_credit_wallets.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy credit_reservations_select_active_workspace_member
  on public.credit_reservations
  for select to authenticated
  using (
    exists (
      select 1 from public.workspace_members as wm
      where wm.workspace_id = credit_reservations.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy usage_ledger_select_active_workspace_member
  on public.usage_ledger
  for select to authenticated
  using (
    exists (
      select 1 from public.workspace_members as wm
      where wm.workspace_id = usage_ledger.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

-- Browser roles have no direct table access. All writes go through RPCs.
revoke all on table public.hub_credit_wallets from public, anon, authenticated, service_role;
revoke all on table public.hub_operation_credit_costs from public, anon, authenticated, service_role;
revoke all on table public.credit_reservations from public, anon, authenticated, service_role;
revoke all on table public.usage_ledger from public, anon, authenticated, service_role;

-- The trusted backend can inspect records, but cannot bypass the RPC lifecycle.
grant select on table public.hub_credit_wallets to service_role;
grant select, insert, update on table public.hub_operation_credit_costs to service_role;
grant select on table public.credit_reservations to service_role;
grant select on table public.usage_ledger to service_role;

create or replace function public.get_hub_credit_balance(
  p_workspace_id uuid,
  p_hub_id text
)
returns table (
  available_credits bigint,
  reserved_credits bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null
     or p_workspace_id is null
     or p_hub_id is null
     or p_hub_id not in ('seller', 'affiliate') then
    return;
  end if;

  perform 1
  from public.workspace_members as wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = v_user_id
    and wm.status = 'active'
  for share;

  if not found then
    return;
  end if;

  return query
  select
    coalesce(w.available_credits, 0)::bigint,
    coalesce(w.reserved_credits, 0)::bigint
  from (select 1) as seed
  left join public.hub_credit_wallets as w
    on w.workspace_id = p_workspace_id
   and w.hub_id = p_hub_id;
end;
$$;

revoke all on function public.get_hub_credit_balance(uuid, text) from public, anon, service_role;
grant execute on function public.get_hub_credit_balance(uuid, text) to authenticated;

create or replace function public.grant_hub_credits(
  p_workspace_id uuid,
  p_hub_id text,
  p_credits bigint,
  p_operation_key text,
  p_idempotency_key text,
  p_quantity integer default 1,
  p_source_ref uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet_id uuid;
  v_available_after bigint;
  v_reserved_after bigint;
  v_existing_id uuid;
  v_existing_event text;
  v_existing_delta bigint;
  v_existing_operation text;
  v_existing_quantity integer;
  v_existing_source uuid;
  v_ledger_id uuid;
  v_event_key text := p_idempotency_key || ':grant';
begin
  if p_workspace_id is null
     or p_hub_id is null
     or p_hub_id not in ('seller', 'affiliate')
     or p_credits is null
     or p_credits < 1
     or p_credits > 1000000000000
     or p_operation_key is null
     or p_operation_key !~ '^[a-z][a-z0-9_.:-]{1,79}$'
     or p_idempotency_key is null
     or p_idempotency_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,169}$'
     or p_quantity is null
     or p_quantity not between 1 and 10000 then
    raise exception using errcode = '22023', message = 'Invalid credit grant parameters';
  end if;

  -- A matching retry remains idempotent even after entitlement expiry.
  select l.id, l.event_type, l.credit_delta, l.operation_key, l.quantity, l.source_ref
    into v_existing_id, v_existing_event, v_existing_delta, v_existing_operation, v_existing_quantity, v_existing_source
  from public.usage_ledger as l
  where l.workspace_id = p_workspace_id
    and l.hub_id = p_hub_id
    and l.idempotency_key = v_event_key;

  if found then
    if v_existing_event = 'grant'
       and v_existing_delta = p_credits
       and v_existing_operation = p_operation_key
       and v_existing_quantity = p_quantity
       and v_existing_source is not distinct from p_source_ref then
      return v_existing_id;
    end if;
    raise exception using errcode = '22023', message = 'Idempotency key was already used with different credit parameters';
  end if;

  perform 1
  from public.hub_entitlements as e
  where e.workspace_id = p_workspace_id
    and e.hub_id = p_hub_id
    and e.status in ('trialing', 'active', 'grace')
    and e.effective_from <= pg_catalog.now()
    and (e.effective_until is null or e.effective_until > pg_catalog.now())
  for share;

  if not found then
    raise exception using errcode = '42501', message = 'Active hub entitlement is required';
  end if;

  insert into public.hub_credit_wallets (workspace_id, hub_id)
  values (p_workspace_id, p_hub_id)
  on conflict (workspace_id, hub_id) do nothing;

  select w.id
    into v_wallet_id
  from public.hub_credit_wallets as w
  where w.workspace_id = p_workspace_id
    and w.hub_id = p_hub_id
  for update;

  -- Wallet row lock serializes grants sharing an idempotency key.
  select l.id, l.event_type, l.credit_delta, l.operation_key, l.quantity, l.source_ref
    into v_existing_id, v_existing_event, v_existing_delta, v_existing_operation, v_existing_quantity, v_existing_source
  from public.usage_ledger as l
  where l.workspace_id = p_workspace_id
    and l.hub_id = p_hub_id
    and l.idempotency_key = v_event_key;

  if found then
    if v_existing_event = 'grant'
       and v_existing_delta = p_credits
       and v_existing_operation = p_operation_key
       and v_existing_quantity = p_quantity
       and v_existing_source is not distinct from p_source_ref then
      return v_existing_id;
    end if;
    raise exception using errcode = '22023', message = 'Idempotency key was already used with different credit parameters';
  end if;

  update public.hub_credit_wallets as w
  set available_credits = w.available_credits + p_credits
  where w.id = v_wallet_id
  returning w.available_credits, w.reserved_credits
    into v_available_after, v_reserved_after;

  insert into public.usage_ledger (
    workspace_id, hub_id, wallet_id, reservation_id, event_type,
    credit_delta, available_delta, reserved_delta, available_after, reserved_after,
    quantity, operation_key, idempotency_key, actor_user_id, source_ref
  ) values (
    p_workspace_id, p_hub_id, v_wallet_id, null, 'grant',
    p_credits, p_credits, 0, v_available_after, v_reserved_after,
    p_quantity, p_operation_key, v_event_key, null, p_source_ref
  )
  returning id into v_ledger_id;

  return v_ledger_id;
end;
$$;

revoke all on function public.grant_hub_credits(uuid, text, bigint, text, text, integer, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.grant_hub_credits(uuid, text, bigint, text, text, integer, uuid)
  to service_role;

create or replace function public.reserve_hub_credits(
  p_workspace_id uuid,
  p_hub_id text,
  p_operation_key text,
  p_idempotency_key text,
  p_quantity integer default 1,
  p_source_ref uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_existing_id uuid;
  v_existing_actor uuid;
  v_existing_status text;
  v_existing_operation text;
  v_existing_quantity integer;
  v_existing_source uuid;
  v_cost_per_unit bigint;
  v_calculated_credits numeric;
  v_credits bigint;
  v_wallet_id uuid;
  v_available bigint;
  v_reserved bigint;
  v_available_after bigint;
  v_reserved_after bigint;
  v_reservation_id uuid;
  v_ledger_id uuid;
  v_event_key text := p_idempotency_key || ':reserve';
begin
  if v_user_id is null
     or p_workspace_id is null
     or p_hub_id is null
     or p_hub_id not in ('seller', 'affiliate')
     or p_operation_key is null
     or p_operation_key !~ '^[a-z][a-z0-9_.:-]{1,79}$'
     or p_idempotency_key is null
     or p_idempotency_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,169}$'
     or p_quantity is null
     or p_quantity not between 1 and 10000 then
    raise exception using errcode = '22023', message = 'Invalid credit reservation parameters';
  end if;

  select wm.role into v_role
  from public.workspace_members as wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = v_user_id
    and wm.status = 'active'
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Active workspace membership is required';
  end if;
  if v_role = 'analyst' then
    raise exception using errcode = '42501', message = 'Read-only workspace role cannot reserve credits';
  end if;

  -- Retry keeps its original reserved cost, even if prices change.
  select r.id, r.actor_user_id, r.status, r.operation_key, r.quantity, r.source_ref
    into v_existing_id, v_existing_actor, v_existing_status, v_existing_operation, v_existing_quantity, v_existing_source
  from public.credit_reservations as r
  where r.workspace_id = p_workspace_id
    and r.hub_id = p_hub_id
    and r.idempotency_key = p_idempotency_key;

  if found then
    if v_existing_status <> 'reserved' then
      raise exception using errcode = '22023', message = 'Credit reservation was already settled';
    end if;
    if v_existing_actor is distinct from v_user_id and v_role not in ('owner', 'admin') then
      raise exception using errcode = '42501', message = 'Credit reservation belongs to another workspace member';
    end if;
    if v_existing_operation = p_operation_key
       and v_existing_quantity = p_quantity
       and v_existing_source is not distinct from p_source_ref then
      return v_existing_id;
    end if;
    raise exception using errcode = '22023', message = 'Idempotency key was already used with different reservation parameters';
  end if;

  if not public.has_active_hub_entitlement(p_workspace_id, p_hub_id) then
    raise exception using errcode = '42501', message = 'Active hub entitlement is required';
  end if;

  -- Trusted server-managed operation catalog is the sole source of cost.
  select c.credits_per_unit
    into v_cost_per_unit
  from public.hub_operation_credit_costs as c
  where c.hub_id = p_hub_id
    and c.operation_key = p_operation_key
    and c.status = 'active'
    and c.effective_from <= pg_catalog.now()
    and (c.effective_until is null or c.effective_until > pg_catalog.now())
  for share;

  if not found then
    raise exception using errcode = 'P0002', message = 'Operation credit cost is not configured';
  end if;

  v_calculated_credits := v_cost_per_unit::numeric * p_quantity::numeric;
  if v_calculated_credits < 1 or v_calculated_credits > 1000000000000 then
    raise exception using errcode = '22023', message = 'Calculated credit cost exceeds supported limit';
  end if;
  v_credits := v_calculated_credits::bigint;

  insert into public.hub_credit_wallets (workspace_id, hub_id)
  values (p_workspace_id, p_hub_id)
  on conflict (workspace_id, hub_id) do nothing;

  select w.id, w.available_credits, w.reserved_credits
    into v_wallet_id, v_available, v_reserved
  from public.hub_credit_wallets as w
  where w.workspace_id = p_workspace_id
    and w.hub_id = p_hub_id
  for update;

  -- Recheck under wallet lock to serialize concurrent requests.
  select r.id, r.actor_user_id, r.status, r.operation_key, r.quantity, r.source_ref
    into v_existing_id, v_existing_actor, v_existing_status, v_existing_operation, v_existing_quantity, v_existing_source
  from public.credit_reservations as r
  where r.workspace_id = p_workspace_id
    and r.hub_id = p_hub_id
    and r.idempotency_key = p_idempotency_key;

  if found then
    if v_existing_status <> 'reserved' then
      raise exception using errcode = '22023', message = 'Credit reservation was already settled';
    end if;
    if v_existing_actor is distinct from v_user_id and v_role not in ('owner', 'admin') then
      raise exception using errcode = '42501', message = 'Credit reservation belongs to another workspace member';
    end if;
    if v_existing_operation = p_operation_key
       and v_existing_quantity = p_quantity
       and v_existing_source is not distinct from p_source_ref then
      return v_existing_id;
    end if;
    raise exception using errcode = '22023', message = 'Idempotency key was already used with different reservation parameters';
  end if;

  if v_available < v_credits then
    raise exception using errcode = 'P0001', message = 'Insufficient credits';
  end if;

  update public.hub_credit_wallets as w
  set available_credits = w.available_credits - v_credits,
      reserved_credits = w.reserved_credits + v_credits
  where w.id = v_wallet_id
  returning w.available_credits, w.reserved_credits
    into v_available_after, v_reserved_after;

  insert into public.credit_reservations (
    workspace_id, hub_id, wallet_id, operation_key, idempotency_key,
    reserved_credits, quantity, actor_user_id, source_ref
  ) values (
    p_workspace_id, p_hub_id, v_wallet_id, p_operation_key, p_idempotency_key,
    v_credits, p_quantity, v_user_id, p_source_ref
  )
  returning id into v_reservation_id;

  insert into public.usage_ledger (
    workspace_id, hub_id, wallet_id, reservation_id, event_type,
    credit_delta, available_delta, reserved_delta, available_after, reserved_after,
    quantity, operation_key, idempotency_key, actor_user_id, source_ref
  ) values (
    p_workspace_id, p_hub_id, v_wallet_id, v_reservation_id, 'reserve',
    0, -v_credits, v_credits, v_available_after, v_reserved_after,
    p_quantity, p_operation_key, v_event_key, v_user_id, p_source_ref
  )
  returning id into v_ledger_id;

  return v_reservation_id;
end;
$$;

revoke all on function public.reserve_hub_credits(uuid, text, text, text, integer, uuid)
  from public, anon, service_role;
grant execute on function public.reserve_hub_credits(uuid, text, text, text, integer, uuid)
  to authenticated;

create or replace function public.settle_hub_credit_reservation(
  p_workspace_id uuid,
  p_hub_id text,
  p_reservation_id uuid,
  p_outcome text,
  p_consumed_credits bigint default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_service boolean := coalesce((select auth.jwt() ->> 'role'), '') = 'service_role';
  v_role text;
  v_reservation public.credit_reservations%rowtype;
  v_wallet_id uuid;
  v_available bigint;
  v_reserved bigint;
  v_available_delta bigint;
  v_reserved_delta bigint;
  v_consumed bigint;
  v_available_after bigint;
  v_reserved_after bigint;
  v_ledger_id uuid;
begin
  if p_workspace_id is null
     or p_hub_id is null
     or p_hub_id not in ('seller', 'affiliate')
     or p_reservation_id is null
     or p_outcome is null
     or p_outcome not in ('capture', 'release') then
    raise exception using errcode = '22023', message = 'Invalid credit settlement parameters';
  end if;

  if not v_is_service then
    if v_user_id is null then
      raise exception using errcode = '42501', message = 'Authenticated user is required';
    end if;

    select wm.role into v_role
    from public.workspace_members as wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = v_user_id
      and wm.status = 'active'
    for update;

    if not found then
      raise exception using errcode = '42501', message = 'Active workspace membership is required';
    end if;
    if v_role = 'analyst' then
      raise exception using errcode = '42501', message = 'Read-only workspace role cannot settle credits';
    end if;
  end if;

  select r.* into v_reservation
  from public.credit_reservations as r
  where r.id = p_reservation_id
    and r.workspace_id = p_workspace_id
    and r.hub_id = p_hub_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Credit reservation not found';
  end if;

  if not v_is_service
     and v_reservation.actor_user_id is distinct from v_user_id
     and v_role not in ('owner', 'admin') then
    raise exception using errcode = '42501', message = 'Credit reservation belongs to another workspace member';
  end if;

  if p_outcome = 'capture' then
    v_consumed := coalesce(p_consumed_credits, v_reservation.reserved_credits);
    if v_consumed < 0 or v_consumed > v_reservation.reserved_credits then
      raise exception using errcode = '22023', message = 'Captured credits must not exceed the reservation';
    end if;
  else
    if coalesce(p_consumed_credits, 0) <> 0 then
      raise exception using errcode = '22023', message = 'Released reservations cannot have consumed credits';
    end if;
    v_consumed := 0;
  end if;

  if v_reservation.status <> 'reserved' then
    if v_reservation.status = 'captured'
       and p_outcome = 'capture'
       and v_reservation.consumed_credits = v_consumed then
      return v_reservation.id;
    end if;
    if v_reservation.status = 'released' and p_outcome = 'release' then
      return v_reservation.id;
    end if;
    raise exception using errcode = '22023', message = 'Credit reservation was already settled differently';
  end if;

  select w.id, w.available_credits, w.reserved_credits
    into v_wallet_id, v_available, v_reserved
  from public.hub_credit_wallets as w
  where w.workspace_id = p_workspace_id
    and w.hub_id = p_hub_id
  for update;

  if not found or v_wallet_id <> v_reservation.wallet_id then
    raise exception using errcode = 'P0002', message = 'Credit wallet not found';
  end if;

  v_reserved_delta := -v_reservation.reserved_credits;
  if p_outcome = 'capture' then
    v_available_delta := v_reservation.reserved_credits - v_consumed;
  else
    v_available_delta := v_reservation.reserved_credits;
  end if;

  update public.hub_credit_wallets as w
  set available_credits = w.available_credits + v_available_delta,
      reserved_credits = w.reserved_credits + v_reserved_delta
  where w.id = v_wallet_id
  returning w.available_credits, w.reserved_credits
    into v_available_after, v_reserved_after;

  update public.credit_reservations as r
  set status = case when p_outcome = 'capture' then 'captured' else 'released' end,
      consumed_credits = v_consumed,
      completed_at = pg_catalog.now()
  where r.id = v_reservation.id;

  insert into public.usage_ledger (
    workspace_id, hub_id, wallet_id, reservation_id, event_type,
    credit_delta, available_delta, reserved_delta, available_after, reserved_after,
    quantity, operation_key, idempotency_key, actor_user_id, source_ref
  ) values (
    p_workspace_id, p_hub_id, v_wallet_id, v_reservation.id, p_outcome,
    v_available_delta + v_reserved_delta, v_available_delta, v_reserved_delta,
    v_available_after, v_reserved_after,
    v_reservation.quantity, v_reservation.operation_key,
    v_reservation.idempotency_key || ':settle', v_user_id, v_reservation.source_ref
  )
  returning id into v_ledger_id;

  return v_reservation.id;
end;
$$;

revoke all on function public.settle_hub_credit_reservation(uuid, text, uuid, text, bigint)
  from public, anon, service_role;
grant execute on function public.settle_hub_credit_reservation(uuid, text, uuid, text, bigint)
  to authenticated, service_role;

comment on table public.hub_credit_wallets is
  'One integer-credit wallet per workspace and hub. Direct browser grants are intentionally absent.';
comment on table public.hub_operation_credit_costs is
  'Trusted per-hub operation pricing. Empty by default; browser roles cannot read or mutate costs.';
comment on table public.credit_reservations is
  'Mutable lifecycle for pre-authorized credit holds. Reservation creation and settlement use narrow transactional RPCs.';
comment on table public.usage_ledger is
  'Append-only integer-credit ledger. Every event records available/reserved deltas and resulting balances.';
comment on function public.get_hub_credit_balance(uuid, text) is
  'Returns the available/reserved integer balance only when auth.uid() has active workspace membership.';
comment on function public.reserve_hub_credits(uuid, text, text, text, integer, uuid) is
  'Atomically verifies membership, analyst restriction, hub entitlement and server-managed operation cost; records a unique reservation and append-only ledger event.';
comment on function public.settle_hub_credit_reservation(uuid, text, uuid, text, bigint) is
  'Atomically captures actual use or releases unused reserved credits. It does not re-check entitlement because access was validated at reservation time.';
comment on function public.grant_hub_credits(uuid, text, bigint, text, text, integer, uuid) is
  'Trusted service-role-only idempotent credit grant, recorded in the append-only ledger.';
),
  credits_per_unit bigint not null check (credits_per_unit between 1 and 1000000000),
  status text not null default 'active' check (status in ('active', 'inactive')),
  effective_from timestamptz not null default pg_catalog.now(),
  effective_until timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint hub_operation_credit_costs_pk primary key (hub_id, operation_key),
  constraint hub_operation_credit_costs_effective_window check (
    effective_until is null or effective_until > effective_from
  )
);

create trigger hub_operation_credit_costs_set_updated_at
before update on public.hub_operation_credit_costs
for each row execute function public.set_updated_at();

create trigger hub_credit_wallets_set_updated_at
before update on public.hub_credit_wallets
for each row execute function public.set_updated_at();

create table public.credit_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  hub_id text not null check (hub_id in ('seller', 'affiliate')),
  wallet_id uuid not null,
  operation_key text not null check (operation_key ~ '^[a-z][a-z0-9_.:-]{1,79}$'),
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,169}$'),
  reserved_credits bigint not null check (reserved_credits > 0),
  consumed_credits bigint not null default 0 check (consumed_credits >= 0 and consumed_credits <= reserved_credits),
  quantity integer not null default 1 check (quantity between 1 and 10000),
  status text not null default 'reserved' check (status in ('reserved', 'captured', 'released')),
  actor_user_id uuid references auth.users (id) on delete set null,
  source_ref uuid,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  completed_at timestamptz,
  constraint credit_reservations_wallet_fk
    foreign key (wallet_id, workspace_id, hub_id)
    references public.hub_credit_wallets (id, workspace_id, hub_id)
    on delete restrict,
  constraint credit_reservations_workspace_idempotency_unique
    unique (workspace_id, hub_id, idempotency_key),
  constraint credit_reservations_id_workspace_hub_unique
    unique (id, workspace_id, hub_id),
  constraint credit_reservations_state_valid check (
    (status = 'reserved' and completed_at is null and consumed_credits = 0)
    or (status = 'captured' and completed_at is not null)
    or (status = 'released' and completed_at is not null and consumed_credits = 0)
  )
);

create index credit_reservations_workspace_status_created_idx
  on public.credit_reservations (workspace_id, hub_id, status, created_at desc);

create index credit_reservations_actor_created_idx
  on public.credit_reservations (actor_user_id, created_at);

create trigger credit_reservations_set_updated_at
before update on public.credit_reservations
for each row execute function public.set_updated_at();

create table public.usage_ledger (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  hub_id text not null check (hub_id in ('seller', 'affiliate')),
  wallet_id uuid not null,
  reservation_id uuid,
  event_type text not null check (event_type in ('grant', 'reserve', 'capture', 'release')),
  credit_delta bigint not null,
  available_delta bigint not null,
  reserved_delta bigint not null,
  available_after bigint not null check (available_after >= 0),
  reserved_after bigint not null check (reserved_after >= 0),
  quantity integer not null default 1 check (quantity between 1 and 10000),
  operation_key text not null check (operation_key ~ '^[a-z][a-z0-9_.:-]{1,79}$'),
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$'),
  actor_user_id uuid,
  source_ref uuid,
  created_at timestamptz not null default pg_catalog.now(),
  constraint usage_ledger_wallet_fk
    foreign key (wallet_id, workspace_id, hub_id)
    references public.hub_credit_wallets (id, workspace_id, hub_id)
    on delete restrict,
  constraint usage_ledger_reservation_fk
    foreign key (reservation_id, workspace_id, hub_id)
    references public.credit_reservations (id, workspace_id, hub_id)
    on delete restrict,
  constraint usage_ledger_workspace_idempotency_unique
    unique (workspace_id, hub_id, idempotency_key),
  constraint usage_ledger_credit_delta_matches_balances
    check (credit_delta = available_delta + reserved_delta),
  constraint usage_ledger_reservation_consistency check (
    (event_type = 'grant' and reservation_id is null)
    or (event_type in ('reserve', 'capture', 'release') and reservation_id is not null)
  )
);

create index usage_ledger_workspace_created_idx
  on public.usage_ledger (workspace_id, hub_id, created_at desc);

create index usage_ledger_reservation_created_idx
  on public.usage_ledger (reservation_id, created_at);

create or replace function public.reject_usage_ledger_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'usage_ledger is append-only';
end;
$$;

revoke all on function public.reject_usage_ledger_mutation() from public, anon, authenticated, service_role;

create trigger usage_ledger_reject_row_mutations
before update or delete on public.usage_ledger
for each row execute function public.reject_usage_ledger_mutation();

create trigger usage_ledger_reject_truncate
before truncate on public.usage_ledger
for each statement execute function public.reject_usage_ledger_mutation();

alter table public.hub_credit_wallets enable row level security;
alter table public.credit_reservations enable row level security;
alter table public.usage_ledger enable row level security;

create policy hub_credit_wallets_select_active_workspace_member
  on public.hub_credit_wallets
  for select to authenticated
  using (
    exists (
      select 1 from public.workspace_members as wm
      where wm.workspace_id = hub_credit_wallets.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy credit_reservations_select_active_workspace_member
  on public.credit_reservations
  for select to authenticated
  using (
    exists (
      select 1 from public.workspace_members as wm
      where wm.workspace_id = credit_reservations.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy usage_ledger_select_active_workspace_member
  on public.usage_ledger
  for select to authenticated
  using (
    exists (
      select 1 from public.workspace_members as wm
      where wm.workspace_id = usage_ledger.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

-- Browser roles have no direct table access. All writes go through RPCs.
revoke all on table public.hub_credit_wallets from public, anon, authenticated, service_role;
revoke all on table public.credit_reservations from public, anon, authenticated, service_role;
revoke all on table public.usage_ledger from public, anon, authenticated, service_role;

-- The trusted backend can inspect records, but cannot bypass the RPC lifecycle.
grant select on table public.hub_credit_wallets to service_role;
grant select on table public.credit_reservations to service_role;
grant select on table public.usage_ledger to service_role;

create or replace function public.get_hub_credit_balance(
  p_workspace_id uuid,
  p_hub_id text
)
returns table (
  available_credits bigint,
  reserved_credits bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null
     or p_workspace_id is null
     or p_hub_id is null
     or p_hub_id not in ('seller', 'affiliate') then
    return;
  end if;

  perform 1
  from public.workspace_members as wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = v_user_id
    and wm.status = 'active'
  for share;

  if not found then
    return;
  end if;

  return query
  select
    coalesce(w.available_credits, 0)::bigint,
    coalesce(w.reserved_credits, 0)::bigint
  from (select 1) as seed
  left join public.hub_credit_wallets as w
    on w.workspace_id = p_workspace_id
   and w.hub_id = p_hub_id;
end;
$$;

revoke all on function public.get_hub_credit_balance(uuid, text) from public, anon, service_role;
grant execute on function public.get_hub_credit_balance(uuid, text) to authenticated;

create or replace function public.grant_hub_credits(
  p_workspace_id uuid,
  p_hub_id text,
  p_credits bigint,
  p_operation_key text,
  p_idempotency_key text,
  p_quantity integer default 1,
  p_source_ref uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet_id uuid;
  v_available_after bigint;
  v_reserved_after bigint;
  v_existing_id uuid;
  v_existing_event text;
  v_existing_delta bigint;
  v_existing_operation text;
  v_existing_quantity integer;
  v_existing_source uuid;
  v_ledger_id uuid;
  v_event_key text := p_idempotency_key || ':grant';
begin
  if p_workspace_id is null
     or p_hub_id is null
     or p_hub_id not in ('seller', 'affiliate')
     or p_credits is null
     or p_credits < 1
     or p_credits > 1000000000000
     or p_operation_key is null
     or p_operation_key !~ '^[a-z][a-z0-9_.:-]{1,79}$'
     or p_idempotency_key is null
     or p_idempotency_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,169}$'
     or p_quantity is null
     or p_quantity not between 1 and 10000 then
    raise exception using errcode = '22023', message = 'Invalid credit grant parameters';
  end if;

  -- A matching retry remains idempotent even after entitlement expiry.
  select l.id, l.event_type, l.credit_delta, l.operation_key, l.quantity, l.source_ref
    into v_existing_id, v_existing_event, v_existing_delta, v_existing_operation, v_existing_quantity, v_existing_source
  from public.usage_ledger as l
  where l.workspace_id = p_workspace_id
    and l.hub_id = p_hub_id
    and l.idempotency_key = v_event_key;

  if found then
    if v_existing_event = 'grant'
       and v_existing_delta = p_credits
       and v_existing_operation = p_operation_key
       and v_existing_quantity = p_quantity
       and v_existing_source is not distinct from p_source_ref then
      return v_existing_id;
    end if;
    raise exception using errcode = '22023', message = 'Idempotency key was already used with different credit parameters';
  end if;

  perform 1
  from public.hub_entitlements as e
  where e.workspace_id = p_workspace_id
    and e.hub_id = p_hub_id
    and e.status in ('trialing', 'active', 'grace')
    and e.effective_from <= pg_catalog.now()
    and (e.effective_until is null or e.effective_until > pg_catalog.now())
  for share;

  if not found then
    raise exception using errcode = '42501', message = 'Active hub entitlement is required';
  end if;

  insert into public.hub_credit_wallets (workspace_id, hub_id)
  values (p_workspace_id, p_hub_id)
  on conflict (workspace_id, hub_id) do nothing;

  select w.id
    into v_wallet_id
  from public.hub_credit_wallets as w
  where w.workspace_id = p_workspace_id
    and w.hub_id = p_hub_id
  for update;

  -- Wallet row lock serializes grants sharing an idempotency key.
  select l.id, l.event_type, l.credit_delta, l.operation_key, l.quantity, l.source_ref
    into v_existing_id, v_existing_event, v_existing_delta, v_existing_operation, v_existing_quantity, v_existing_source
  from public.usage_ledger as l
  where l.workspace_id = p_workspace_id
    and l.hub_id = p_hub_id
    and l.idempotency_key = v_event_key;

  if found then
    if v_existing_event = 'grant'
       and v_existing_delta = p_credits
       and v_existing_operation = p_operation_key
       and v_existing_quantity = p_quantity
       and v_existing_source is not distinct from p_source_ref then
      return v_existing_id;
    end if;
    raise exception using errcode = '22023', message = 'Idempotency key was already used with different credit parameters';
  end if;

  update public.hub_credit_wallets as w
  set available_credits = w.available_credits + p_credits
  where w.id = v_wallet_id
  returning w.available_credits, w.reserved_credits
    into v_available_after, v_reserved_after;

  insert into public.usage_ledger (
    workspace_id, hub_id, wallet_id, reservation_id, event_type,
    credit_delta, available_delta, reserved_delta, available_after, reserved_after,
    quantity, operation_key, idempotency_key, actor_user_id, source_ref
  ) values (
    p_workspace_id, p_hub_id, v_wallet_id, null, 'grant',
    p_credits, p_credits, 0, v_available_after, v_reserved_after,
    p_quantity, p_operation_key, v_event_key, null, p_source_ref
  )
  returning id into v_ledger_id;

  return v_ledger_id;
end;
$$;

revoke all on function public.grant_hub_credits(uuid, text, bigint, text, text, integer, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.grant_hub_credits(uuid, text, bigint, text, text, integer, uuid)
  to service_role;

create or replace function public.reserve_hub_credits(
  p_workspace_id uuid,
  p_hub_id text,
  p_operation_key text,
  p_idempotency_key text,
  p_credits bigint,
  p_quantity integer default 1,
  p_source_ref uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_existing_id uuid;
  v_existing_actor uuid;
  v_existing_status text;
  v_existing_operation text;
  v_existing_credits bigint;
  v_existing_quantity integer;
  v_existing_source uuid;
  v_wallet_id uuid;
  v_available bigint;
  v_reserved bigint;
  v_available_after bigint;
  v_reserved_after bigint;
  v_reservation_id uuid;
  v_ledger_id uuid;
  v_event_key text := p_idempotency_key || ':reserve';
begin
  if v_user_id is null
     or p_workspace_id is null
     or p_hub_id is null
     or p_hub_id not in ('seller', 'affiliate')
     or p_operation_key is null
     or p_operation_key !~ '^[a-z][a-z0-9_.:-]{1,79}$'
     or p_idempotency_key is null
     or p_idempotency_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,169}$'
     or p_credits is null
     or p_credits < 1
     or p_credits > 1000000000000
     or p_quantity is null
     or p_quantity not between 1 and 10000 then
    raise exception using errcode = '22023', message = 'Invalid credit reservation parameters';
  end if;

  select wm.role into v_role
  from public.workspace_members as wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = v_user_id
    and wm.status = 'active'
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Active workspace membership is required';
  end if;
  if v_role = 'analyst' then
    raise exception using errcode = '42501', message = 'Read-only workspace role cannot reserve credits';
  end if;

  -- A retry must belong to the original actor unless made by an owner/admin.
  select r.id, r.actor_user_id, r.status, r.operation_key, r.reserved_credits, r.quantity, r.source_ref
    into v_existing_id, v_existing_actor, v_existing_status, v_existing_operation, v_existing_credits, v_existing_quantity, v_existing_source
  from public.credit_reservations as r
  where r.workspace_id = p_workspace_id
    and r.hub_id = p_hub_id
    and r.idempotency_key = p_idempotency_key;

  if found then
    if v_existing_status <> 'reserved' then
      raise exception using errcode = '22023', message = 'Credit reservation was already settled';
    end if;
    if v_existing_actor is distinct from v_user_id and v_role not in ('owner', 'admin') then
      raise exception using errcode = '42501', message = 'Credit reservation belongs to another workspace member';
    end if;
    if v_existing_operation = p_operation_key
       and v_existing_credits = p_credits
       and v_existing_quantity = p_quantity
       and v_existing_source is not distinct from p_source_ref then
      return v_existing_id;
    end if;
    raise exception using errcode = '22023', message = 'Idempotency key was already used with different credit parameters';
  end if;

  if not public.has_active_hub_entitlement(p_workspace_id, p_hub_id) then
    raise exception using errcode = '42501', message = 'Active hub entitlement is required';
  end if;

  insert into public.hub_credit_wallets (workspace_id, hub_id)
  values (p_workspace_id, p_hub_id)
  on conflict (workspace_id, hub_id) do nothing;

  select w.id, w.available_credits, w.reserved_credits
    into v_wallet_id, v_available, v_reserved
  from public.hub_credit_wallets as w
  where w.workspace_id = p_workspace_id
    and w.hub_id = p_hub_id
  for update;

  -- Recheck after the wallet lock to serialize concurrent retries.
  select r.id, r.actor_user_id, r.status, r.operation_key, r.reserved_credits, r.quantity, r.source_ref
    into v_existing_id, v_existing_actor, v_existing_status, v_existing_operation, v_existing_credits, v_existing_quantity, v_existing_source
  from public.credit_reservations as r
  where r.workspace_id = p_workspace_id
    and r.hub_id = p_hub_id
    and r.idempotency_key = p_idempotency_key;

  if found then
    if v_existing_status <> 'reserved' then
      raise exception using errcode = '22023', message = 'Credit reservation was already settled';
    end if;
    if v_existing_actor is distinct from v_user_id and v_role not in ('owner', 'admin') then
      raise exception using errcode = '42501', message = 'Credit reservation belongs to another workspace member';
    end if;
    if v_existing_operation = p_operation_key
       and v_existing_credits = p_credits
       and v_existing_quantity = p_quantity
       and v_existing_source is not distinct from p_source_ref then
      return v_existing_id;
    end if;
    raise exception using errcode = '22023', message = 'Idempotency key was already used with different credit parameters';
  end if;

  if v_available < p_credits then
    raise exception using errcode = 'P0001', message = 'Insufficient credits';
  end if;

  update public.hub_credit_wallets as w
  set available_credits = w.available_credits - p_credits,
      reserved_credits = w.reserved_credits + p_credits
  where w.id = v_wallet_id
  returning w.available_credits, w.reserved_credits
    into v_available_after, v_reserved_after;

  insert into public.credit_reservations (
    workspace_id, hub_id, wallet_id, operation_key, idempotency_key,
    reserved_credits, quantity, actor_user_id, source_ref
  ) values (
    p_workspace_id, p_hub_id, v_wallet_id, p_operation_key, p_idempotency_key,
    p_credits, p_quantity, v_user_id, p_source_ref
  )
  returning id into v_reservation_id;

  insert into public.usage_ledger (
    workspace_id, hub_id, wallet_id, reservation_id, event_type,
    credit_delta, available_delta, reserved_delta, available_after, reserved_after,
    quantity, operation_key, idempotency_key, actor_user_id, source_ref
  ) values (
    p_workspace_id, p_hub_id, v_wallet_id, v_reservation_id, 'reserve',
    0, -p_credits, p_credits, v_available_after, v_reserved_after,
    p_quantity, p_operation_key, v_event_key, v_user_id, p_source_ref
  )
  returning id into v_ledger_id;

  return v_reservation_id;
end;
$$;

revoke all on function public.reserve_hub_credits(uuid, text, text, text, bigint, integer, uuid)
  from public, anon, service_role;
grant execute on function public.reserve_hub_credits(uuid, text, text, text, bigint, integer, uuid)
  to authenticated;

create or replace function public.settle_hub_credit_reservation(
  p_workspace_id uuid,
  p_hub_id text,
  p_reservation_id uuid,
  p_outcome text,
  p_consumed_credits bigint default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_service boolean := coalesce((select auth.jwt() ->> 'role'), '') = 'service_role';
  v_role text;
  v_reservation public.credit_reservations%rowtype;
  v_wallet_id uuid;
  v_available bigint;
  v_reserved bigint;
  v_available_delta bigint;
  v_reserved_delta bigint;
  v_consumed bigint;
  v_available_after bigint;
  v_reserved_after bigint;
  v_ledger_id uuid;
begin
  if p_workspace_id is null
     or p_hub_id is null
     or p_hub_id not in ('seller', 'affiliate')
     or p_reservation_id is null
     or p_outcome is null
     or p_outcome not in ('capture', 'release') then
    raise exception using errcode = '22023', message = 'Invalid credit settlement parameters';
  end if;

  if not v_is_service then
    if v_user_id is null then
      raise exception using errcode = '42501', message = 'Authenticated user is required';
    end if;

    select wm.role into v_role
    from public.workspace_members as wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = v_user_id
      and wm.status = 'active'
    for update;

    if not found then
      raise exception using errcode = '42501', message = 'Active workspace membership is required';
    end if;
    if v_role = 'analyst' then
      raise exception using errcode = '42501', message = 'Read-only workspace role cannot settle credits';
    end if;
  end if;

  select r.* into v_reservation
  from public.credit_reservations as r
  where r.id = p_reservation_id
    and r.workspace_id = p_workspace_id
    and r.hub_id = p_hub_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Credit reservation not found';
  end if;

  if not v_is_service
     and v_reservation.actor_user_id is distinct from v_user_id
     and v_role not in ('owner', 'admin') then
    raise exception using errcode = '42501', message = 'Credit reservation belongs to another workspace member';
  end if;

  if p_outcome = 'capture' then
    v_consumed := coalesce(p_consumed_credits, v_reservation.reserved_credits);
    if v_consumed < 0 or v_consumed > v_reservation.reserved_credits then
      raise exception using errcode = '22023', message = 'Captured credits must not exceed the reservation';
    end if;
  else
    if coalesce(p_consumed_credits, 0) <> 0 then
      raise exception using errcode = '22023', message = 'Released reservations cannot have consumed credits';
    end if;
    v_consumed := 0;
  end if;

  if v_reservation.status <> 'reserved' then
    if v_reservation.status = 'captured'
       and p_outcome = 'capture'
       and v_reservation.consumed_credits = v_consumed then
      return v_reservation.id;
    end if;
    if v_reservation.status = 'released' and p_outcome = 'release' then
      return v_reservation.id;
    end if;
    raise exception using errcode = '22023', message = 'Credit reservation was already settled differently';
  end if;

  select w.id, w.available_credits, w.reserved_credits
    into v_wallet_id, v_available, v_reserved
  from public.hub_credit_wallets as w
  where w.workspace_id = p_workspace_id
    and w.hub_id = p_hub_id
  for update;

  if not found or v_wallet_id <> v_reservation.wallet_id then
    raise exception using errcode = 'P0002', message = 'Credit wallet not found';
  end if;

  v_reserved_delta := -v_reservation.reserved_credits;
  if p_outcome = 'capture' then
    v_available_delta := v_reservation.reserved_credits - v_consumed;
  else
    v_available_delta := v_reservation.reserved_credits;
  end if;

  update public.hub_credit_wallets as w
  set available_credits = w.available_credits + v_available_delta,
      reserved_credits = w.reserved_credits + v_reserved_delta
  where w.id = v_wallet_id
  returning w.available_credits, w.reserved_credits
    into v_available_after, v_reserved_after;

  update public.credit_reservations as r
  set status = case when p_outcome = 'capture' then 'captured' else 'released' end,
      consumed_credits = v_consumed,
      completed_at = pg_catalog.now()
  where r.id = v_reservation.id;

  insert into public.usage_ledger (
    workspace_id, hub_id, wallet_id, reservation_id, event_type,
    credit_delta, available_delta, reserved_delta, available_after, reserved_after,
    quantity, operation_key, idempotency_key, actor_user_id, source_ref
  ) values (
    p_workspace_id, p_hub_id, v_wallet_id, v_reservation.id, p_outcome,
    v_available_delta + v_reserved_delta, v_available_delta, v_reserved_delta,
    v_available_after, v_reserved_after,
    v_reservation.quantity, v_reservation.operation_key,
    v_reservation.idempotency_key || ':settle', v_user_id, v_reservation.source_ref
  )
  returning id into v_ledger_id;

  return v_reservation.id;
end;
$$;

revoke all on function public.settle_hub_credit_reservation(uuid, text, uuid, text, bigint)
  from public, anon, service_role;
grant execute on function public.settle_hub_credit_reservation(uuid, text, uuid, text, bigint)
  to authenticated, service_role;

comment on table public.hub_credit_wallets is
  'One integer-credit wallet per workspace and hub. Direct browser grants are intentionally absent.';
comment on table public.credit_reservations is
  'Mutable lifecycle for pre-authorized credit holds. Reservation creation and settlement use narrow transactional RPCs.';
comment on table public.usage_ledger is
  'Append-only integer-credit ledger. Every event records available/reserved deltas and resulting balances.';
comment on function public.get_hub_credit_balance(uuid, text) is
  'Returns the available/reserved integer balance only when auth.uid() has active workspace membership.';
comment on function public.reserve_hub_credits(uuid, text, text, text, bigint, integer, uuid) is
  'Atomically verifies membership, analyst restriction, hub entitlement and available credits; records a unique reservation and append-only ledger event.';
comment on function public.settle_hub_credit_reservation(uuid, text, uuid, text, bigint) is
  'Atomically captures actual use or releases unused reserved credits. It does not re-check entitlement because access was validated at reservation time.';
comment on function public.grant_hub_credits(uuid, text, bigint, text, text, integer, uuid) is
  'Trusted service-role-only idempotent credit grant, recorded in the append-only ledger.';
