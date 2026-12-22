-- TEST-ONLY PROPOSAL. Not a migration; do not run on hosted Supabase.
-- Release requires retention review, Shopee storage rights and explicit migration approval.
create schema luminar_affiliate_internal;
revoke all on schema luminar_affiliate_internal from public, anon, authenticated, service_role;
grant usage on schema luminar_affiliate_internal to authenticated;

create table public.affiliate_favorites (
  workspace_id uuid not null,
  user_id uuid not null,
  marketplace_id text not null default 'shopee' check (marketplace_id = 'shopee'),
  shop_id text not null check (shop_id ~ '^[1-9][0-9]{0,29}$'),
  item_id text not null check (item_id ~ '^[1-9][0-9]{0,29}$'),
  slot smallint not null check (slot between 1 and 20),
  created_at timestamptz not null default pg_catalog.now(),
  primary key (workspace_id, user_id, marketplace_id, shop_id, item_id),
  unique (workspace_id, user_id, slot),
  foreign key (workspace_id, user_id)
    references public.workspace_members(workspace_id, user_id) on delete restrict
);
comment on table public.affiliate_favorites is
  'Test-only proposal: personal favorites by workspace; no offer snapshots, links, payloads, credits or search terms. Membership removal lifecycle requires review.';

alter table public.affiliate_favorites enable row level security;
revoke all on table public.affiliate_favorites from public, anon, authenticated, service_role;
grant select on table public.affiliate_favorites to authenticated;

-- No user argument: resolve identity from the current token. Schema is never
-- exposed through PostgREST; only the checked policy/helper is executable.
create function luminar_affiliate_internal.can_access_favorites(p_workspace_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    join public.workspace_members wm on wm.user_id = u.id
    join public.workspace_hub_entitlements e on e.workspace_id = wm.workspace_id
    where u.id = auth.uid() and u.email_confirmed_at is not null
      and u.is_anonymous = false and wm.workspace_id = p_workspace_id
      and wm.status = 'active' and wm.role in ('owner','admin','member')
      and e.hub_key = 'affiliate' and e.status = 'active'
      and e.plan_code is not null
      and (e.starts_at is null or e.starts_at <= pg_catalog.now())
      and (e.ends_at is null or e.ends_at > pg_catalog.now())
  ) and 2 = (
    select pg_catalog.count(*) from public.legal_document_versions d
    join public.user_legal_acceptances a on a.document_version_id = d.id
    where a.user_id = auth.uid() and d.status = 'published' and d.is_current
      and ((d.document_type = 'terms_of_use' and a.action_type = 'accepted_terms')
        or (d.document_type = 'privacy_notice' and a.action_type = 'acknowledged_privacy'))
  );
$$;
revoke all on function luminar_affiliate_internal.can_access_favorites(uuid) from public, anon, authenticated, service_role;
grant execute on function luminar_affiliate_internal.can_access_favorites(uuid) to authenticated;

create policy affiliate_favorites_select_self on public.affiliate_favorites
for select to authenticated using (
  user_id = (select auth.uid())
  and luminar_affiliate_internal.can_access_favorites(workspace_id)
);

-- A user's desired saved state, not a toggle (safe repeated requests).
-- Account/member locks serialize writes for the same user and prevent removal
-- or suspension during the transaction. The unique bounded slots are also a
-- database-level invariant, even under concurrent transactions.
create function luminar_affiliate_internal.set_favorite(
  p_workspace_id uuid, p_shop_id text, p_item_id text, p_saved boolean
) returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_slot smallint;
begin
  if v_user_id is null or p_workspace_id is null then
    raise exception using errcode = '42501', message = 'Favorite access denied';
  end if;
  if p_saved is null or p_shop_id is null or p_item_id is null
     or p_shop_id !~ '^[1-9][0-9]{0,29}$' or p_item_id !~ '^[1-9][0-9]{0,29}$' then
    raise exception using errcode = '22023', message = 'Invalid favorite identity';
  end if;

  -- Fail early before locking rows belonging to workspaces the caller cannot access.
  if not luminar_affiliate_internal.can_access_favorites(p_workspace_id) then
    raise exception using errcode = '42501', message = 'Favorite access denied';
  end if;
  perform 1 from auth.users u where u.id = v_user_id for update;
  perform 1 from public.workspace_members wm
    where wm.user_id = v_user_id and wm.workspace_id = p_workspace_id for update;
  perform 1 from public.workspace_hub_entitlements e
    where e.workspace_id = p_workspace_id and e.hub_key = 'affiliate' for share;
  perform 1 from public.legal_document_versions d
    where d.status = 'published' and d.is_current order by d.document_type for share;
  perform 1 from public.user_legal_acceptances a
    join public.legal_document_versions d on d.id = a.document_version_id
    where a.user_id = v_user_id and d.is_current and d.status = 'published'
    order by d.document_type for share of a;

  if not luminar_affiliate_internal.can_access_favorites(p_workspace_id) then
    raise exception using errcode = '42501', message = 'Favorite access denied';
  end if;

  if not p_saved then
    delete from public.affiliate_favorites f
    where f.workspace_id = p_workspace_id and f.user_id = v_user_id
      and f.marketplace_id = 'shopee' and f.shop_id = p_shop_id and f.item_id = p_item_id;
    return false;
  end if;

  if exists (select 1 from public.affiliate_favorites f
    where f.workspace_id = p_workspace_id and f.user_id = v_user_id
      and f.marketplace_id = 'shopee' and f.shop_id = p_shop_id and f.item_id = p_item_id) then
    return true;
  end if;

  select min(s.slot)::smallint into v_slot from pg_catalog.generate_series(1,20) as s(slot)
  where not exists (select 1 from public.affiliate_favorites f
    where f.workspace_id = p_workspace_id and f.user_id = v_user_id and f.slot = s.slot);
  if v_slot is null then
    raise exception using errcode = '22023', message = 'Favorite limit reached';
  end if;

  insert into public.affiliate_favorites(workspace_id,user_id,shop_id,item_id,slot)
  values(p_workspace_id,v_user_id,p_shop_id,p_item_id,v_slot);
  return true;
end;
$$;
revoke all on function luminar_affiliate_internal.set_favorite(uuid,text,text,boolean) from public, anon, authenticated, service_role;
grant execute on function luminar_affiliate_internal.set_favorite(uuid,text,text,boolean) to authenticated;

-- Public RPC is INVOKER only; the restricted inner function owns all checks.
create function public.set_shopee_affiliate_favorite(
  p_workspace_id uuid, p_shop_id text, p_item_id text, p_saved boolean
) returns boolean language sql security invoker set search_path = ''
as $$
  select luminar_affiliate_internal.set_favorite(p_workspace_id,p_shop_id,p_item_id,p_saved);
$$;
revoke all on function public.set_shopee_affiliate_favorite(uuid,text,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_shopee_affiliate_favorite(uuid,text,text,boolean) to authenticated;
