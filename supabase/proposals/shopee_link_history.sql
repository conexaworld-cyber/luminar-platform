-- TEST-ONLY: run after shopee_affiliate_enrollment.sql, never on hosted DB.
-- Retention and provider link storage authorization require separate approval.
create table luminar_shopee_internal.link_history (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  owner_user_id uuid not null,
  connection_id uuid not null,
  operation_id uuid not null,
  shop_id text not null check (shop_id ~ '^[1-9][0-9]{0,29}$'),
  item_id text not null check (item_id ~ '^[1-9][0-9]{0,29}$'),
  short_link text not null check (short_link ~ '^https://s[.]shopee[.]com[.]br/[A-Za-z0-9_-]{1,200}/?$'),
  created_at timestamptz not null default pg_catalog.now(),
  unique (workspace_id,operation_id,shop_id,item_id),
  foreign key (workspace_id,owner_user_id) references public.workspace_members(workspace_id,user_id) on delete cascade,
  foreign key (workspace_id,connection_id) references public.marketplace_connections(workspace_id,id) on delete cascade
);
create index link_history_owner_recent on luminar_shopee_internal.link_history(workspace_id,owner_user_id,created_at desc,id desc);
alter table luminar_shopee_internal.link_history enable row level security;
revoke all on luminar_shopee_internal.link_history from public, anon, authenticated, service_role;

-- Trusted RPC only. Validate original confirmed session and personal owner;
-- never rely on a client-selected user/workspace or the service key alone.
create function luminar_shopee_internal.history_access(p_workspace uuid,p_actor uuid,p_session uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt()->>'role','')='service_role'
    and exists (
      select 1 from auth.users u join auth.sessions s on s.user_id=u.id
      join public.workspaces w on w.created_by=u.id
      join public.workspace_members m on m.workspace_id=w.id and m.user_id=u.id
      join public.workspace_hub_entitlements e on e.workspace_id=w.id
      where u.id=p_actor and u.email_confirmed_at is not null and not u.is_anonymous
        and s.id=p_session and (s.not_after is null or s.not_after>pg_catalog.now())
        and w.id=p_workspace and w.workspace_type='personal'
        and m.role='owner' and m.status='active'
        and e.hub_key='affiliate' and e.status='active' and e.plan_code is not null
        and (e.starts_at is null or e.starts_at<=pg_catalog.now())
        and (e.ends_at is null or e.ends_at>pg_catalog.now())
    ) and 2=(
      select pg_catalog.count(distinct d.document_type)
      from public.legal_document_versions d join public.user_legal_acceptances a on a.document_version_id=d.id
      where a.user_id=p_actor and d.status='published' and d.is_current
        and ((d.document_type='terms_of_use' and a.action_type='accepted_terms')
          or (d.document_type='privacy_notice' and a.action_type='acknowledged_privacy'))
    );
$$;
revoke all on function luminar_shopee_internal.history_access(uuid,uuid,uuid) from public, anon, authenticated, service_role;

