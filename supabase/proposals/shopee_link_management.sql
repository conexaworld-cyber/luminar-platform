-- TEST-ONLY, after shopee_link_history.sql. Do not install on hosted databases.
-- User-authored labels and favorites do not extend the history retention window.
alter table luminar_shopee_internal.link_history
  add column label text check (label is null or (
    pg_catalog.char_length(label) between 1 and 80
    and label=pg_catalog.btrim(label) and label !~ '[[:cntrl:]]'
  )),
  add column is_favorite boolean not null default false;

-- The original list RPC remains unchanged. This list exposes only organization
-- metadata and uses the same owner-scoped index and bounded history.
create function public.list_managed_shopee_links(
  p_workspace uuid,p_actor uuid,p_session uuid,p_limit integer,
  p_before_at timestamptz,p_before_id uuid,p_shop_id text,p_item_id text,
  p_favorites_only boolean,p_query text
) returns table(id uuid,shop_id text,item_id text,short_link text,created_at timestamptz,label text,is_favorite boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not luminar_shopee_internal.history_access(p_workspace,p_actor,p_session) then
    raise exception using errcode='42501',message='History access denied';
  end if;
  if p_limit is null or p_limit not between 1 and 51 or (p_before_at is null)<>(p_before_id is null)
    or p_favorites_only is null
    or (p_shop_id is not null and p_shop_id !~ '^[1-9][0-9]{0,29}$')
    or (p_item_id is not null and p_item_id !~ '^[1-9][0-9]{0,29}$')
    or (p_query is not null and (pg_catalog.char_length(p_query) not between 1 and 80
      or p_query<>pg_catalog.btrim(p_query) or p_query ~ '[[:cntrl:]]')) then
    raise exception using errcode='22023',message='Invalid history filter';
  end if;
  return query select h.id,h.shop_id,h.item_id,h.short_link,h.created_at,h.label,h.is_favorite
    from luminar_shopee_internal.link_history h
    where h.workspace_id=p_workspace and h.owner_user_id=p_actor
      and h.created_at>pg_catalog.now()-interval '24 hours'
      and (p_before_id is null or (h.created_at,h.id)<(p_before_at,p_before_id))
      and (p_shop_id is null or h.shop_id=p_shop_id)
      and (p_item_id is null or h.item_id=p_item_id)
      and (not p_favorites_only or h.is_favorite)
      and (p_query is null or pg_catalog.strpos(pg_catalog.lower(coalesce(h.label,'')),pg_catalog.lower(p_query))>0)
    order by h.created_at desc,h.id desc limit p_limit;
end;
$$;
revoke all on function public.list_managed_shopee_links(uuid,uuid,uuid,integer,timestamptz,uuid,text,text,boolean,text) from public, anon, authenticated, service_role;
grant execute on function public.list_managed_shopee_links(uuid,uuid,uuid,integer,timestamptz,uuid,text,text,boolean,text) to service_role;

-- Only organization metadata is mutable. Explicit desired state, never a
-- toggle. For updates, missing, expired or foreign records are indistinguishable.
-- Deletion removes the Luminar record, not the provider-generated URL.
create function public.manage_shopee_link_history(
  p_workspace uuid,p_actor uuid,p_session uuid,p_id uuid,p_action text,
  p_set_label boolean,p_label text,p_favorite boolean
) returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if not luminar_shopee_internal.history_access(p_workspace,p_actor,p_session) then
    raise exception using errcode='42501',message='History access denied';
  end if;
  if p_id is null or p_action is null or p_action not in ('update','delete') or p_set_label is null
    or (not p_set_label and p_label is not null)
    or (p_action='update' and not p_set_label and p_favorite is null)
    or (p_action='delete' and (p_set_label or p_label is not null or p_favorite is not null))
    or (p_label is not null and (pg_catalog.char_length(p_label) not between 1 and 80
      or p_label<>pg_catalog.btrim(p_label) or p_label ~ '[[:cntrl:]]')) then
    raise exception using errcode='22023',message='Invalid history change';
  end if;
  -- Same per-account write order as enrollment/history. Recheck authorization
  -- after locking the current identity, workspace, membership and legal rows.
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
  if p_action='delete' then
    -- Also permit explicit erasure of a known own expired record; no disclosure.
    delete from luminar_shopee_internal.link_history h
      where h.workspace_id=p_workspace and h.owner_user_id=p_actor and h.id=p_id;
    return found;
  end if;
  update luminar_shopee_internal.link_history h
    set label=case when p_set_label then p_label else h.label end,
        is_favorite=coalesce(p_favorite,h.is_favorite)
    where h.workspace_id=p_workspace and h.owner_user_id=p_actor and h.id=p_id
      and h.created_at>pg_catalog.now()-interval '24 hours';
  return found;
end;
$$;
revoke all on function public.manage_shopee_link_history(uuid,uuid,uuid,uuid,text,boolean,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.manage_shopee_link_history(uuid,uuid,uuid,uuid,text,boolean,text,boolean) to service_role;
