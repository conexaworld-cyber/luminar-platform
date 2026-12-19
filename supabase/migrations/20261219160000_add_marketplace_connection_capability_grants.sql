-- Effective hub entitlements and exact marketplace capability grants.
-- Subscription provider references remain in the unexposed private schema.
-- Plan prices, credit values and quotas are intentionally not assumed here.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table private.hub_subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  hub_id text not null check (hub_id in ('seller', 'affiliate')),
  provider text not null check (provider ~ '^[a-z][a-z0-9_-]{1,39}$'),
  provider_customer_ref text,
  provider_subscription_ref text not null,
  status text not null check (status in ('incomplete', 'trialing', 'active', 'past_due', 'canceled', 'expired')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint hub_subscriptions_customer_ref_length check (
    provider_customer_ref is null
    or pg_catalog.char_length(pg_catalog.btrim(provider_customer_ref)) between 1 and 200
  ),
  constraint hub_subscriptions_subscription_ref_length check (
    pg_catalog.char_length(pg_catalog.btrim(provider_subscription_ref)) between 1 and 200
  ),
  constraint hub_subscriptions_period_valid check (
    current_period_start is null
    or current_period_end is null
    or current_period_end > current_period_start
  ),
  constraint hub_subscriptions_provider_ref_unique unique (provider, provider_subscription_ref),
  constraint hub_subscriptions_id_workspace_hub_unique unique (id, workspace_id, hub_id),
  constraint hub_subscriptions_workspace_hub_fk
    foreign key (workspace_id, hub_id)
    references public.workspace_hub_entitlements (workspace_id, hub_key)
    on delete restrict
);

create index hub_subscriptions_workspace_hub_status_idx
  on private.hub_subscriptions (workspace_id, hub_id, status);

create trigger hub_subscriptions_set_updated_at
before update on private.hub_subscriptions
for each row execute function public.set_updated_at();

alter table private.hub_subscriptions enable row level security;
revoke all on table private.hub_subscriptions from public, anon, authenticated, service_role;
grant select, insert, update on table private.hub_subscriptions to service_role;

create table public.marketplace_connection_grants (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  connection_id uuid not null,
  hub_id text not null check (hub_id in ('seller', 'affiliate')),
  capability_key text not null check (capability_key ~ '^[a-z][a-z0-9_.:-]{1,99}$'),
  status text not null default 'active' check (status in ('active', 'revoked')),
  granted_at timestamptz not null default pg_catalog.now(),
  revoked_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint marketplace_connection_grants_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict,
  constraint marketplace_connection_grants_state_valid check (
    (status = 'active' and revoked_at is null)
    or (status = 'revoked' and revoked_at is not null)
  ),
  constraint marketplace_connection_grants_exact_unique
    unique (workspace_id, connection_id, hub_id, capability_key)
);

create index marketplace_connection_grants_capability_idx
  on public.marketplace_connection_grants (workspace_id, connection_id, hub_id, capability_key, status);

create trigger marketplace_connection_grants_set_updated_at
before update on public.marketplace_connection_grants
for each row execute function public.set_updated_at();

alter table public.marketplace_connection_grants enable row level security;

