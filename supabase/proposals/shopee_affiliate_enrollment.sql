-- TEST-ONLY PROPOSAL. Do not install on hosted Supabase. There is no
-- public enrollment route until an official identity/scope verifier exists.
-- A trusted backend must derive owner/session and provider account from verified
-- sources; neither the user's declared affiliate ID nor a successful search
-- proves account identity or permission to generate attributed links.
create schema luminar_shopee_internal;
revoke all on schema luminar_shopee_internal from public, anon, authenticated, service_role;
grant usage on schema luminar_shopee_internal to service_role;

create table luminar_shopee_internal.affiliate_bindings (
  workspace_id uuid primary key,
  connection_id uuid not null unique,
  owner_user_id uuid not null,
  external_account_ref text not null unique check (external_account_ref ~ '^affiliate:[A-Za-z0-9_-]{1,120}$'),
  app_fingerprint bytea not null unique check (pg_catalog.octet_length(app_fingerprint) = 32),
  verified_at timestamptz not null,
  foreign key (workspace_id, connection_id) references public.marketplace_connections(workspace_id,id) on delete restrict,
  foreign key (workspace_id, owner_user_id) references public.workspace_members(workspace_id,user_id) on delete restrict
);
alter table luminar_shopee_internal.affiliate_bindings enable row level security;
revoke all on table luminar_shopee_internal.affiliate_bindings from public, anon, authenticated, service_role;

