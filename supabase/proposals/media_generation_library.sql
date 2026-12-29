-- ROLLBACK-ONLY PROPOSAL. No bucket grants, hosted migration or browser route.
-- Separate non-exposed schema preserves the worker-only ACL of the registry.
create schema luminar_media_library;
revoke all on schema luminar_media_library from public,anon,authenticated,service_role;
grant usage on schema luminar_media_library to authenticated;

-- Current session, membership, entitlement and legal checks. The workspace is
-- only a selector; the authenticated account is derived from signed claims.
create function luminar_media_library.authorized_actor(p_workspace uuid)
returns uuid language plpgsql stable security invoker set search_path='' as $$
declare actor uuid:=auth.uid(); sid text:=auth.jwt()->>'session_id';
begin
  if coalesce(auth.jwt()->>'role','')<>'authenticated' or actor is null or p_workspace is null
    or sid is null or sid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  if not exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null and not u.is_anonymous)
    or not exists(select 1 from auth.sessions s where s.id=sid::uuid and s.user_id=actor and (s.not_after is null or s.not_after>pg_catalog.now()))
    or not exists(select 1 from public.workspace_members m where m.workspace_id=p_workspace and m.user_id=actor and m.status='active' and m.role in ('owner','admin','member'))
    or not exists(select 1 from public.workspace_hub_entitlements e where e.workspace_id=p_workspace and e.hub_key='affiliate' and e.status='active' and e.plan_code is not null
      and (e.starts_at is null or e.starts_at<=pg_catalog.now()) and (e.ends_at is null or e.ends_at>pg_catalog.now()))
    or (select pg_catalog.count(*) from public.legal_document_versions d where d.status='published' and d.is_current and d.document_type in ('terms_of_use','privacy_notice'))<>2
    or (select pg_catalog.count(distinct d.document_type) from public.legal_document_versions d join public.user_legal_acceptances l on l.document_version_id=d.id and l.user_id=actor
      where d.status='published' and d.is_current and ((d.document_type='terms_of_use' and l.action_type='accepted_terms') or (d.document_type='privacy_notice' and l.action_type='acknowledged_privacy')))<>2
    then return null; end if;
  return actor;
end; $$;
revoke all on function luminar_media_library.authorized_actor(uuid) from public,anon,authenticated,service_role;

create index media_jobs_library_owner_idx on luminar_media_internal.jobs(user_id,workspace_id,job_key) where status='succeeded';

-- Only called by the narrowly scoped definer functions below. An asset is
-- visible after verified output AND atomic capture, never during reconciliation.
create function luminar_media_library.visible_assets(p_workspace uuid,p_asset uuid,p_before timestamptz,p_before_id uuid,p_limit integer,p_kind text default 'todos')
returns table(asset_id uuid,product_name text,mime text,byte_length bigint,registered_at timestamptz,
  job_key text,user_id uuid,sha256 text)
language sql stable security invoker set search_path='' as $$
  select a.asset_id,j.product_name,a.mime,a.byte_length,a.registered_at,j.job_key,j.user_id,a.sha256
  from luminar_media_internal.jobs j join luminar_media_internal.assets a using(job_key)
  join luminar_media_internal.outcomes o on o.job_key=j.job_key and o.asset_id=a.asset_id and o.outcome='verified_output_stored'
  join public.workspace_hub_credit_reservations r on r.id=j.reservation_id and r.workspace_id=j.workspace_id
    and r.created_by=j.user_id and r.hub_key='affiliate' and r.status='captured'
    and r.amount_credits=j.price_credits and r.idempotency_key='media:'||j.job_key
  where j.workspace_id=p_workspace and j.user_id=(select luminar_media_library.authorized_actor(p_workspace))
    and j.status='succeeded' and j.revision=o.source_revision+2
    and (p_kind='todos' or (p_kind='imagens' and a.mime in ('image/png','image/jpeg')) or (p_kind='videos' and a.mime='video/mp4'))
    and (p_asset is null or a.asset_id=p_asset)
    and (p_before is null or (a.registered_at,a.asset_id)<(p_before,p_before_id))
    and a.object_path=j.workspace_id::text||'/'||j.user_id::text||'/'||j.job_key||'/'||a.sha256||
      case a.mime when 'image/png' then '.png' when 'image/jpeg' then '.jpg' else '.mp4' end
    and exists(select 1 from public.workspace_hub_credit_ledger l where l.reservation_id=r.id and l.workspace_id=j.workspace_id
      and l.hub_key='affiliate' and l.entry_type='capture' and l.amount_credits=-j.price_credits and l.idempotency_key='capture:'||r.id::text)
  order by a.registered_at desc,a.asset_id desc limit p_limit;