create policy marketplace_connection_grants_select_active_workspace_member
  on public.marketplace_connection_grants
  for select to authenticated
  using (
    exists (
      select 1 from public.workspace_members as wm
      where wm.workspace_id = marketplace_connection_grants.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

revoke all on table public.marketplace_connection_grants from public, anon, authenticated, service_role;
grant select, insert, update on table public.marketplace_connection_grants to service_role;

create or replace function public.has_active_hub_entitlement(
  p_workspace_id uuid,
  p_hub_id text
)
returns boolean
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
    return false;
  end if;

  perform 1
  from public.workspace_members as wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = v_user_id
    and wm.status = 'active'
  for share;

  if not found then
    return false;
  end if;

  perform 1
  from public.workspace_hub_entitlements as e
  where e.workspace_id = p_workspace_id
    and e.hub_key = p_hub_id
    and e.status = 'active'
    and (e.starts_at is null or e.starts_at <= pg_catalog.now())
    and (e.ends_at is null or e.ends_at > pg_catalog.now())
  for share;

  return found;
end;
$$;

revoke all on function public.has_active_hub_entitlement(uuid, text) from public, anon, service_role;
grant execute on function public.has_active_hub_entitlement(uuid, text) to authenticated;

create or replace function public.has_marketplace_connection_capability(
  p_workspace_id uuid,
  p_connection_id uuid,
  p_hub_id text,
  p_capability_key text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null
     or p_workspace_id is null
     or p_connection_id is null
     or p_hub_id is null
     or p_hub_id not in ('seller', 'affiliate')
     or p_capability_key is null
     or p_capability_key !~ '^[a-z][a-z0-9_.:-]{1,99}$' then
    return false;
  end if;

  if not public.has_active_hub_entitlement(p_workspace_id, p_hub_id) then
    return false;
  end if;

  perform 1
  from public.marketplace_connections as c
  where c.workspace_id = p_workspace_id
    and c.id = p_connection_id
    and c.status = 'active'
    and c.disconnected_at is null
  for share;

  if not found then
    return false;
  end if;

  perform 1
  from public.marketplace_connection_grants as g
  where g.workspace_id = p_workspace_id
    and g.connection_id = p_connection_id
    and g.hub_id = p_hub_id
    and g.capability_key = p_capability_key
    and g.status = 'active'
    and g.revoked_at is null
  for share;

  return found;
end;
$$;

revoke all on function public.has_marketplace_connection_capability(uuid, uuid, text, text)
  from public, anon, service_role;
grant execute on function public.has_marketplace_connection_capability(uuid, uuid, text, text)
  to authenticated;

create or replace function public.authorize_seller_catalog_write()
returns table (workspace_id uuid, member_role text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email_confirmed_at timestamptz;
  v_is_anonymous boolean;
  v_membership record;
  v_workspace_id uuid;
  v_role text;
  v_membership_count integer := 0;
  v_document record;
  v_document_count integer := 0;
  v_terms_count integer := 0;
  v_privacy_count integer := 0;
  v_terms_accepted boolean := false;
  v_privacy_acknowledged boolean := false;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  select u.email_confirmed_at, u.is_anonymous
    into v_email_confirmed_at, v_is_anonymous
  from auth.users as u
  where u.id = v_user_id
  -- FOR UPDATE conflicts with the FK KEY SHARE lock taken when a new
  -- workspace_members row is inserted for this user. This serializes the
  -- exactly-one-membership check against concurrent membership creation.
  for update;

  if not found or v_email_confirmed_at is null or coalesce(v_is_anonymous, true) then
    raise exception using errcode = '42501', message = 'A confirmed account is required';
  end if;

  -- Lock active membership rows until the transaction commits. A concurrent
  -- suspension, role change or deletion must wait for this write to finish.
  for v_membership in
    select wm.workspace_id, wm.role
    from public.workspace_members as wm
    where wm.user_id = v_user_id
      and wm.status = 'active'
    order by wm.workspace_id
    for update
  loop
    v_membership_count := v_membership_count + 1;
    v_workspace_id := v_membership.workspace_id;
    v_role := v_membership.role;
  end loop;

  if v_membership_count <> 1
     or v_role not in ('owner', 'admin', 'member', 'analyst') then
    raise exception using errcode = '42501', message = 'Exactly one active workspace membership is required';
  end if;

  if v_role = 'analyst' then
    raise exception using errcode = '42501', message = 'Read-only workspace role cannot write catalog products';
  end if;

  if not public.has_active_hub_entitlement(v_workspace_id, 'seller') then
    raise exception using errcode = '42501', message = 'Active Seller entitlement is required';
  end if;

  -- Lock the current published legal versions. A concurrent publication or
  -- retirement cannot invalidate the accepted versions midway through a write.
  for v_document in
    select d.id, d.document_type
    from public.legal_document_versions as d
    where d.status = 'published'
      and d.is_current = true
    order by d.document_type
    for share
  loop
    v_document_count := v_document_count + 1;
    if v_document.document_type = 'terms_of_use' then
      v_terms_count := v_terms_count + 1;
      select exists (
        select 1
        from public.user_legal_acceptances as a
        where a.user_id = v_user_id
          and a.document_version_id = v_document.id
          and a.action_type = 'accepted_terms'
      ) into v_terms_accepted;
    elsif v_document.document_type = 'privacy_notice' then
      v_privacy_count := v_privacy_count + 1;
      select exists (
        select 1
        from public.user_legal_acceptances as a
        where a.user_id = v_user_id
          and a.document_version_id = v_document.id
          and a.action_type = 'acknowledged_privacy'
      ) into v_privacy_acknowledged;
    end if;
  end loop;

  if v_document_count <> 2
     or v_terms_count <> 1
     or v_privacy_count <> 1
     or not v_terms_accepted
     or not v_privacy_acknowledged then
    raise exception using errcode = '42501', message = 'Current legal documents must be published and accepted';
  end if;

  return query select v_workspace_id, v_role;
end;
$$;

revoke all on function public.authorize_seller_catalog_write() from public, anon, authenticated, service_role;


revoke all on function public.authorize_seller_catalog_write() from public, anon, authenticated, service_role;

create or replace function public.authorize_seller_catalog_write_for_workspace(p_workspace_id uuid)
returns table (workspace_id uuid, member_role text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email_confirmed_at timestamptz;
  v_is_anonymous boolean;
  v_role text;
  v_document record;
  v_document_count integer := 0;
  v_terms_count integer := 0;
  v_privacy_count integer := 0;
  v_terms_accepted boolean := false;
  v_privacy_acknowledged boolean := false;
begin
  if v_user_id is null or p_workspace_id is null then
    raise exception using errcode = '42501', message = 'Authentication and workspace selection are required';
  end if;

  select u.email_confirmed_at, u.is_anonymous
    into v_email_confirmed_at, v_is_anonymous
  from auth.users as u
  where u.id = v_user_id
  for update;

  if not found or v_email_confirmed_at is null or coalesce(v_is_anonymous, true) then
    raise exception using errcode = '42501', message = 'A confirmed account is required';
  end if;

  select wm.role into v_role
  from public.workspace_members as wm
  where wm.user_id = v_user_id
    and wm.workspace_id = p_workspace_id
    and wm.status = 'active'
  for update;

  if not found or v_role not in ('owner', 'admin', 'member', 'analyst') then
    raise exception using errcode = '42501', message = 'Active membership in the selected workspace is required';
  end if;

  if v_role = 'analyst' then
    raise exception using errcode = '42501', message = 'Read-only workspace role cannot write catalog products';
  end if;

  if not public.has_active_hub_entitlement(p_workspace_id, 'seller') then
    raise exception using errcode = '42501', message = 'Active Seller entitlement is required';
  end if;

  for v_document in
    select d.id, d.document_type
    from public.legal_document_versions as d
    where d.status = 'published' and d.is_current = true
    order by d.document_type
    for share
  loop
    v_document_count := v_document_count + 1;
    if v_document.document_type = 'terms_of_use' then
      v_terms_count := v_terms_count + 1;
      select exists (
        select 1 from public.user_legal_acceptances as a
        where a.user_id = v_user_id
          and a.document_version_id = v_document.id
          and a.action_type = 'accepted_terms'
      ) into v_terms_accepted;
    elsif v_document.document_type = 'privacy_notice' then
      v_privacy_count := v_privacy_count + 1;
      select exists (
        select 1 from public.user_legal_acceptances as a
        where a.user_id = v_user_id
          and a.document_version_id = v_document.id
          and a.action_type = 'acknowledged_privacy'
      ) into v_privacy_acknowledged;
    end if;
  end loop;

  if v_document_count <> 2 or v_terms_count <> 1 or v_privacy_count <> 1
     or not v_terms_accepted or not v_privacy_acknowledged then
    raise exception using errcode = '42501', message = 'Current legal documents must be published and accepted';
  end if;

  return query select p_workspace_id, v_role;
end;
$$;

revoke all on function public.authorize_seller_catalog_write_for_workspace(uuid) from public, anon, authenticated, service_role;


revoke all on function public.authorize_seller_catalog_write_for_workspace(uuid) from public, anon, authenticated, service_role;

-- Keep the canonical entitlement and credit records non-destructive for service_role.
revoke all on table public.workspace_hub_entitlements from service_role;
grant select, insert, update on table public.workspace_hub_entitlements to service_role;
revoke all on table public.workspace_hub_credit_accounts from service_role;
grant select, insert, update on table public.workspace_hub_credit_accounts to service_role;
revoke all on table public.workspace_hub_credit_reservations from service_role;
grant select, insert, update on table public.workspace_hub_credit_reservations to service_role;

comment on table private.hub_subscriptions is
  'Private billing-provider subscription facts. Provider references are never exposed through the public Data API.';
comment on table public.workspace_hub_entitlements is
  'Canonical effective access projection, independent per workspace and hub. Authenticated members may read safe entitlement metadata; mutations are backend-only.';
comment on table public.marketplace_connection_grants is
  'Exact workspace, connection, hub and capability grants. No capability is inferred from connection status alone.';
comment on function public.has_active_hub_entitlement(uuid, text) is
  'Returns only a boolean for active membership and the canonical workspace_hub_entitlements projection; locks both rows during the transaction.';
comment on function public.has_marketplace_connection_capability(uuid, uuid, text, text) is
  'Returns only a boolean after checking membership, hub entitlement, active connection and exact non-revoked capability grant.';
