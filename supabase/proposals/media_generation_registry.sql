-- ROLLBACK-ONLY PROPOSAL: internal dispatch intent and asset metadata.
-- No Storage bucket or object is created here. The trusted worker must
-- independently verify the private immutable object before registering it.
create table luminar_media_internal.dispatches (
  job_key text primary key references luminar_media_internal.jobs(job_key) on delete restrict,
  provider text not null check (provider ~ '^[A-Za-z0-9_.:-]{1,160}$'),
  request_id text check (request_id ~ '^[A-Za-z0-9_.:-]{1,160}$'),
  created_at timestamptz not null default pg_catalog.now(),
  unique(provider,request_id)
);
-- Private, append-only evidence for a request recovered after lease expiry.
-- The evidence digest refers to an independently reviewed provider receipt,
-- not an assertion that generation succeeded or that credits may be captured.
create table luminar_media_internal.dispatch_reconciliations (
  job_key text primary key references luminar_media_internal.dispatches(job_key) on delete restrict,
  provider text not null,
  request_id text not null check (request_id ~ '^[A-Za-z0-9_.:-]{1,160}$'),
  review_id uuid not null unique,
  evidence_sha256 text not null check (evidence_sha256 ~ '^[a-f0-9]{64}$'),
  source text not null check (source in ('provider_support','provider_lookup','late_response')),
  recorded_at timestamptz not null default pg_catalog.clock_timestamp()
);
alter table luminar_media_internal.dispatch_reconciliations enable row level security;
revoke all on table luminar_media_internal.dispatch_reconciliations from public,anon,authenticated,service_role;

-- A verified fal notification is only a wake hint for an ALREADY bound job.
-- No raw provider payload, URL, signature, prompt or client-supplied owner.
create table luminar_media_internal.fal_video_callback_receipts (
  job_key text primary key references luminar_media_internal.dispatches(job_key) on delete restrict,
  body_sha256 text not null check (body_sha256 ~ '^[a-f0-9]{64}$'),
  evidence_sha256 text not null check (evidence_sha256 ~ '^[a-f0-9]{64}$'),
  recorded_at timestamptz not null default pg_catalog.clock_timestamp()
);
alter table luminar_media_internal.fal_video_callback_receipts enable row level security;
revoke all on table luminar_media_internal.fal_video_callback_receipts from public,anon,authenticated,service_role;

