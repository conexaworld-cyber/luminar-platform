-- ROLLBACK-ONLY PROPOSAL. Trusted worker reads; never a browser API.
-- Administrative mode only: no normal generation/dispatch dependency.
create table luminar_media_internal.recovery_execution_mode (
  singleton boolean primary key default true check (singleton),
  mode text not null default 'disabled' check (mode in ('disabled','legacy','account'))
);
insert into luminar_media_internal.recovery_execution_mode default values;
alter table luminar_media_internal.recovery_execution_mode enable row level security;
revoke all on luminar_media_internal.recovery_execution_mode from public,anon,authenticated,service_role;

create index media_jobs_recovery_idx on luminar_media_internal.jobs(job_key)
  where status in ('dispatching','reconciliation_required','capture_pending','release_pending');

create function luminar_media_internal.recovery_snapshot(p_key text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_snapshot jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='Trusted media coordinator required';
  end if;
  if not exists(select 1 from luminar_media_internal.recovery_execution_mode where singleton and mode='legacy') then
    raise exception using errcode='55000',message='Recovery mode unavailable';
  end if;
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='22023',message='Invalid media recovery key';
  end if;
  -- One MVCC read: context and revision must describe the same durable state.
  select case
    when j.status in ('dispatching','reconciliation_required') and d.request_id is not null then
      pg_catalog.jsonb_build_object('kind','verify','context',pg_catalog.jsonb_build_object(
        'jobKey',j.job_key,'fingerprint',j.fingerprint,'workspaceId',j.workspace_id,
        'userId',j.user_id,'claimToken',j.claim_token,'provider',d.provider,'requestId',d.request_id,
        'status',j.status,'revision',j.revision,'format',case when j.action_key='affiliate.shopee.image.generate' then 'image' else 'video' end))
    when j.status in ('capture_pending','release_pending') then
      pg_catalog.jsonb_build_object('kind','settle','job',pg_catalog.jsonb_build_object(
        'jobKey',j.job_key,'status',j.status,'revision',j.revision,'releaseOutcome',j.release_outcome))
    when j.status in ('succeeded','failed','cancelled') then
      pg_catalog.jsonb_build_object('kind','terminal','job',pg_catalog.jsonb_build_object(
        'jobKey',j.job_key,'status',j.status,'revision',j.revision))
    else null end into v_snapshot
  from luminar_media_internal.jobs j
  left join luminar_media_internal.dispatches d on d.job_key=j.job_key
  where j.job_key=p_key;
  return v_snapshot;
end; $$;

-- Bounded keyset scan; unknown provider request IDs must stay held for manual
-- reconciliation. Terminal jobs are available only by their known exact key.
create function luminar_media_internal.list_recovery_jobs(p_limit integer,p_after text)
returns table(job_key text) language plpgsql stable security definer set search_path='' as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='Trusted media coordinator required';
  end if;
  if not exists(select 1 from luminar_media_internal.recovery_execution_mode where singleton and mode='legacy') then
    raise exception using errcode='55000',message='Recovery mode unavailable';
  end if;
  if p_limit is null or p_limit not between 1 and 100 or (p_after is not null and p_after !~ '^[a-f0-9]{64}$') then
    raise exception using errcode='22023',message='Invalid media recovery page';
  end if;
  return query select j.job_key from luminar_media_internal.jobs j
    where (p_after is null or j.job_key>p_after)
      and j.status in ('dispatching','reconciliation_required','capture_pending','release_pending')
      and (j.status in ('capture_pending','release_pending') or exists(
        select 1 from luminar_media_internal.dispatches d where d.job_key=j.job_key and d.request_id is not null))
    order by j.job_key limit p_limit;
end; $$;

revoke all on function luminar_media_internal.recovery_snapshot(text),luminar_media_internal.list_recovery_jobs(integer,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.recovery_snapshot(text),luminar_media_internal.list_recovery_jobs(integer,text) to service_role;
create function public.get_shopee_media_recovery_snapshot(p_key text)
returns jsonb language sql stable security invoker set search_path='' as $$ select luminar_media_internal.recovery_snapshot($1); $$;
create function public.list_shopee_media_recovery_jobs(p_limit integer,p_after text)
returns table(job_key text) language sql stable security invoker set search_path='' as $$ select * from luminar_media_internal.list_recovery_jobs($1,$2); $$;
revoke all on function public.get_shopee_media_recovery_snapshot(text),public.list_shopee_media_recovery_jobs(integer,text) from public,anon,authenticated,service_role;
grant execute on function public.get_shopee_media_recovery_snapshot(text),public.list_shopee_media_recovery_jobs(integer,text) to service_role;

-- Normal recovery is scoped to immutable Auth account; global functions are legacy administrative only.
create index media_jobs_account_recovery_idx on luminar_media_internal.jobs(user_id,job_key)
  where status in ('dispatching','reconciliation_required','capture_pending','release_pending');
create function luminar_media_internal.account_recovery_snapshot(p_user uuid,p_key text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_snapshot jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='Trusted media coordinator required';
  end if;
  if not exists(select 1 from luminar_media_internal.recovery_execution_mode where singleton and mode='account') then
    raise exception using errcode='55000',message='Recovery mode unavailable';
  end if;
  if p_user is null or p_key is null or p_key !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='22023',message='Invalid media recovery key';
  end if;
  -- One MVCC read: context and revision must describe the same durable state.
  select case
    when j.status in ('dispatching','reconciliation_required') and d.request_id is not null then
      pg_catalog.jsonb_build_object('kind','verify','context',pg_catalog.jsonb_build_object(
        'jobKey',j.job_key,'fingerprint',j.fingerprint,'workspaceId',j.workspace_id,
        'userId',j.user_id,'claimToken',j.claim_token,'provider',d.provider,'requestId',d.request_id,
        'status',j.status,'revision',j.revision,'format',case when j.action_key='affiliate.shopee.image.generate' then 'image' else 'video' end))
    when j.status in ('capture_pending','release_pending') then
      pg_catalog.jsonb_build_object('kind','settle','job',pg_catalog.jsonb_build_object(
        'jobKey',j.job_key,'status',j.status,'revision',j.revision,'releaseOutcome',j.release_outcome))
    when j.status in ('succeeded','failed','cancelled') then
      pg_catalog.jsonb_build_object('kind','terminal','job',pg_catalog.jsonb_build_object(
        'jobKey',j.job_key,'status',j.status,'revision',j.revision))
    else null end into v_snapshot
  from luminar_media_internal.jobs j
  left join luminar_media_internal.dispatches d on d.job_key=j.job_key
  where j.user_id=p_user and j.job_key=p_key;
  return v_snapshot;
end; $$;

-- Bounded keyset scan; unknown provider request IDs must stay held for manual
-- reconciliation. Terminal jobs are available only by their known exact key.
create function luminar_media_internal.list_account_recovery_jobs(p_user uuid,p_limit integer,p_after text)
returns table(job_key text) language plpgsql stable security definer set search_path='' as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='Trusted media coordinator required';
  end if;
  if not exists(select 1 from luminar_media_internal.recovery_execution_mode where singleton and mode='account') then
    raise exception using errcode='55000',message='Recovery mode unavailable';
  end if;
  if p_user is null or p_limit is null or p_limit not between 1 and 100 or (p_after is not null and p_after !~ '^[a-f0-9]{64}$') then
    raise exception using errcode='22023',message='Invalid media recovery page';
  end if;
  return query select j.job_key from luminar_media_internal.jobs j
    where j.user_id=p_user and (p_after is null or j.job_key>p_after)
      and j.status in ('dispatching','reconciliation_required','capture_pending','release_pending')
      and (j.status in ('capture_pending','release_pending') or exists(
        select 1 from luminar_media_internal.dispatches d where d.job_key=j.job_key and d.request_id is not null))
    order by j.job_key limit p_limit;
end; $$;

revoke all on function luminar_media_internal.account_recovery_snapshot(uuid,text),luminar_media_internal.list_account_recovery_jobs(uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.account_recovery_snapshot(uuid,text),luminar_media_internal.list_account_recovery_jobs(uuid,integer,text) to service_role;
create function public.get_shopee_media_account_recovery_snapshot(p_user uuid,p_key text)
returns jsonb language sql stable security invoker set search_path='' as $$ select luminar_media_internal.account_recovery_snapshot($1,$2); $$;
create function public.list_shopee_media_account_recovery_jobs(p_user uuid,p_limit integer,p_after text)
returns table(job_key text) language sql stable security invoker set search_path='' as $$ select * from luminar_media_internal.list_account_recovery_jobs($1,$2,$3); $$;
revoke all on function public.get_shopee_media_account_recovery_snapshot(uuid,text),public.list_shopee_media_account_recovery_jobs(uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.get_shopee_media_account_recovery_snapshot(uuid,text),public.list_shopee_media_account_recovery_jobs(uuid,integer,text) to service_role;