create function luminar_shopee_internal.enroll_verified(
  p_workspace_id uuid, p_actor_id uuid, p_session_id uuid, p_affiliate_id text,
  p_app_id text, p_secret text, p_provider_verified_at timestamptz
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_connection_id uuid;
  v_external_ref text;
  v_document_count integer;
  v_accepted_count integer;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501', message='Trusted enrollment required';
  end if;
  if p_workspace_id is null or p_actor_id is null or p_session_id is null
    or p_affiliate_id is null or p_affiliate_id !~ '^[A-Za-z0-9_-]{1,120}$'
    or p_app_id is null or p_app_id !~ '^[A-Za-z0-9_-]{1,100}$'
    or p_secret is null or pg_catalog.char_length(p_secret) not between 8 and 512
    or p_secret collate "C" !~ '^[!-~]+
    or p_provider_verified_at is null
    or p_provider_verified_at > pg_catalog.now()
    or p_provider_verified_at < pg_catalog.now() - interval '5 minutes' then
    raise exception using errcode='22023', message='Invalid verified enrollment';
  end if;

  -- Session, actor and authorization still valid at the privileged write.
  perform 1 from auth.users u where u.id=p_actor_id and u.email_confirmed_at is not null
    and u.is_anonymous=false for update;
  if not found then raise exception using errcode='42501', message='Enrollment access denied'; end if;
  perform 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_actor_id
    and (s.not_after is null or s.not_after > pg_catalog.now()) for share;
  if not found then raise exception using errcode='42501', message='Enrollment access denied'; end if;
  perform 1 from public.workspaces w where w.id=p_workspace_id
    and w.created_by=p_actor_id and w.workspace_type='personal' for update;
  if not found then raise exception using errcode='42501', message='Enrollment access denied'; end if;
  perform 1 from public.workspace_members m where m.workspace_id=p_workspace_id
    and m.user_id=p_actor_id and m.status='active' and m.role='owner' for update;
  if not found then raise exception using errcode='42501', message='Enrollment access denied'; end if;
  perform 1 from public.workspace_hub_entitlements e where e.workspace_id=p_workspace_id
    and e.hub_key='affiliate' and e.status='active' and e.plan_code is not null
    and (e.starts_at is null or e.starts_at<=pg_catalog.now())
    and (e.ends_at is null or e.ends_at>pg_catalog.now()) for share;
  if not found then raise exception using errcode='42501', message='Enrollment access denied'; end if;
  perform 1 from public.legal_document_versions d where d.status='published'
    and d.is_current order by d.document_type for share;
  perform 1 from public.user_legal_acceptances a join public.legal_document_versions d
    on d.id=a.document_version_id where a.user_id=p_actor_id and d.status='published'
    and d.is_current order by d.document_type for share of a;
  select pg_catalog.count(*) into v_document_count from public.legal_document_versions d
    where d.status='published' and d.is_current and d.document_type in ('terms_of_use','privacy_notice');
  select pg_catalog.count(distinct d.document_type) into v_accepted_count
    from public.legal_document_versions d join public.user_legal_acceptances a on d.id=a.document_version_id
    where a.user_id=p_actor_id and d.status='published' and d.is_current
    and ((d.document_type='terms_of_use' and a.action_type='accepted_terms')
       or (d.document_type='privacy_notice' and a.action_type='acknowledged_privacy'));
  if v_document_count<>2 or v_accepted_count<>2 then
    raise exception using errcode='42501', message='Enrollment access denied';
  end if;

  -- Namespace affiliate identity to avoid collisions with Seller shop IDs.
  -- First enrollment only; no account transfer, rebind, rotation or overwrite.
  v_external_ref := 'affiliate:' || p_affiliate_id;
  begin
    insert into public.marketplace_connections(workspace_id,marketplace_key,external_account_ref,
      display_label,status,connected_by_user_id,connected_at,last_validated_at)
    values(p_workspace_id,'shopee',v_external_ref,'Shopee Afiliado','active',p_actor_id,
      pg_catalog.now(),p_provider_verified_at) returning id into v_connection_id;
    insert into luminar_shopee_internal.affiliate_bindings(workspace_id,connection_id,owner_user_id,
      external_account_ref,app_fingerprint,verified_at)
    values(p_workspace_id,v_connection_id,p_actor_id,v_external_ref,
      pg_catalog.sha256(pg_catalog.convert_to(p_app_id,'UTF8')),p_provider_verified_at);
    perform public.store_marketplace_credential(p_workspace_id,v_connection_id,'shopee',
      pg_catalog.jsonb_build_object('kind','shopee-affiliate-api','ownerUserId',p_actor_id,
      'externalAccountRef',v_external_ref,'providerVerifiedAt',p_provider_verified_at,
      'appId',p_app_id,'secret',p_secret));
    insert into public.marketplace_connection_grants(workspace_id,connection_id,hub_id,capability_key,status)
    values(p_workspace_id,v_connection_id,'affiliate','affiliate.shopee.link.generate','active');
  exception when unique_violation then
    -- All writes rolled back together; deliberately do not reveal the conflicting account.
    raise exception using errcode='23505', message='Enrollment conflicts with an existing binding';
  end;
  return v_connection_id;
end;
$$;
revoke all on function luminar_shopee_internal.enroll_verified(uuid,uuid,uuid,text,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function luminar_shopee_internal.enroll_verified(uuid,uuid,uuid,text,text,text,timestamptz) to service_role;

create function public.enroll_verified_shopee_affiliate(uuid,uuid,uuid,text,text,text,timestamptz)
returns uuid language sql security invoker set search_path=''
as $$ select luminar_shopee_internal.enroll_verified($1,$2,$3,$4,$5,$6,$7); $$;
revoke all on function public.enroll_verified_shopee_affiliate(uuid,uuid,uuid,text,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.enroll_verified_shopee_affiliate(uuid,uuid,uuid,text,text,text,timestamptz) to service_role;
-- Quotas must be configured separately after provider limits are verified.
-- No policy, balance, price or credit reservation is created by enrollment.

    or p_provider_verified_at is null
    or p_provider_verified_at > pg_catalog.now()
    or p_provider_verified_at < pg_catalog.now() - interval '5 minutes' then
    raise exception using errcode='22023', message='Invalid verified enrollment';
  end if;

  -- Session, actor and authorization still valid at the privileged write.
  perform 1 from auth.users u where u.id=p_actor_id and u.email_confirmed_at is not null
    and u.is_anonymous=false for update;
  if not found then raise exception using errcode='42501', message='Enrollment access denied'; end if;
  perform 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_actor_id
    and (s.not_after is null or s.not_after > pg_catalog.now()) for share;
  if not found then raise exception using errcode='42501', message='Enrollment access denied'; end if;
  perform 1 from public.workspaces w where w.id=p_workspace_id
    and w.created_by=p_actor_id and w.workspace_type='personal' for update;
  if not found then raise exception using errcode='42501', message='Enrollment access denied'; end if;
  perform 1 from public.workspace_members m where m.workspace_id=p_workspace_id
    and m.user_id=p_actor_id and m.status='active' and m.role='owner' for update;
  if not found then raise exception using errcode='42501', message='Enrollment access denied'; end if;
  perform 1 from public.workspace_hub_entitlements e where e.workspace_id=p_workspace_id
    and e.hub_key='affiliate' and e.status='active' and e.plan_code is not null
    and (e.starts_at is null or e.starts_at<=pg_catalog.now())
    and (e.ends_at is null or e.ends_at>pg_catalog.now()) for share;
  if not found then raise exception using errcode='42501', message='Enrollment access denied'; end if;
  perform 1 from public.legal_document_versions d where d.status='published'
    and d.is_current order by d.document_type for share;
  perform 1 from public.user_legal_acceptances a join public.legal_document_versions d
    on d.id=a.document_version_id where a.user_id=p_actor_id and d.status='published'
    and d.is_current order by d.document_type for share of a;
  select pg_catalog.count(*) into v_document_count from public.legal_document_versions d
    where d.status='published' and d.is_current and d.document_type in ('terms_of_use','privacy_notice');
  select pg_catalog.count(distinct d.document_type) into v_accepted_count
    from public.legal_document_versions d join public.user_legal_acceptances a on d.id=a.document_version_id
    where a.user_id=p_actor_id and d.status='published' and d.is_current
    and ((d.document_type='terms_of_use' and a.action_type='accepted_terms')
       or (d.document_type='privacy_notice' and a.action_type='acknowledged_privacy'));
  if v_document_count<>2 or v_accepted_count<>2 then
    raise exception using errcode='42501', message='Enrollment access denied';
  end if;

  -- Namespace affiliate identity to avoid collisions with Seller shop IDs.
  -- First enrollment only; no account transfer, rebind, rotation or overwrite.
  v_external_ref := 'affiliate:' || p_affiliate_id;
  begin
    insert into public.marketplace_connections(workspace_id,marketplace_key,external_account_ref,
      display_label,status,connected_by_user_id,connected_at,last_validated_at)
    values(p_workspace_id,'shopee',v_external_ref,'Shopee Afiliado','active',p_actor_id,
      pg_catalog.now(),p_provider_verified_at) returning id into v_connection_id;
    insert into luminar_shopee_internal.affiliate_bindings(workspace_id,connection_id,owner_user_id,
      external_account_ref,app_fingerprint,verified_at)
    values(p_workspace_id,v_connection_id,p_actor_id,v_external_ref,
      pg_catalog.sha256(pg_catalog.convert_to(p_app_id,'UTF8')),p_provider_verified_at);
    perform public.store_marketplace_credential(p_workspace_id,v_connection_id,'shopee',
      pg_catalog.jsonb_build_object('kind','shopee-affiliate-api','ownerUserId',p_actor_id,
      'externalAccountRef',v_external_ref,'providerVerifiedAt',p_provider_verified_at,
      'appId',p_app_id,'secret',p_secret));
    insert into public.marketplace_connection_grants(workspace_id,connection_id,hub_id,capability_key,status)
    values(p_workspace_id,v_connection_id,'affiliate','affiliate.shopee.link.generate','active');
  exception when unique_violation then
    -- All writes rolled back together; deliberately do not reveal the conflicting account.
    raise exception using errcode='23505', message='Enrollment conflicts with an existing binding';
  end;
  return v_connection_id;
end;
$$;
revoke all on function luminar_shopee_internal.enroll_verified(uuid,uuid,uuid,text,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function luminar_shopee_internal.enroll_verified(uuid,uuid,uuid,text,text,text,timestamptz) to service_role;

create function public.enroll_verified_shopee_affiliate(uuid,uuid,uuid,text,text,text,timestamptz)
returns uuid language sql security invoker set search_path=''
as $$ select luminar_shopee_internal.enroll_verified($1,$2,$3,$4,$5,$6,$7); $$;
revoke all on function public.enroll_verified_shopee_affiliate(uuid,uuid,uuid,text,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.enroll_verified_shopee_affiliate(uuid,uuid,uuid,text,text,text,timestamptz) to service_role;
-- Quotas must be configured separately after provider limits are verified.
-- No policy, balance, price or credit reservation is created by enrollment.