-- Only a trusted signature verifier can invoke this RPC. The provider ID
-- resolves via the existing unique (provider,request_id) index. An unknown
-- ID can never bind a job, and a callback cannot settle or dispatch.
create function luminar_media_internal.record_fal_video_callback(p_request text,p_body_sha text,p_evidence_sha text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j luminar_media_internal.jobs%rowtype; r luminar_media_internal.fal_video_callback_receipts%rowtype; v_kind text;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_request is null or p_request !~ '^[A-Za-z0-9_-]{1,160}$' or p_body_sha is null or p_body_sha !~ '^[a-f0-9]{64}$'
    or p_evidence_sha is null or p_evidence_sha !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='22023',message='Invalid fal callback evidence'; end if;
  select j0.* into j from luminar_media_internal.dispatches d join luminar_media_internal.jobs j0 on j0.job_key=d.job_key
    where d.provider='fal-minimax-h3-max' and d.request_id=p_request
      and j0.action_key='affiliate.shopee.video.minimax.generate' for update of j0;
  if not found then return pg_catalog.jsonb_build_object('kind','unmatched'); end if;
  if j.status not in ('dispatching','reconciliation_required') then return pg_catalog.jsonb_build_object('kind','inactive'); end if;
  select * into r from luminar_media_internal.fal_video_callback_receipts where job_key=j.job_key;
  if found then
    if r.body_sha256<>p_body_sha then return pg_catalog.jsonb_build_object('kind','conflict'); end if;
    v_kind:='duplicate';
  else
    insert into luminar_media_internal.fal_video_callback_receipts(job_key,body_sha256,evidence_sha256)
      values(j.job_key,p_body_sha,p_evidence_sha);
    v_kind:='recorded';
  end if;
  return pg_catalog.jsonb_build_object('kind',v_kind,'jobKey',j.job_key,'userId',j.user_id,'requestId',p_request);
end; $$;
revoke all on function luminar_media_internal.record_fal_video_callback(text,text,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.record_fal_video_callback(text,text,text) to service_role;
create function public.record_shopee_fal_video_callback(p_request text,p_body_sha text,p_evidence_sha text)
returns jsonb language sql security invoker set search_path='' as $$ select luminar_media_internal.record_fal_video_callback($1,$2,$3); $$;
revoke all on function public.record_shopee_fal_video_callback(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.record_shopee_fal_video_callback(text,text,text) to service_role;

create table luminar_media_internal.assets (
  job_key text primary key references luminar_media_internal.dispatches(job_key) on delete restrict,
  asset_id uuid not null unique,
  output_id text not null check (output_id ~ '^[A-Za-z0-9_.:-]{1,160}$'),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  byte_length bigint not null check (byte_length > 0 and byte_length <= 52428800),
  mime text not null check (mime in ('image/png','image/jpeg','video/mp4')),
  object_path text not null unique,
  registered_at timestamptz not null default pg_catalog.now()
);
alter table luminar_media_internal.dispatches enable row level security;
alter table luminar_media_internal.assets enable row level security;
revoke all on table luminar_media_internal.dispatches,luminar_media_internal.assets from public,anon,authenticated,service_role;

-- True means a NEW durable intent, the only time a worker may submit.
-- False replay must never send again, even if the first HTTP result was lost.
-- Future adapter must support the job key as its own idempotency key or
-- lookup token. A crash before request_id is known remains reconciliation.
create function luminar_media_internal.begin_dispatch(p_key text,p_claim uuid,p_provider text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j luminar_media_internal.jobs%rowtype; d luminar_media_internal.dispatches%rowtype;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_provider is null or p_provider !~ '^[A-Za-z0-9_.:-]{1,160}$' then raise exception using errcode='22023',message='Invalid media provider'; end if;
  select * into j from luminar_media_internal.jobs where job_key=p_key for update;
  if not found or p_claim is null or j.claim_token is distinct from p_claim then raise exception using errcode='42501',message='Media claim does not match'; end if;
  select * into d from luminar_media_internal.dispatches where job_key=p_key;
  if found then
    if d.provider<>p_provider then raise exception using errcode='22023',message='Media dispatch conflicts'; end if;
    return false;
  end if;
  if j.status<>'dispatching' or j.revision<>2 or j.claim_expires_at<=pg_catalog.clock_timestamp() then
    raise exception using errcode='22023',message='Media dispatch lease not active';
  end if;
  perform 1 from luminar_media_internal.release_gates where action_key=j.action_key and enabled for share;
  if not found then raise exception using errcode='22023',message='Media dispatch gate closed'; end if;
  insert into luminar_media_internal.dispatches(job_key,provider) values(p_key,p_provider);
  return true;
end; $$;

-- A trusted adapter may associate the provider request during the active lease.
-- Late first bindings require the separate audited reconciliation RPC.
create function luminar_media_internal.bind_dispatch(p_key text,p_revision integer,p_claim uuid,p_provider text,p_request text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j luminar_media_internal.jobs%rowtype; d luminar_media_internal.dispatches%rowtype;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_request is null or p_request !~ '^[A-Za-z0-9_.:-]{1,160}$' then raise exception using errcode='22023',message='Invalid media request'; end if;
  select * into j from luminar_media_internal.jobs where job_key=p_key for update;
  if not found or p_claim is null or j.claim_token is distinct from p_claim then raise exception using errcode='42501',message='Media claim does not match'; end if;
  select * into d from luminar_media_internal.dispatches where job_key=p_key;
  if not found or d.provider is distinct from p_provider then raise exception using errcode='22023',message='Media dispatch not registered'; end if;
  if d.request_id is not null then
    if d.request_id<>p_request then raise exception using errcode='22023',message='Media request conflicts'; end if;
    return false;
  end if;
  if j.status not in ('dispatching','reconciliation_required') or j.revision is distinct from p_revision then
    raise exception using errcode='22023',message='Media dispatch revision or state mismatch'; end if;
  if j.status='reconciliation_required' or j.claim_expires_at<=pg_catalog.clock_timestamp() then
    raise exception using errcode='22023',message='Media dispatch review required'; end if;
  update luminar_media_internal.dispatches set request_id=p_request where job_key=p_key;
  return true;
end; $$;

-- A trusted administrative service must independently review the original
-- provider evidence and attest its digest and external review ticket. The DB
-- enforces the job/claim/intent and atomic audit+binding, not the authenticity
-- of the external evidence. No POST, outcome, credit or asset change here.
create function luminar_media_internal.reconcile_dispatch(p_key text,p_claim uuid,p_provider text,p_request text,p_review uuid,p_evidence text,p_source text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j luminar_media_internal.jobs%rowtype; d luminar_media_internal.dispatches%rowtype; a luminar_media_internal.dispatch_reconciliations%rowtype;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_request is null or p_request !~ '^[A-Za-z0-9_.:-]{1,160}$' or p_review is null
    or p_evidence is null or p_evidence !~ '^[a-f0-9]{64}$' or p_source is null or p_source not in ('provider_support','provider_lookup','late_response') then
    raise exception using errcode='22023',message='Invalid dispatch review evidence'; end if;
  select * into j from luminar_media_internal.jobs where job_key=p_key for update;
  if not found or p_claim is null or j.claim_token is distinct from p_claim then
    raise exception using errcode='42501',message='Media claim does not match'; end if;
  select * into d from luminar_media_internal.dispatches where job_key=p_key;
  if not found or d.provider is distinct from p_provider then
    raise exception using errcode='22023',message='Media dispatch not registered'; end if;
  select * into a from luminar_media_internal.dispatch_reconciliations where job_key=p_key;
  if found then
    if a.provider=p_provider and a.request_id=p_request and a.review_id=p_review and a.evidence_sha256=p_evidence
      and a.source=p_source and d.request_id=p_request then return false; end if;
    raise exception using errcode='22023',message='Media dispatch review conflicts';
  end if;
  if j.status<>'reconciliation_required' or j.revision<>3 or d.request_id is not null then
    raise exception using errcode='22023',message='Media dispatch not awaiting review'; end if;
  insert into luminar_media_internal.dispatch_reconciliations(job_key,provider,request_id,review_id,evidence_sha256,source)
    values(p_key,p_provider,p_request,p_review,p_evidence,p_source);
  update luminar_media_internal.dispatches set request_id=p_request where job_key=p_key;
  return true;
end; $$;
revoke all on function luminar_media_internal.reconcile_dispatch(text,uuid,text,text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.reconcile_dispatch(text,uuid,text,text,uuid,text,text) to service_role;
create function public.reconcile_shopee_media_dispatch(p_key text,p_claim uuid,p_provider text,p_request text,p_review uuid,p_evidence text,p_source text)
returns boolean language sql security invoker set search_path='' as $$ select luminar_media_internal.reconcile_dispatch($1,$2,$3,$4,$5,$6,$7); $$;
revoke all on function public.reconcile_shopee_media_dispatch(text,uuid,text,text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.reconcile_shopee_media_dispatch(text,uuid,text,text,uuid,text,text) to service_role;

-- Exact context for the server-only verifier. Null means there is no durable
-- provider request yet, or a terminal/pending settlement does not need polling.
create function luminar_media_internal.verification_context(p_key text,p_claim uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  select pg_catalog.jsonb_build_object('jobKey',j.job_key,'fingerprint',j.fingerprint,'workspaceId',j.workspace_id,
    'userId',j.user_id,'claimToken',j.claim_token,'provider',d.provider,'requestId',d.request_id,
    'status',j.status,'revision',j.revision,'format',case when j.action_key='affiliate.shopee.image.generate' then 'image' else 'video' end)
    into result from luminar_media_internal.jobs j join luminar_media_internal.dispatches d using(job_key)
    where j.job_key=p_key and j.claim_token=p_claim and j.status in ('dispatching','reconciliation_required') and d.request_id is not null;
  return result;
end; $$;

-- The caller has independently downloaded/inspected the object; SQL records
-- metadata, NOT proof that the bytes exist. Object path is server-derived,
-- private and content-addressed. No URL or workspace supplied by caller.
create function luminar_media_internal.register_asset(p_key text,p_revision integer,p_claim uuid,p_asset uuid,p_output text,p_sha text,p_bytes bigint,p_mime text)
returns text language plpgsql security definer set search_path='' as $$
declare j luminar_media_internal.jobs%rowtype; a luminar_media_internal.assets%rowtype; v_path text;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_asset is null or p_output is null or p_output !~ '^[A-Za-z0-9_.:-]{1,160}$' or p_sha is null or p_sha !~ '^[a-f0-9]{64}$'
    or p_bytes is null or p_bytes<=0 or p_mime is null or p_mime not in ('image/png','image/jpeg','video/mp4') then
    raise exception using errcode='22023',message='Invalid media asset'; end if;
  select * into j from luminar_media_internal.jobs where job_key=p_key for update;
  if not found or p_claim is null or j.claim_token is distinct from p_claim then raise exception using errcode='42501',message='Media claim does not match'; end if;
  if (j.action_key='affiliate.shopee.image.generate' and (p_mime not in ('image/png','image/jpeg') or p_bytes>10485760))
    or (j.action_key<>'affiliate.shopee.image.generate' and (p_mime<>'video/mp4' or p_bytes>52428800)) then
    raise exception using errcode='22023',message='Media asset exceeds job format or size'; end if;
  v_path:=j.workspace_id::text||'/'||j.user_id::text||'/'||j.job_key||'/'||p_sha||
    case p_mime when 'image/png' then '.png' when 'image/jpeg' then '.jpg' else '.mp4' end;
  select * into a from luminar_media_internal.assets where job_key=p_key;
  if found then
    if a.asset_id=p_asset and a.output_id=p_output and a.sha256=p_sha and a.byte_length=p_bytes and a.mime=p_mime and a.object_path=v_path then return v_path; end if;
    raise exception using errcode='22023',message='Media asset conflicts';
  end if;
  if j.status not in ('dispatching','reconciliation_required') or j.revision is distinct from p_revision then
    raise exception using errcode='22023',message='Media asset revision or state mismatch'; end if;
  perform 1 from luminar_media_internal.dispatches where job_key=p_key and request_id is not null;
  if not found then raise exception using errcode='22023',message='Media request not bound'; end if;
  insert into luminar_media_internal.assets(job_key,asset_id,output_id,sha256,byte_length,mime,object_path)
    values(p_key,p_asset,p_output,p_sha,p_bytes,p_mime,v_path);
  return v_path;
end; $$;
revoke all on function luminar_media_internal.begin_dispatch(text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.begin_dispatch(text,uuid,text) to service_role;
create function public.begin_shopee_media_dispatch(p_key text,p_claim uuid,p_provider text) returns boolean language sql security invoker set search_path='' as $$ select luminar_media_internal.begin_dispatch($1,$2,$3); $$;
revoke all on function public.begin_shopee_media_dispatch(text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.begin_shopee_media_dispatch(text,uuid,text) to service_role;
revoke all on function luminar_media_internal.bind_dispatch(text,integer,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.bind_dispatch(text,integer,uuid,text,text) to service_role;
create function public.bind_shopee_media_dispatch(p_key text,p_revision integer,p_claim uuid,p_provider text,p_request text) returns boolean language sql security invoker set search_path='' as $$ select luminar_media_internal.bind_dispatch($1,$2,$3,$4,$5); $$;
revoke all on function public.bind_shopee_media_dispatch(text,integer,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.bind_shopee_media_dispatch(text,integer,uuid,text,text) to service_role;
revoke all on function luminar_media_internal.verification_context(text,uuid) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.verification_context(text,uuid) to service_role;
create function public.get_shopee_media_verification_context(p_key text,p_claim uuid) returns jsonb language sql security invoker set search_path='' as $$ select luminar_media_internal.verification_context($1,$2); $$;
revoke all on function public.get_shopee_media_verification_context(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_shopee_media_verification_context(text,uuid) to service_role;
revoke all on function luminar_media_internal.register_asset(text,integer,uuid,uuid,text,text,bigint,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.register_asset(text,integer,uuid,uuid,text,text,bigint,text) to service_role;
create function public.register_shopee_media_asset(p_key text,p_revision integer,p_claim uuid,p_asset uuid,p_output text,p_sha text,p_bytes bigint,p_mime text) returns text language sql security invoker set search_path='' as $$ select luminar_media_internal.register_asset($1,$2,$3,$4,$5,$6,$7,$8); $$;
revoke all on function public.register_shopee_media_asset(text,integer,uuid,uuid,text,text,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.register_shopee_media_asset(text,integer,uuid,uuid,text,text,bigint,text) to service_role;

-- Recovery reads immutable metadata after a lost registration response.
-- No URL is returned; only a trusted storage adapter may read bytes.
create function luminar_media_internal.asset_context(p_key text,p_claim uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  select pg_catalog.jsonb_build_object('jobKey',j.job_key,'workspaceId',j.workspace_id,'userId',j.user_id,
    'assetId',a.asset_id,'outputId',a.output_id,'sha256',a.sha256,'byteLength',a.byte_length,'mime',a.mime,'objectPath',a.object_path)
    into result from luminar_media_internal.jobs j join luminar_media_internal.assets a using(job_key)
    where j.job_key=p_key and j.claim_token=p_claim;
  return result;
end; $$;
revoke all on function luminar_media_internal.asset_context(text,uuid) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.asset_context(text,uuid) to service_role;
create function public.get_shopee_media_asset_context(p_key text,p_claim uuid) returns jsonb language sql security invoker set search_path='' as $$ select luminar_media_internal.asset_context($1,$2); $$;
revoke all on function public.get_shopee_media_asset_context(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_shopee_media_asset_context(text,uuid) to service_role;

-- Normal video worker: scope and canonical provider checked before writing
-- intent/binding. The original registry still enforces durable claim/CAS and
-- unique provider request IDs. The legacy unscoped RPCs stay offline.
create function luminar_media_internal.assert_account_video_provider(p_user uuid,p_key text,p_provider text)
returns void language plpgsql stable security definer set search_path='' as $$
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if not exists(select 1 from luminar_media_internal.jobs j where j.user_id=p_user and j.job_key=p_key
    and ((j.action_key='affiliate.shopee.video.grok_lite.generate' and p_provider='grok-imagine-video-1.5-lite')
      or (j.action_key='affiliate.shopee.video.minimax.generate' and p_provider='fal-minimax-h3-max'))) then
    raise exception using errcode='42501',message='Media event scope or provider mismatch';
  end if;
end; $$;
revoke all on function luminar_media_internal.assert_account_video_provider(uuid,text,text) from public,anon,authenticated,service_role;
create function luminar_media_internal.begin_account_video_dispatch(p_user uuid,p_key text,p_claim uuid,p_provider text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform luminar_media_internal.assert_account_video_provider(p_user,p_key,p_provider);
  return luminar_media_internal.begin_dispatch(p_key,p_claim,p_provider);
end; $$;
create function luminar_media_internal.bind_account_video_dispatch(p_user uuid,p_key text,p_revision integer,p_claim uuid,p_provider text,p_request text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform luminar_media_internal.assert_account_video_provider(p_user,p_key,p_provider);
  return luminar_media_internal.bind_dispatch(p_key,p_revision,p_claim,p_provider,p_request);
end; $$;
revoke all on function luminar_media_internal.begin_account_video_dispatch(uuid,text,uuid,text),luminar_media_internal.bind_account_video_dispatch(uuid,text,integer,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.begin_account_video_dispatch(uuid,text,uuid,text),luminar_media_internal.bind_account_video_dispatch(uuid,text,integer,uuid,text,text) to service_role;
create function public.begin_shopee_account_video_dispatch(p_user uuid,p_key text,p_claim uuid,p_provider text)
returns boolean language sql security invoker set search_path='' as $$ select luminar_media_internal.begin_account_video_dispatch($1,$2,$3,$4); $$;
create function public.bind_shopee_account_video_dispatch(p_user uuid,p_key text,p_revision integer,p_claim uuid,p_provider text,p_request text)
returns boolean language sql security invoker set search_path='' as $$ select luminar_media_internal.bind_account_video_dispatch($1,$2,$3,$4,$5,$6); $$;
revoke all on function public.begin_shopee_account_video_dispatch(uuid,text,uuid,text),public.bind_shopee_account_video_dispatch(uuid,text,integer,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.begin_shopee_account_video_dispatch(uuid,text,uuid,text),public.bind_shopee_account_video_dispatch(uuid,text,integer,uuid,text,text) to service_role;

-- One-shot administrative authorization for the exact serialized request.
-- No issuance RPC: only privileged offline provisioning, never a user flag.
create table luminar_media_internal.video_submission_grants (
  job_key text primary key references luminar_media_internal.jobs(job_key) on delete restrict,
  provider text not null check (provider in ('grok-imagine-video-1.5-lite','fal-minimax-h3-max')),
  request_sha256 text not null check (request_sha256 ~ '^[a-f0-9]{64}$'),
  approved_at timestamptz not null default pg_catalog.clock_timestamp(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  check (expires_at>approved_at)
);
create table luminar_media_internal.video_submission_receipts (
  job_key text primary key references luminar_media_internal.video_submission_grants(job_key) on delete restrict,
  provider text not null check (provider in ('grok-imagine-video-1.5-lite','fal-minimax-h3-max')),
  request_id text not null check (request_id ~ '^[A-Za-z0-9_-]{1,160}$'),
  request_sha256 text not null check (request_sha256 ~ '^[a-f0-9]{64}$'),
  response_sha256 text not null check (response_sha256 ~ '^[a-f0-9]{64}$'),
  recorded_at timestamptz not null default pg_catalog.clock_timestamp(),
  unique(provider,request_id)
);
alter table luminar_media_internal.video_submission_grants enable row level security;
alter table luminar_media_internal.video_submission_receipts enable row level security;
revoke all on table luminar_media_internal.video_submission_grants,luminar_media_internal.video_submission_receipts from public,anon,authenticated,service_role;

create function luminar_media_internal.consume_video_submission_grant(p_user uuid,p_key text,p_claim uuid,p_provider text,p_request_sha text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j luminar_media_internal.jobs%rowtype;
begin
  perform luminar_media_internal.assert_account_video_provider(p_user,p_key,p_provider);
  select * into j from luminar_media_internal.jobs where job_key=p_key for update;
  if not found or p_claim is null or j.claim_token is distinct from p_claim
    or j.status<>'dispatching' or j.revision<>2 or j.claim_expires_at<=pg_catalog.clock_timestamp() then return false; end if;
  perform 1 from luminar_media_internal.dispatches where job_key=p_key and provider=p_provider and request_id is null;
  if not found then return false; end if;
  perform 1 from luminar_media_internal.release_gates where action_key=j.action_key and enabled for share;
  if not found then return false; end if;
  update luminar_media_internal.video_submission_grants set consumed_at=pg_catalog.clock_timestamp()
    where job_key=p_key and provider=p_provider and request_sha256=p_request_sha
      and consumed_at is null and expires_at>pg_catalog.clock_timestamp();
  return found;
end; $$;

-- Journal and bind atomically. Late evidence is retained but never binds
-- without the separate audited reconciliation flow. No credit changes here.
create function luminar_media_internal.record_video_submission_receipt(p_user uuid,p_key text,p_claim uuid,p_provider text,p_request text,p_request_sha text,p_response_sha text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j luminar_media_internal.jobs%rowtype; d luminar_media_internal.dispatches%rowtype; r luminar_media_internal.video_submission_receipts%rowtype;
begin
  perform luminar_media_internal.assert_account_video_provider(p_user,p_key,p_provider);
  if p_request is null or p_request !~ '^[A-Za-z0-9_-]{1,160}$'
    or p_response_sha is null or p_response_sha !~ '^[a-f0-9]{64}$' then return false; end if;
  select * into j from luminar_media_internal.jobs where job_key=p_key for update;
  if not found or p_claim is null or j.claim_token is distinct from p_claim then return false; end if;
  perform 1 from luminar_media_internal.video_submission_grants where job_key=p_key and provider=p_provider
    and request_sha256=p_request_sha and consumed_at is not null;
  if not found then return false; end if;
  select * into d from luminar_media_internal.dispatches where job_key=p_key and provider=p_provider;
  if not found or (d.request_id is not null and d.request_id<>p_request) then return false; end if;
  select * into r from luminar_media_internal.video_submission_receipts where job_key=p_key;
  if found then
    return r.provider=p_provider and r.request_id=p_request and r.request_sha256=p_request_sha
      and r.response_sha256=p_response_sha and coalesce(d.request_id=p_request,false);
  end if;
  if j.status not in ('dispatching','reconciliation_required') then return false; end if;
  insert into luminar_media_internal.video_submission_receipts(job_key,provider,request_id,request_sha256,response_sha256)
    values(p_key,p_provider,p_request,p_request_sha,p_response_sha);
  if d.request_id=p_request then return true; end if;
  if j.status<>'dispatching' or j.revision<>2 or j.claim_expires_at<=pg_catalog.clock_timestamp() then return false; end if;
  update luminar_media_internal.dispatches set request_id=p_request where job_key=p_key;
  return true;
end; $$;
revoke all on function luminar_media_internal.consume_video_submission_grant(uuid,text,uuid,text,text),luminar_media_internal.record_video_submission_receipt(uuid,text,uuid,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.consume_video_submission_grant(uuid,text,uuid,text,text),luminar_media_internal.record_video_submission_receipt(uuid,text,uuid,text,text,text,text) to service_role;
create function public.consume_shopee_video_submission_grant(p_user uuid,p_key text,p_claim uuid,p_provider text,p_request_sha text)
returns boolean language sql security invoker set search_path='' as $$ select luminar_media_internal.consume_video_submission_grant($1,$2,$3,$4,$5); $$;
create function public.record_shopee_video_submission_receipt(p_user uuid,p_key text,p_claim uuid,p_provider text,p_request text,p_request_sha text,p_response_sha text)
returns boolean language sql security invoker set search_path='' as $$ select luminar_media_internal.record_video_submission_receipt($1,$2,$3,$4,$5,$6,$7); $$;
revoke all on function public.consume_shopee_video_submission_grant(uuid,text,uuid,text,text),public.record_shopee_video_submission_receipt(uuid,text,uuid,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.consume_shopee_video_submission_grant(uuid,text,uuid,text,text),public.record_shopee_video_submission_receipt(uuid,text,uuid,text,text,text,text) to service_role;

-- One-shot administrative authorization for the exact serialized request.
-- No issuance RPC: only privileged offline provisioning, never a user flag.
create table luminar_media_internal.image_submission_grants (
  job_key text primary key references luminar_media_internal.jobs(job_key) on delete restrict,
  provider text not null check (provider = 'fal-flux-schnell'),
  request_sha256 text not null check (request_sha256 ~ '^[a-f0-9]{64}$'),
  approved_at timestamptz not null default pg_catalog.clock_timestamp(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  check (expires_at>approved_at)
);
create table luminar_media_internal.image_submission_receipts (
  job_key text primary key references luminar_media_internal.image_submission_grants(job_key) on delete restrict,
  provider text not null check (provider = 'fal-flux-schnell'),
  request_id text not null check (request_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  request_sha256 text not null check (request_sha256 ~ '^[a-f0-9]{64}$'),
  response_sha256 text not null check (response_sha256 ~ '^[a-f0-9]{64}$'),
  recorded_at timestamptz not null default pg_catalog.clock_timestamp(),
  unique(provider,request_id)
);
alter table luminar_media_internal.image_submission_grants enable row level security;
alter table luminar_media_internal.image_submission_receipts enable row level security;
revoke all on table luminar_media_internal.image_submission_grants,luminar_media_internal.image_submission_receipts from public,anon,authenticated,service_role;

-- Image admission consumes the exact grant and writes the intent in one
-- transaction. No grant, no new intent. The owner is derived from the job.
create function luminar_media_internal.assert_account_image_provider(p_user uuid,p_key text,p_provider text)
returns void language plpgsql stable security definer set search_path='' as $$
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if not exists(select 1 from luminar_media_internal.jobs j where j.job_key=p_key and j.user_id=p_user
    and j.action_key='affiliate.shopee.image.generate' and p_provider='fal-flux-schnell') then
    raise exception using errcode='42501',message='Media event scope or provider mismatch';
  end if;
end; $$;
revoke all on function luminar_media_internal.assert_account_image_provider(uuid,text,text) from public,anon,authenticated,service_role;
create function luminar_media_internal.begin_image_submission(p_user uuid,p_key text,p_claim uuid,p_provider text,p_request_sha text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j luminar_media_internal.jobs%rowtype;
begin
  perform luminar_media_internal.assert_account_image_provider(p_user,p_key,p_provider);
  select * into j from luminar_media_internal.jobs where job_key=p_key for update;
  if not found or p_claim is null or j.claim_token is distinct from p_claim
    or j.status<>'dispatching' or j.revision<>2 or j.claim_expires_at<=pg_catalog.clock_timestamp() then return false; end if;
  if exists(select 1 from luminar_media_internal.dispatches where job_key=p_key) then return false; end if;
  perform 1 from luminar_media_internal.release_gates where action_key=j.action_key and enabled for share;
  if not found then return false; end if;
  update luminar_media_internal.image_submission_grants set consumed_at=pg_catalog.clock_timestamp()
    where job_key=p_key and provider=p_provider and request_sha256=p_request_sha
      and consumed_at is null and expires_at>pg_catalog.clock_timestamp();
  if not found then return false; end if;
  insert into luminar_media_internal.dispatches(job_key,provider) values(p_key,p_provider);
  return true;
end; $$;

-- Journal and bind atomically. Late evidence is retained but never binds
-- without the separate audited reconciliation flow. No credit changes here.
create function luminar_media_internal.record_image_submission_receipt(p_user uuid,p_key text,p_claim uuid,p_provider text,p_request text,p_request_sha text,p_response_sha text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j luminar_media_internal.jobs%rowtype; d luminar_media_internal.dispatches%rowtype; r luminar_media_internal.image_submission_receipts%rowtype;
begin
  perform luminar_media_internal.assert_account_image_provider(p_user,p_key,p_provider);
  if p_request is null or p_request !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or p_response_sha is null or p_response_sha !~ '^[a-f0-9]{64}$' then return false; end if;
  select * into j from luminar_media_internal.jobs where job_key=p_key for update;
  if not found or p_claim is null or j.claim_token is distinct from p_claim then return false; end if;
  perform 1 from luminar_media_internal.image_submission_grants where job_key=p_key and provider=p_provider
    and request_sha256=p_request_sha and consumed_at is not null;
  if not found then return false; end if;
  select * into d from luminar_media_internal.dispatches where job_key=p_key and provider=p_provider;
  if not found or (d.request_id is not null and d.request_id<>p_request) then return false; end if;
  select * into r from luminar_media_internal.image_submission_receipts where job_key=p_key;
  if found then
    return r.provider=p_provider and r.request_id=p_request and r.request_sha256=p_request_sha
      and r.response_sha256=p_response_sha and coalesce(d.request_id=p_request,false);
  end if;
  if j.status not in ('dispatching','reconciliation_required') then return false; end if;
  insert into luminar_media_internal.image_submission_receipts(job_key,provider,request_id,request_sha256,response_sha256)
    values(p_key,p_provider,p_request,p_request_sha,p_response_sha);
  if d.request_id=p_request then return true; end if;
  if j.status<>'dispatching' or j.revision<>2 or j.claim_expires_at<=pg_catalog.clock_timestamp() then return false; end if;
  update luminar_media_internal.dispatches set request_id=p_request where job_key=p_key;
  return true;
end; $$;
revoke all on function luminar_media_internal.begin_image_submission(uuid,text,uuid,text,text),luminar_media_internal.record_image_submission_receipt(uuid,text,uuid,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.begin_image_submission(uuid,text,uuid,text,text),luminar_media_internal.record_image_submission_receipt(uuid,text,uuid,text,text,text,text) to service_role;
create function public.begin_shopee_image_submission(p_user uuid,p_key text,p_claim uuid,p_provider text,p_request_sha text)
returns boolean language sql security invoker set search_path='' as $$ select luminar_media_internal.begin_image_submission($1,$2,$3,$4,$5); $$;
create function public.record_shopee_image_submission_receipt(p_user uuid,p_key text,p_claim uuid,p_provider text,p_request text,p_request_sha text,p_response_sha text)
returns boolean language sql security invoker set search_path='' as $$ select luminar_media_internal.record_image_submission_receipt($1,$2,$3,$4,$5,$6,$7); $$;
revoke all on function public.begin_shopee_image_submission(uuid,text,uuid,text,text),public.record_shopee_image_submission_receipt(uuid,text,uuid,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.begin_shopee_image_submission(uuid,text,uuid,text,text),public.record_shopee_image_submission_receipt(uuid,text,uuid,text,text,text,text) to service_role;
