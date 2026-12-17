-- Hub entitlements and credit reservations.
-- Neutral infrastructure only: no plans, prices, credits or hub access are granted.

create table public.workspace_hub_entitlements (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  hub_key text not null check (hub_key in ('seller', 'affiliate')),
  status text not null default 'inactive' check (status in ('inactive', 'active', 'suspended', 'expired')),
  plan_code text,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (workspace_id, hub_key),
  constraint workspace_hub_entitlement_period check (ends_at is null or starts_at is null or ends_at > starts_at),
  constraint workspace_hub_entitlement_plan_code check (plan_code is null or pg_catalog.char_length(pg_catalog.btrim(plan_code)) between 1 and 64)
);

create table public.workspace_hub_credit_accounts (
  workspace_id uuid not null,
  hub_key text not null,
  balance_credits bigint not null default 0 check (balance_credits >= 0),
  reserved_credits bigint not null default 0 check (reserved_credits >= 0 and reserved_credits <= balance_credits),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (workspace_id, hub_key),
  foreign key (workspace_id, hub_key)
    references public.workspace_hub_entitlements(workspace_id, hub_key) on delete cascade
);

create table public.workspace_hub_credit_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  hub_key text not null,
  amount_credits bigint not null check (amount_credits > 0),
  idempotency_key text not null check (pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 8 and 128),
  status text not null default 'reserved' check (status in ('reserved', 'captured', 'released')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default pg_catalog.now(),
  settled_at timestamptz,
  foreign key (workspace_id, hub_key)
    references public.workspace_hub_entitlements(workspace_id, hub_key) on delete cascade,
  unique (workspace_id, hub_key, idempotency_key),
  constraint workspace_hub_reservation_settled_at check (
    (status = 'reserved' and settled_at is null) or
    (status in ('captured', 'released') and settled_at is not null)
  )
);

create index workspace_hub_reservations_workspace_status_idx
  on public.workspace_hub_credit_reservations (workspace_id, hub_key, status, created_at desc);