$$;
revoke all on function luminar_media_library.visible_assets(uuid,uuid,timestamptz,uuid,integer,text) from public,anon,authenticated,service_role;

create function luminar_media_library.list_assets(p_workspace uuid,p_before timestamptz,p_before_id uuid,p_limit integer,p_kind text)
returns table("assetId" uuid,"productName" text,mime text,"byteLength" bigint,"registeredAt" timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if p_kind is null or p_kind not in ('todos','imagens','videos') or p_limit is null or p_limit not between 1 and 50 or (p_before is null)<>(p_before_id is null)
    or (p_before is not null and not pg_catalog.isfinite(p_before)) then
    raise exception using errcode='22023',message='Invalid library page';
  end if;
  return query select a.asset_id,a.product_name,a.mime,a.byte_length,a.registered_at
    from luminar_media_library.visible_assets(p_workspace,null,p_before,p_before_id,p_limit,p_kind) a
    order by a.registered_at desc,a.asset_id desc;
end; $$;
revoke all on function luminar_media_library.list_assets(uuid,timestamptz,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_library.list_assets(uuid,timestamptz,uuid,integer,text) to authenticated;

-- Own immutable descriptor, not a bearer capability; no object path, receipt,
-- claim, provider URL or signed URL. Direct Storage remains blocked.
create function luminar_media_library.asset_descriptor(p_workspace uuid,p_asset uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if p_asset is null then return null; end if;
  select pg_catalog.jsonb_build_object('assetId',a.asset_id,'workspaceId',p_workspace,'userId',a.user_id,
    'jobKey',a.job_key,'sha256',a.sha256,'byteLength',a.byte_length,'mime',a.mime) into result
  from luminar_media_library.visible_assets(p_workspace,p_asset,null,null,1) a;
  return result;
end; $$;
revoke all on function luminar_media_library.asset_descriptor(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function luminar_media_library.asset_descriptor(uuid,uuid) to authenticated;

create function public.list_shopee_media_library(p_workspace uuid,p_before timestamptz,p_before_id uuid,p_limit integer,p_kind text default 'todos')
returns table("assetId" uuid,"productName" text,mime text,"byteLength" bigint,"registeredAt" timestamptz)
language sql stable security invoker set search_path='' as $$
  select * from luminar_media_library.list_assets($1,$2,$3,$4,$5);
$$;
revoke all on function public.list_shopee_media_library(uuid,timestamptz,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.list_shopee_media_library(uuid,timestamptz,uuid,integer,text) to authenticated;
create function public.get_shopee_media_library_asset(p_workspace uuid,p_asset uuid)
returns jsonb language sql stable security invoker set search_path='' as $$ select luminar_media_library.asset_descriptor($1,$2); $$;
revoke all on function public.get_shopee_media_library_asset(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_shopee_media_library_asset(uuid,uuid) to authenticated;

-- Provisional local-only delivery budget, NOT a commercial quota or a
-- throughput guarantee. One bounded row per Auth account across workspaces.
-- No wallet/ledger access, global lock, queue or lock held across Storage I/O.
create table luminar_media_library.download_budget (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  requests integer not null check (requests between 0 and 12),
  admitted_bytes bigint not null check (admitted_bytes between 0 and 104857600)
);
alter table luminar_media_library.download_budget enable row level security;
revoke all on table luminar_media_library.download_budget from public,anon,authenticated,service_role;

-- Owner-only primitive: ONLY the authenticated asset admission function
-- calls this in the app. p_bytes is obtained from the immutable registry.
create function luminar_media_library.consume_download_budget(p_actor uuid,p_bytes bigint)
returns boolean language plpgsql volatile security invoker set search_path='' as $$
declare current_budget luminar_media_library.download_budget%rowtype; observed_at timestamptz;
begin
  if p_actor is null or p_bytes is null or p_bytes not between 1 and 52428800 then
    raise exception using errcode='22023',message='Invalid download budget request';
  end if;
  insert into luminar_media_library.download_budget(user_id,window_started_at,requests,admitted_bytes)
    values(p_actor,pg_catalog.clock_timestamp(),0,0) on conflict(user_id) do nothing;
  select * into strict current_budget from luminar_media_library.download_budget where user_id=p_actor for update;
  observed_at:=pg_catalog.clock_timestamp();
  if observed_at>=current_budget.window_started_at+interval '60 seconds' then
    current_budget.window_started_at:=observed_at;
    current_budget.requests:=0;
    current_budget.admitted_bytes:=0;
  end if;
  if current_budget.requests>=12 or current_budget.admitted_bytes+p_bytes>104857600 then return false; end if;
  update luminar_media_library.download_budget set window_started_at=current_budget.window_started_at,
    requests=current_budget.requests+1,admitted_bytes=current_budget.admitted_bytes+p_bytes where user_id=p_actor;
  return true;
end; $$;
revoke all on function luminar_media_library.consume_download_budget(uuid,bigint) from public,anon,authenticated,service_role;

-- No caller-supplied actor, size, timestamp, price, reservation or quota.
-- Missing/foreign/unsettled/revoked assets do not consume the budget and
-- cannot return the rate-limit signal. A lost response consumes allowance
-- conservatively. There is no automatic retry or refund of technical quota.
create function luminar_media_library.admit_download(p_workspace uuid,p_asset uuid)
returns text language plpgsql volatile security definer set search_path='' as $$
declare actor uuid; asset_bytes bigint;
begin
  if p_asset is null then return 'denied'; end if;
  select a.user_id,a.byte_length into actor,asset_bytes
    from luminar_media_library.visible_assets(p_workspace,p_asset,null,null,1) a;
  if actor is null then return 'denied'; end if;
  if luminar_media_library.consume_download_budget(actor,asset_bytes) then return 'allowed'; end if;
  return 'limited';
end; $$;
revoke all on function luminar_media_library.admit_download(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function luminar_media_library.admit_download(uuid,uuid) to authenticated;
create function public.admit_shopee_media_library_download(p_workspace uuid,p_asset uuid)
returns text language sql volatile security invoker set search_path='' as $$ select luminar_media_library.admit_download($1,$2); $$;
revoke all on function public.admit_shopee_media_library_download(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.admit_shopee_media_library_download(uuid,uuid) to authenticated;

-- Delivery admission is service-only, distinct from authenticated byte budget.
-- No asset access is granted by a slot. The server must authorize the asset
-- under the user JWT before acquisition and revalidate before releasing bytes.
create schema luminar_media_delivery;
revoke all on schema luminar_media_delivery from public,anon,authenticated,service_role;
grant usage on schema luminar_media_delivery to service_role;
create table luminar_media_delivery.account_slots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  paused boolean not null default false,
  pause_revision bigint not null default 0 check (pause_revision>=0),
  token_a uuid, acquired_a timestamptz,
  token_b uuid, acquired_b timestamptz,
  check ((token_a is null)=(acquired_a is null)),
  check ((token_b is null)=(acquired_b is null)),
  check (token_a is null or token_b is null or token_a<>token_b)
);
alter table luminar_media_delivery.account_slots enable row level security;
revoke all on table luminar_media_delivery.account_slots from public,anon,authenticated,service_role;

-- Owner-only append-only recovery evidence, never raw tokens.
create table luminar_media_delivery.pause_events (
  user_id uuid not null, revision bigint not null check (revision>0),
  paused boolean not null, recorded_at timestamptz not null, database_actor name not null,
  primary key(user_id,revision)
);
create table luminar_media_delivery.recovery_incidents (
  incident_id uuid primary key, user_id uuid not null,
  pause_revision bigint not null check (pause_revision>0),
  slot_sha256 text not null check (slot_sha256 ~ '^[a-f0-9]{64}$'),
  evidence_sha256 text not null check (evidence_sha256 ~ '^[a-f0-9]{64}$'),
  reason text not null check (reason in ('worker_terminated','lost_response_worker_terminated')),
  slot_label text not null check (slot_label in ('a','b')),
  acquired_at timestamptz not null, stopped_at timestamptz not null,
  recorded_at timestamptz not null, database_actor name not null,
  unique(user_id,slot_sha256),
  foreign key(user_id,pause_revision) references luminar_media_delivery.pause_events(user_id,revision),
  check (acquired_at<=stopped_at and stopped_at<=recorded_at)
);
alter table luminar_media_delivery.pause_events enable row level security;
alter table luminar_media_delivery.recovery_incidents enable row level security;
revoke all on table luminar_media_delivery.pause_events,luminar_media_delivery.recovery_incidents from public,anon,authenticated,service_role;
create function luminar_media_delivery.reject_audit_mutation()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  raise exception using errcode='55000',message='Delivery audit is append-only';
end; $$;
revoke all on function luminar_media_delivery.reject_audit_mutation() from public,anon,authenticated,service_role;
create trigger delivery_pause_append_only before update or delete or truncate on luminar_media_delivery.pause_events
  for each statement execute function luminar_media_delivery.reject_audit_mutation();
create trigger delivery_incident_append_only before update or delete or truncate on luminar_media_delivery.recovery_incidents
  for each statement execute function luminar_media_delivery.reject_audit_mutation();

-- One short row lock for the account. No cross-account semaphore, no TTL
-- takeover: an old process may still have buffered bytes or an active stream.
create function luminar_media_delivery.acquire_slot(p_user uuid,p_token uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $$
declare lane luminar_media_delivery.account_slots%rowtype;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted delivery required'; end if;
  if p_user is null or p_token is null then raise exception using errcode='22023',message='Invalid delivery slot'; end if;
  insert into luminar_media_delivery.account_slots(user_id) values(p_user) on conflict(user_id) do nothing;
  select * into strict lane from luminar_media_delivery.account_slots where user_id=p_user for update;
  if lane.paused or p_token=lane.token_a or p_token=lane.token_b then return false; end if;
  if exists(select 1 from luminar_media_delivery.recovery_incidents i where i.user_id=p_user
     and i.slot_sha256=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_token::text,'UTF8')),'hex')) then return false; end if;
  if lane.token_a is null then
    update luminar_media_delivery.account_slots set token_a=p_token,acquired_a=pg_catalog.clock_timestamp() where user_id=p_user;
    return true;
  elsif lane.token_b is null then
    update luminar_media_delivery.account_slots set token_b=p_token,acquired_b=pg_catalog.clock_timestamp() where user_id=p_user;
    return true;
  end if;
  return false;
end; $$;
revoke all on function luminar_media_delivery.acquire_slot(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function luminar_media_delivery.acquire_slot(uuid,uuid) to service_role;

-- Exact account+token CAS. Stale release cannot clear a replacement slot.
-- No automatic expiration or credit mutation.
create function luminar_media_delivery.release_slot(p_user uuid,p_token uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $$
declare lane luminar_media_delivery.account_slots%rowtype;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted delivery required'; end if;
  if p_user is null or p_token is null then return false; end if;
  select * into lane from luminar_media_delivery.account_slots where user_id=p_user for update;
  if not found then return false; end if;
  if p_token=lane.token_a then
    update luminar_media_delivery.account_slots set token_a=null,acquired_a=null where user_id=p_user;
    return true;
  elsif p_token=lane.token_b then
    update luminar_media_delivery.account_slots set token_b=null,acquired_b=null where user_id=p_user;
    return true;
  end if;
  return false;
end; $$;
revoke all on function luminar_media_delivery.release_slot(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function luminar_media_delivery.release_slot(uuid,uuid) to service_role;
create function public.acquire_shopee_media_delivery_slot(p_user uuid,p_token uuid)
returns boolean language sql volatile security invoker set search_path='' as $$ select luminar_media_delivery.acquire_slot($1,$2); $$;
revoke all on function public.acquire_shopee_media_delivery_slot(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.acquire_shopee_media_delivery_slot(uuid,uuid) to service_role;
create function public.release_shopee_media_delivery_slot(p_user uuid,p_token uuid)
returns boolean language sql volatile security invoker set search_path='' as $$ select luminar_media_delivery.release_slot($1,$2); $$;
revoke all on function public.release_shopee_media_delivery_slot(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.release_shopee_media_delivery_slot(uuid,uuid) to service_role;

-- Direct database administration only. Never expose these functions through
-- a public wrapper or service role. Each transition is a revision CAS and
-- an immutable audit event, with no lock on any other account.
create function luminar_media_delivery.set_account_pause(p_user uuid,p_expected_revision bigint,p_paused boolean)
returns boolean language plpgsql volatile security invoker set search_path='' as $$
declare next_revision bigint;
begin
  if current_user<>'postgres' or session_user<>'postgres' then
    raise exception using errcode='42501',message='Database administration required'; end if;
  if pg_catalog.current_setting('transaction_isolation')<>'read committed' then
    raise exception using errcode='25001',message='Delivery administration requires READ COMMITTED'; end if;
  if p_user is null or p_expected_revision is null or p_expected_revision<0 or p_paused is null then
    raise exception using errcode='22023',message='Invalid delivery pause'; end if;
  update luminar_media_delivery.account_slots set paused=p_paused,pause_revision=pause_revision+1
    where user_id=p_user and pause_revision=p_expected_revision and paused is distinct from p_paused
    returning pause_revision into next_revision;
  if not found then return false; end if;
  insert into luminar_media_delivery.pause_events(user_id,revision,paused,recorded_at,database_actor)
    values(p_user,next_revision,p_paused,pg_catalog.clock_timestamp(),current_user);
  return true;
end; $$;
revoke all on function luminar_media_delivery.set_account_pause(uuid,bigint,boolean) from public,anon,authenticated,service_role;

-- Operator attestation is NOT proof of termination. The runbook must verify
-- the exact worker/stream and any pending I/O before recovering or resuming.
-- A normal completion can win the same row lock. Recovery clears only the
-- attested token, leaves the other slot untouched and keeps admission paused.
create function luminar_media_delivery.recover_orphaned_slot(
  p_user uuid,p_pause_revision bigint,p_incident uuid,p_slot_sha256 text,p_evidence_sha256 text,p_reason text,p_stopped_at timestamptz
) returns text language plpgsql volatile security invoker set search_path='' as $$
declare lane luminar_media_delivery.account_slots%rowtype;
  previous luminar_media_delivery.recovery_incidents%rowtype;
  matched_slot text; matched_acquired timestamptz; observed_at timestamptz;
begin
  if current_user<>'postgres' or session_user<>'postgres' then
    raise exception using errcode='42501',message='Database administration required'; end if;
  if pg_catalog.current_setting('transaction_isolation')<>'read committed' then
    raise exception using errcode='25001',message='Delivery administration requires READ COMMITTED'; end if;
  if p_user is null or p_pause_revision is null or p_pause_revision<=0 or p_incident is null
    or p_slot_sha256 is null or p_slot_sha256 !~ '^[a-f0-9]{64}$'
    or p_evidence_sha256 is null or p_evidence_sha256 !~ '^[a-f0-9]{64}$'
    or p_reason is null or p_reason not in ('worker_terminated','lost_response_worker_terminated')
    or p_stopped_at is null or not pg_catalog.isfinite(p_stopped_at) then
    raise exception using errcode='22023',message='Invalid delivery recovery incident'; end if;
  select * into lane from luminar_media_delivery.account_slots where user_id=p_user for update;
  if not found then return 'stale'; end if;
  select * into previous from luminar_media_delivery.recovery_incidents where incident_id=p_incident;
  if found then
    if previous.user_id=p_user and previous.pause_revision=p_pause_revision and previous.slot_sha256=p_slot_sha256
      and previous.evidence_sha256=p_evidence_sha256 and previous.reason=p_reason and previous.stopped_at=p_stopped_at then
      return 'already_recovered';
    end if;
    raise exception using errcode='22023',message='Delivery incident replay conflict';
  end if;
  if lane.token_a is not null and pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(lane.token_a::text,'UTF8')),'hex')=p_slot_sha256 then
    matched_slot:='a'; matched_acquired:=lane.acquired_a;
  elsif lane.token_b is not null and pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(lane.token_b::text,'UTF8')),'hex')=p_slot_sha256 then
    matched_slot:='b'; matched_acquired:=lane.acquired_b;
  else return 'stale'; end if;
  if not lane.paused or lane.pause_revision<>p_pause_revision then
    raise exception using errcode='55000',message='Pause matching delivery revision first'; end if;
  observed_at:=pg_catalog.clock_timestamp();
  if p_stopped_at<matched_acquired or p_stopped_at>observed_at then
    raise exception using errcode='22023',message='Invalid delivery termination time'; end if;
  insert into luminar_media_delivery.recovery_incidents(incident_id,user_id,pause_revision,slot_sha256,evidence_sha256,
    reason,slot_label,acquired_at,stopped_at,recorded_at,database_actor)
    values(p_incident,p_user,p_pause_revision,p_slot_sha256,p_evidence_sha256,p_reason,matched_slot,matched_acquired,p_stopped_at,observed_at,current_user);
  if matched_slot='a' then
    update luminar_media_delivery.account_slots set token_a=null,acquired_a=null where user_id=p_user;
  else
    update luminar_media_delivery.account_slots set token_b=null,acquired_b=null where user_id=p_user;
  end if;
  return 'recovered';
end; $$;
revoke all on function luminar_media_delivery.recover_orphaned_slot(uuid,bigint,uuid,text,text,text,timestamptz) from public,anon,authenticated,service_role;

-- Private creation history, bounded and read-only. The user is derived from
-- the verified JWT, never from a client actor argument. No provider metadata,
-- prompt, price, balance, receipt, claim or Storage path leaves this boundary.
create index media_jobs_owner_history_idx
  on luminar_media_internal.jobs(user_id,workspace_id,created_at desc,job_key desc);

-- Bounded receipt lookup by reservation, including unexpected additional entries.
create index media_credit_ledger_reservation_idx on public.workspace_hub_credit_ledger(reservation_id)
  where reservation_id is not null;

create function luminar_media_library.list_creation_history(p_workspace uuid,p_limit integer)
returns table("jobKey" text,"productName" text,format text,status text,"createdAt" timestamptz,"assetId" uuid,"creditState" text)
language plpgsql stable security definer set search_path='' as $$
declare actor uuid;
begin
  if p_limit is null or p_limit not between 1 and 20 then
    raise exception using errcode='22023',message='Invalid creation history limit';
  end if;
  actor := luminar_media_library.authorized_actor(p_workspace);
  if actor is null then
    raise exception using errcode='42501',message='Media access denied';
  end if;
  -- Limit the own-history page before resolving each exact asset through the
  -- same policy that authorizes downloads. Never fall back to another asset.
  return query
  with recent as materialized (
    select j.*
    from luminar_media_internal.jobs j
    where j.user_id=actor and j.workspace_id=p_workspace
    order by j.created_at desc,j.job_key desc limit p_limit
  ), billing as materialized (
    select j.job_key,
      case
        when r.id is null or receipts.reserve_count<>1 then 'unverified'
        when r.status='reserved' and receipts.total=1
          and j.status in ('reserved','dispatching','reconciliation_required','capture_pending','release_pending') then 'reserved'
        when r.status='captured' and receipts.total=2 and receipts.capture_count=1
          and j.status='succeeded' and o.outcome='verified_output_stored'
          and o.asset_id is not null and j.revision=o.source_revision+2 then 'captured'
        when r.status='released' and receipts.total=2 and receipts.release_count=1
          and j.status in ('failed','cancelled') and j.release_outcome=j.status and (
            (j.status='cancelled' and j.claim_token is null and o.job_key is null and j.revision=3)
            or (j.claim_token is not null and o.asset_id is null and j.revision=o.source_revision+2
              and ((j.status='failed' and o.outcome='verified_no_output')
                or (j.status='cancelled' and o.outcome='verified_provider_cancelled')))
          ) then 'released'
        else 'unverified'
      end as credit_state
    from recent j
    left join public.workspace_hub_credit_reservations r on r.id=j.reservation_id
      and r.workspace_id=j.workspace_id and r.hub_key='affiliate' and r.created_by=j.user_id
      and r.idempotency_key='media:'||j.job_key and r.amount_credits=j.price_credits
    left join luminar_media_internal.outcomes o on o.job_key=j.job_key
    cross join lateral (
      select count(*) as total,
        count(*) filter (where l.workspace_id=j.workspace_id and l.hub_key='affiliate'
          and l.entry_type='reserve' and l.amount_credits=j.price_credits
          and l.idempotency_key='reserve:'||r.id::text) as reserve_count,
        count(*) filter (where l.workspace_id=j.workspace_id and l.hub_key='affiliate'
          and l.entry_type='capture' and l.amount_credits=-j.price_credits
          and l.idempotency_key='capture:'||r.id::text) as capture_count,
        count(*) filter (where l.workspace_id=j.workspace_id and l.hub_key='affiliate'
          and l.entry_type='release' and l.amount_credits=j.price_credits
          and l.idempotency_key='release:'||r.id::text) as release_count
      from public.workspace_hub_credit_ledger l where l.reservation_id=r.id
    ) receipts
  )
  select j.job_key,j.product_name,
    case when j.action_key='affiliate.shopee.image.generate' then 'image' else 'video' end,
    j.status,j.created_at,
    case when j.status='succeeded' and b.credit_state='captured' then (
      select v.asset_id from luminar_media_internal.assets a
      cross join lateral luminar_media_library.visible_assets(p_workspace,a.asset_id,null,null,1,'todos') v
      where a.job_key=j.job_key and v.job_key=j.job_key and v.asset_id=a.asset_id
    ) else null::uuid end,b.credit_state
  from recent j join billing b using(job_key)
  order by j.created_at desc,j.job_key desc;
end; $$;
revoke all on function luminar_media_library.list_creation_history(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function luminar_media_library.list_creation_history(uuid,integer) to authenticated;
create function public.list_shopee_media_creation_history(p_workspace uuid,p_limit integer)
returns table("jobKey" text,"productName" text,format text,status text,"createdAt" timestamptz,"assetId" uuid,"creditState" text)
language sql stable security invoker set search_path='' as $$
  select * from luminar_media_library.list_creation_history($1,$2);
$$;
revoke all on function public.list_shopee_media_creation_history(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.list_shopee_media_creation_history(uuid,integer) to authenticated;