create function public.record_shopee_link_history(
  p_workspace uuid,p_actor uuid,p_session uuid,p_connection uuid,p_verified_at timestamptz,
  p_operation uuid,p_items jsonb
) returns integer language plpgsql security definer set search_path = ''
as $$
declare v_count integer;
begin
  if not luminar_shopee_internal.history_access(p_workspace,p_actor,p_session) then
    raise exception using errcode='42501',message='History access denied';
  end if;
  -- Same lock order as enrollment; no global lock and no provider I/O.
  perform 1 from auth.users u where u.id=p_actor for update;
  perform 1 from auth.sessions s where s.id=p_session and s.user_id=p_actor for share;
  perform 1 from public.workspaces w where w.id=p_workspace and w.created_by=p_actor for update;
  perform 1 from public.workspace_members m where m.workspace_id=p_workspace and m.user_id=p_actor for update;
  perform 1 from public.workspace_hub_entitlements e where e.workspace_id=p_workspace and e.hub_key='affiliate' for share;
  perform 1 from public.legal_document_versions d where d.is_current and d.status='published' order by d.document_type for share;
  perform 1 from public.user_legal_acceptances a join public.legal_document_versions d on d.id=a.document_version_id
    where a.user_id=p_actor and d.is_current and d.status='published' order by d.document_type for share of a;
  if not luminar_shopee_internal.history_access(p_workspace,p_actor,p_session) then
    raise exception using errcode='42501',message='History access denied';
  end if;
  perform 1 from luminar_shopee_internal.affiliate_bindings b
    join public.marketplace_connections c on c.workspace_id=b.workspace_id and c.id=b.connection_id
    join public.marketplace_connection_grants g on g.workspace_id=c.workspace_id and g.connection_id=c.id
    where b.workspace_id=p_workspace and b.owner_user_id=p_actor and b.connection_id=p_connection
      and b.verified_at=p_verified_at and c.last_validated_at=p_verified_at
      and c.external_account_ref=b.external_account_ref and c.connected_by_user_id=p_actor
      and c.marketplace_key='shopee' and c.status='active' and c.disconnected_at is null
      and g.hub_id='affiliate' and g.capability_key='affiliate.shopee.link.generate' and g.status='active'
    for share of b,c,g;
  if not found then raise exception using errcode='42501',message='History access denied'; end if;
  if p_operation is null or p_items is null or pg_catalog.jsonb_typeof(p_items)<>'array' then
    raise exception using errcode='22023',message='Invalid history items';
  end if;
  v_count:=pg_catalog.jsonb_array_length(p_items);
  if v_count not between 1 and 50 or exists (
    select 1 from pg_catalog.jsonb_array_elements(p_items) j where pg_catalog.jsonb_typeof(j)<>'object'
  ) then raise exception using errcode='22023',message='Invalid history items'; end if;
  if exists (
     select 1 from pg_catalog.jsonb_array_elements(p_items) j
     where pg_catalog.jsonb_typeof(j->'shopId') is distinct from 'string'
       or pg_catalog.jsonb_typeof(j->'itemId') is distinct from 'string'
       or pg_catalog.jsonb_typeof(j->'url') is distinct from 'string'
       or j - 'shopId' - 'itemId' - 'url' <> '{}'::jsonb
       or j->>'shopId' !~ '^[1-9][0-9]{0,29}$'
       or j->>'itemId' !~ '^[1-9][0-9]{0,29}$'
       or j->>'url' !~ '^https://s[.]shopee[.]com[.]br/[A-Za-z0-9_-]{1,200}/?$'
  ) or (select pg_catalog.count(distinct (j->>'shopId',j->>'itemId')) from pg_catalog.jsonb_array_elements(p_items) j)<>v_count then
    raise exception using errcode='22023',message='Invalid history items';
  end if;
  if exists(select 1 from luminar_shopee_internal.link_history h where h.workspace_id=p_workspace and h.operation_id=p_operation) then
    raise exception using errcode='23505',message='History operation already recorded';
  end if;
  delete from luminar_shopee_internal.link_history h where h.workspace_id=p_workspace and h.owner_user_id=p_actor
    and h.created_at<=pg_catalog.now()-interval '24 hours';
  insert into luminar_shopee_internal.link_history(workspace_id,owner_user_id,connection_id,operation_id,shop_id,item_id,short_link)
    select p_workspace,p_actor,p_connection,p_operation,j->>'shopId',j->>'itemId',j->>'url'
    from pg_catalog.jsonb_array_elements(p_items) j;
  -- Experimental disposable bound, not a commercial or approved retention plan.
  delete from luminar_shopee_internal.link_history h where h.id in (
    select old.id from luminar_shopee_internal.link_history old
    where old.workspace_id=p_workspace and old.owner_user_id=p_actor
    order by old.created_at desc,old.id desc offset 500
  );
  return v_count;
end;
$$;
revoke all on function public.record_shopee_link_history(uuid,uuid,uuid,uuid,timestamptz,uuid,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.record_shopee_link_history(uuid,uuid,uuid,uuid,timestamptz,uuid,jsonb) to service_role;

create function public.list_shopee_link_history(
  p_workspace uuid,p_actor uuid,p_session uuid,p_limit integer,p_before_at timestamptz,p_before_id uuid
) returns table(id uuid,shop_id text,item_id text,short_link text,created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not luminar_shopee_internal.history_access(p_workspace,p_actor,p_session) then
    raise exception using errcode='42501',message='History access denied';
  end if;
  if p_limit is null or p_limit not between 1 and 51 or (p_before_at is null)<>(p_before_id is null) then
    raise exception using errcode='22023',message='Invalid history page';
  end if;
  return query select h.id,h.shop_id,h.item_id,h.short_link,h.created_at
    from luminar_shopee_internal.link_history h
    where h.workspace_id=p_workspace and h.owner_user_id=p_actor
      and h.created_at>pg_catalog.now()-interval '24 hours'
      and (p_before_id is null or (h.created_at,h.id)<(p_before_at,p_before_id))
    order by h.created_at desc,h.id desc limit p_limit;
end;
$$;
revoke all on function public.list_shopee_link_history(uuid,uuid,uuid,integer,timestamptz,uuid) from public, anon, authenticated, service_role;
grant execute on function public.list_shopee_link_history(uuid,uuid,uuid,integer,timestamptz,uuid) to service_role;