create table public.workspace_hub_credit_ledger (
  id bigint generated always as identity primary key,
  workspace_id uuid not null,
  hub_key text not null,
  entry_type text not null check (entry_type in ('grant', 'adjustment', 'reserve', 'capture', 'release')),
  amount_credits bigint not null check (amount_credits <> 0),
  reservation_id uuid references public.workspace_hub_credit_reservations(id),
  idempotency_key text not null check (pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 8 and 160),
  metadata jsonb not null default '{}'::jsonb check (pg_catalog.jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default pg_catalog.now(),
  foreign key (workspace_id, hub_key)
    references public.workspace_hub_entitlements(workspace_id, hub_key) on delete cascade,
  unique (workspace_id, hub_key, idempotency_key),
  constraint workspace_hub_ledger_reservation_shape check (
    (entry_type in ('reserve', 'capture', 'release') and reservation_id is not null)
    or (entry_type in ('grant', 'adjustment') and reservation_id is null)
  )
);

create index workspace_hub_credit_ledger_workspace_idx
  on public.workspace_hub_credit_ledger (workspace_id, hub_key, created_at desc);

create trigger workspace_hub_entitlements_set_updated_at
before update on public.workspace_hub_entitlements
for each row execute function public.set_updated_at();
create trigger workspace_hub_credit_accounts_set_updated_at
before update on public.workspace_hub_credit_accounts
for each row execute function public.set_updated_at();

alter table public.workspace_hub_entitlements enable row level security;
alter table public.workspace_hub_credit_accounts enable row level security;
alter table public.workspace_hub_credit_reservations enable row level security;
alter table public.workspace_hub_credit_ledger enable row level security;

create policy workspace_hub_entitlements_select_member on public.workspace_hub_entitlements
  for select to authenticated using ((select public.is_current_user_active_workspace_member(workspace_id)));
create policy workspace_hub_credit_accounts_select_member on public.workspace_hub_credit_accounts
  for select to authenticated using ((select public.is_current_user_active_workspace_member(workspace_id)));
create policy workspace_hub_credit_reservations_select_member on public.workspace_hub_credit_reservations
  for select to authenticated using ((select public.is_current_user_active_workspace_member(workspace_id)));
create policy workspace_hub_credit_ledger_select_member on public.workspace_hub_credit_ledger
  for select to authenticated using ((select public.is_current_user_active_workspace_member(workspace_id)));

revoke all on table public.workspace_hub_entitlements from anon, public, authenticated;
revoke all on table public.workspace_hub_credit_accounts from anon, public, authenticated;
revoke all on table public.workspace_hub_credit_reservations from anon, public, authenticated;
revoke all on table public.workspace_hub_credit_ledger from anon, public, authenticated;
grant select on table public.workspace_hub_entitlements to authenticated;
grant select on table public.workspace_hub_credit_accounts to authenticated;
grant select on table public.workspace_hub_credit_reservations to authenticated;
grant select on table public.workspace_hub_credit_ledger to authenticated;
grant all on table public.workspace_hub_entitlements to service_role;
grant all on table public.workspace_hub_credit_accounts to service_role;
grant all on table public.workspace_hub_credit_reservations to service_role;
grant select, insert on table public.workspace_hub_credit_ledger to service_role;
grant usage, select on sequence public.workspace_hub_credit_ledger_id_seq to service_role;

create or replace function public.reserve_hub_credits(
  p_workspace_id uuid, p_hub_key text, p_amount_credits bigint, p_idempotency_key text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_member_role text;
  v_reservation public.workspace_hub_credit_reservations%rowtype;
  v_entitlement public.workspace_hub_entitlements%rowtype;
  v_account public.workspace_hub_credit_accounts%rowtype;
  v_terms_count integer := 0;
  v_privacy_count integer := 0;
  v_current_terms_count integer := 0;
  v_current_privacy_count integer := 0;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if p_workspace_id is null or p_hub_key is null or p_hub_key not in ('seller', 'affiliate')
     or p_amount_credits is null or p_amount_credits <= 0
     or p_idempotency_key is null
     or pg_catalog.char_length(pg_catalog.btrim(p_idempotency_key)) not between 8 and 128 then
    raise exception using errcode = '22023', message = 'Invalid credit reservation input';
  end if;
  if not exists (
    select 1 from auth.users as u
    where u.id = v_user_id and u.email_confirmed_at is not null
      and coalesce(u.is_anonymous, true) = false
  ) then
    raise exception using errcode = '42501', message = 'A confirmed account is required';
  end if;

  select wm.role into v_member_role
  from public.workspace_members as wm
  where wm.workspace_id = p_workspace_id and wm.user_id = v_user_id and wm.status = 'active'
  for update;
  if not found or v_member_role not in ('owner', 'admin', 'member') then
    raise exception using errcode = '42501', message = 'Active workspace permission is required';
  end if;

  select count(*) filter (where d.document_type = 'terms_of_use'),
         count(*) filter (where d.document_type = 'privacy_notice')
    into v_current_terms_count, v_current_privacy_count
  from public.legal_document_versions as d
  where d.status = 'published' and d.is_current = true;
  select count(*) filter (where d.document_type = 'terms_of_use' and a.action_type = 'accepted_terms'),
         count(*) filter (where d.document_type = 'privacy_notice' and a.action_type = 'acknowledged_privacy')
    into v_terms_count, v_privacy_count
  from public.legal_document_versions as d
  left join public.user_legal_acceptances as a
    on a.document_version_id = d.id and a.user_id = v_user_id
  where d.status = 'published' and d.is_current = true;
  if v_current_terms_count <> 1 or v_current_privacy_count <> 1
     or v_terms_count <> 1 or v_privacy_count <> 1 then
    raise exception using errcode = '42501', message = 'Current legal documents must be accepted';
  end if;

  select * into v_entitlement
  from public.workspace_hub_entitlements as e
  where e.workspace_id = p_workspace_id and e.hub_key = p_hub_key
  for update;
  if not found or v_entitlement.status <> 'active'
     or (v_entitlement.starts_at is not null and v_entitlement.starts_at > pg_catalog.now())
     or (v_entitlement.ends_at is not null and v_entitlement.ends_at <= pg_catalog.now())
     or v_entitlement.plan_code is null then
    raise exception using errcode = '42501', message = 'Hub entitlement is not active';
  end if;

  select * into v_reservation
  from public.workspace_hub_credit_reservations as r
  where r.workspace_id = p_workspace_id and r.hub_key = p_hub_key
    and r.idempotency_key = p_idempotency_key
  for update;
  if found then
    if v_reservation.amount_credits <> p_amount_credits or v_reservation.created_by <> v_user_id then
      raise exception using errcode = '22023', message = 'Idempotency key was already used with different input';
    end if;
    return v_reservation.id;
  end if;

  select * into v_account
  from public.workspace_hub_credit_accounts as a
  where a.workspace_id = p_workspace_id and a.hub_key = p_hub_key
  for update;
  if not found or v_account.balance_credits - v_account.reserved_credits < p_amount_credits then
    raise exception using errcode = 'P0001', message = 'Insufficient hub credits';
  end if;

  insert into public.workspace_hub_credit_reservations (
    workspace_id, hub_key, amount_credits, idempotency_key, created_by
  ) values (p_workspace_id, p_hub_key, p_amount_credits, p_idempotency_key, v_user_id)
  returning * into v_reservation;
  update public.workspace_hub_credit_accounts
  set reserved_credits = reserved_credits + p_amount_credits
  where workspace_id = p_workspace_id and hub_key = p_hub_key;
  insert into public.workspace_hub_credit_ledger (
    workspace_id, hub_key, entry_type, amount_credits, reservation_id, idempotency_key
  ) values (
    p_workspace_id, p_hub_key, 'reserve', p_amount_credits, v_reservation.id,
    'reserve:' || v_reservation.id::text
  );
  return v_reservation.id;
end;
$$;

create or replace function public.settle_hub_credit_reservation(p_reservation_id uuid, p_action text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reservation public.workspace_hub_credit_reservations%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if p_reservation_id is null or p_action is null or p_action not in ('capture', 'release') then
    raise exception using errcode = '22023', message = 'Invalid reservation settlement input';
  end if;
  select * into v_reservation
  from public.workspace_hub_credit_reservations as r
  where r.id = p_reservation_id for update;
  if not found or not exists (
    select 1 from public.workspace_members as wm
    where wm.workspace_id = v_reservation.workspace_id and wm.user_id = v_user_id
      and wm.status = 'active' and wm.role in ('owner', 'admin', 'member')
  ) then
    raise exception using errcode = '42501', message = 'Active workspace permission is required';
  end if;
  if v_reservation.status = p_action || 'd' then
    return v_reservation.status;
  end if;
  if v_reservation.status <> 'reserved' then
    raise exception using errcode = '22023', message = 'Reservation is already settled';
  end if;
  if p_action = 'capture' then
    update public.workspace_hub_credit_accounts
    set balance_credits = balance_credits - v_reservation.amount_credits,
        reserved_credits = reserved_credits - v_reservation.amount_credits
    where workspace_id = v_reservation.workspace_id and hub_key = v_reservation.hub_key
      and balance_credits >= v_reservation.amount_credits
      and reserved_credits >= v_reservation.amount_credits;
  else
    update public.workspace_hub_credit_accounts
    set reserved_credits = reserved_credits - v_reservation.amount_credits
    where workspace_id = v_reservation.workspace_id and hub_key = v_reservation.hub_key
      and reserved_credits >= v_reservation.amount_credits;
  end if;
  if not found then
    raise exception using errcode = 'P0001', message = 'Credit account reservation invariant failed';
  end if;
  update public.workspace_hub_credit_reservations
  set status = p_action || 'd', settled_at = pg_catalog.now()
  where id = p_reservation_id;
  insert into public.workspace_hub_credit_ledger (
    workspace_id, hub_key, entry_type, amount_credits, reservation_id, idempotency_key
  ) values (
    v_reservation.workspace_id, v_reservation.hub_key, p_action,
    case when p_action = 'capture' then -v_reservation.amount_credits else v_reservation.amount_credits end,
    v_reservation.id, p_action || ':' || v_reservation.id::text
  );
  return p_action || 'd';
end;
$$;

revoke all on function public.reserve_hub_credits(uuid, text, bigint, text) from public, anon, service_role;
revoke all on function public.settle_hub_credit_reservation(uuid, text) from public, anon, service_role;
grant execute on function public.reserve_hub_credits(uuid, text, bigint, text) to authenticated;
grant execute on function public.settle_hub_credit_reservation(uuid, text) to authenticated;

comment on table public.workspace_hub_entitlements is 'Hub-specific workspace access. No entitlement is created or activated by this migration.';
comment on table public.workspace_hub_credit_accounts is 'Credit balances and reservations per workspace and hub; no starting balance is granted.';
comment on table public.workspace_hub_credit_ledger is 'Append-only audit trail for grants, adjustments and reservation settlement.';
comment on function public.reserve_hub_credits(uuid, text, bigint, text) is 'Atomically reserves credits for an active, legally accepted hub entitlement; amount must come from a server-side pricing policy.';
comment on function public.settle_hub_credit_reservation(uuid, text) is 'Idempotently captures or releases a reservation and updates balance and ledger in one transaction.';
