-- ROLLBACK-ONLY PROPOSAL. Never call from a browser, unsigned callback, or
-- an unverified provider response. The trusted coordinator MUST independently
-- verify provider receipt + job association + private asset ownership/content,
-- or definitive no-output/cancellation, before recording a proof.
-- SQL validates binding/shape/replay; it does not perform external verification.
create table luminar_media_internal.outcomes (
  job_key text primary key references luminar_media_internal.jobs(job_key) on delete restrict,
  event_id uuid not null unique,
  source_revision integer not null check (source_revision in (2,3)),
  outcome text not null check (outcome in ('verified_output_stored','verified_no_output','verified_provider_cancelled')),
  receipt_digest text not null unique check (receipt_digest ~ '^[a-f0-9]{64}$'),
  asset_id uuid unique references luminar_media_internal.assets(asset_id) on delete restrict,
  recorded_at timestamptz not null default pg_catalog.now(),
  check ((outcome='verified_output_stored' and asset_id is not null) or
    (outcome in ('verified_no_output','verified_provider_cancelled') and asset_id is null))
);
alter table luminar_media_internal.outcomes enable row level security;
revoke all on table luminar_media_internal.outcomes from public,anon,authenticated,service_role;

-- All billable media actions use job settlement. In this proposal the raw
-- service-role settlement route is revoked; the owner-only primitive remains
-- callable from the private definer below. Existing hosted grants untouched.
revoke execute on function public.settle_hub_action_credit_reservation(uuid,uuid,text,text) from service_role;

create function luminar_media_internal.record_outcome(
  p_key text,p_revision integer,p_claim uuid,p_event uuid,p_outcome text,p_digest text,p_asset uuid
) returns text language plpgsql security definer set search_path='' as $$
declare
  j luminar_media_internal.jobs%rowtype;
  o luminar_media_internal.outcomes%rowtype;
  v_target text;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media verifier required'; end if;
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' or p_revision is null or p_revision not in (2,3)
    or p_claim is null or p_event is null or p_digest is null or p_digest !~ '^[a-f0-9]{64}$'
    or p_outcome is null or p_outcome not in ('verified_output_stored','verified_no_output','verified_provider_cancelled')
    or (p_outcome='verified_output_stored' and p_asset is null)
    or (p_outcome<>'verified_output_stored' and p_asset is not null) then
    raise exception using errcode='22023',message='Invalid media outcome evidence'; end if;
  select * into j from luminar_media_internal.jobs where job_key=p_key for update;
  if not found or j.claim_token is distinct from p_claim then
    raise exception using errcode='42501',message='Media claim does not match'; end if;
  select * into o from luminar_media_internal.outcomes where job_key=p_key;
  if found then
    if o.event_id=p_event and o.source_revision=p_revision and o.outcome=p_outcome
      and o.receipt_digest=p_digest and o.asset_id is not distinct from p_asset then
      return j.status;
    end if;
    raise exception using errcode='22023',message='Media outcome conflicts with recorded proof';
  end if;
  if j.status not in ('dispatching','reconciliation_required') or j.revision<>p_revision then
    raise exception using errcode='22023',message='Media outcome revision or state mismatch'; end if;
  -- A claim alone is not proof of provider acceptance. Require a durable
  -- dispatch association and an exact registered asset for capture.
  perform 1 from luminar_media_internal.dispatches where job_key=p_key and request_id is not null;
  if not found then raise exception using errcode='22023',message='Media request not bound'; end if;
  if p_outcome='verified_output_stored' then
    perform 1 from luminar_media_internal.assets where job_key=p_key and asset_id=p_asset;
    if not found then raise exception using errcode='22023',message='Media asset not registered for job'; end if;
  elsif exists(select 1 from luminar_media_internal.assets where job_key=p_key) then
    raise exception using errcode='22023',message='Media absence conflicts with registered asset';
  end if;
  -- Verify actual reservation binding before accepting proof. A timeout alone
  -- never qualifies as no output. A reconciled job requires its current revision.
  perform 1 from public.workspace_hub_credit_reservations r where r.id=j.reservation_id and r.workspace_id=j.workspace_id
    and r.hub_key='affiliate' and r.created_by=j.user_id and r.idempotency_key='media:'||j.job_key
    and r.amount_credits=j.price_credits and r.status='reserved' for update;
  if not found then raise exception using errcode='P0001',message='Media reservation requires reconciliation'; end if;
  insert into luminar_media_internal.outcomes(job_key,event_id,source_revision,outcome,receipt_digest,asset_id)
    values(p_key,p_event,p_revision,p_outcome,p_digest,p_asset);
  v_target:=case when p_outcome='verified_output_stored' then 'capture_pending' else 'release_pending' end;
  update luminar_media_internal.jobs set status=v_target,revision=revision+1,
    release_outcome=case when p_outcome='verified_no_output' then 'failed' when p_outcome='verified_provider_cancelled' then 'cancelled' else null end
    where job_key=p_key;
  return v_target;
end; $$;
revoke all on function luminar_media_internal.record_outcome(text,integer,uuid,uuid,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.record_outcome(text,integer,uuid,uuid,text,text,uuid) to service_role;
create function public.record_verified_shopee_media_outcome(p_key text,p_revision integer,p_claim uuid,p_event uuid,p_outcome text,p_digest text,p_asset uuid)
returns text language sql security invoker set search_path='' as $$ select luminar_media_internal.record_outcome($1,$2,$3,$4,$5,$6,$7); $$;
revoke all on function public.record_verified_shopee_media_outcome(text,integer,uuid,uuid,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.record_verified_shopee_media_outcome(text,integer,uuid,uuid,text,text,uuid) to service_role;

-- The only job settlement input is key + expected revision. No action, amount,
-- workspace or reservation can be supplied. Both ledger and terminal status
-- commit together. An exact retry checks the terminal receipt, not another debit.
create function luminar_media_internal.settle_job(p_key text,p_revision integer)
returns text language plpgsql security definer set search_path='' as $$
declare
  j luminar_media_internal.jobs%rowtype;
  o luminar_media_internal.outcomes%rowtype;
  r public.workspace_hub_credit_reservations%rowtype;
  v_action text;
  v_terminal text;
  v_receipt text;
  v_replay boolean;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media settlement required'; end if;
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' or p_revision is null or p_revision not between 2 and 4 then
    raise exception using errcode='22023',message='Invalid media settlement'; end if;
  select * into j from luminar_media_internal.jobs where job_key=p_key for update;
  if not found then raise exception using errcode='42501',message='Media job not found'; end if;
  v_replay:=j.status in ('succeeded','failed','cancelled');
  if (v_replay and j.revision<>p_revision+1) or (not v_replay and j.revision<>p_revision) then
    raise exception using errcode='22023',message='Media settlement revision mismatch'; end if;
  if j.status not in ('capture_pending','release_pending','succeeded','failed','cancelled') then
    raise exception using errcode='22023',message='Media outcome not ready for settlement'; end if;
  select * into o from luminar_media_internal.outcomes where job_key=p_key;
  if j.status in ('capture_pending','succeeded') then
    if not found or o.outcome<>'verified_output_stored' or o.asset_id is null or o.source_revision<>p_revision-1 then
      raise exception using errcode='P0001',message='Media capture proof missing'; end if;
    v_action:='capture'; v_terminal:='succeeded';
  else
    if j.claim_token is null then
      -- A gate/eligibility failure before claim is definitive no dispatch.
      if found or j.release_outcome is distinct from 'cancelled' or p_revision<>2 then
        raise exception using errcode='P0001',message='Media pre-dispatch release invariant failed'; end if;
    else
      if not found or o.asset_id is not null or o.source_revision<>p_revision-1 or
        (j.release_outcome='failed' and o.outcome<>'verified_no_output') or
        (j.release_outcome='cancelled' and o.outcome<>'verified_provider_cancelled') then
        raise exception using errcode='P0001',message='Media release proof missing'; end if;
    end if;
    v_action:='release'; v_terminal:=j.release_outcome;
  end if;
  select * into r from public.workspace_hub_credit_reservations where id=j.reservation_id
    and workspace_id=j.workspace_id and hub_key='affiliate' and created_by=j.user_id
    and idempotency_key='media:'||j.job_key and amount_credits=j.price_credits for update;
  if not found then raise exception using errcode='P0001',message='Media reservation binding mismatch'; end if;
  if v_replay then
    if j.status<>v_terminal or r.status<>v_action||'d' or not exists(
      select 1 from public.workspace_hub_credit_ledger l where l.reservation_id=r.id and l.workspace_id=j.workspace_id
        and l.hub_key='affiliate' and l.entry_type=v_action and l.idempotency_key=v_action||':'||r.id::text
        and l.amount_credits=case when v_action='capture' then -j.price_credits else j.price_credits end
    ) then raise exception using errcode='P0001',message='Media settlement receipt mismatch'; end if;
    return j.status;
  end if;
  -- Never adopt a reservation settled independently of the job.
  if r.status<>'reserved' then raise exception using errcode='P0001',message='Media reservation requires reconciliation'; end if;
  v_receipt:=public.settle_hub_action_credit_reservation(r.id,j.workspace_id,'affiliate',v_action);
  if v_receipt is distinct from (v_action||'d') then raise exception using errcode='P0001',message='Media settlement receipt mismatch'; end if;
  update luminar_media_internal.jobs set status=v_terminal,revision=revision+1 where job_key=p_key;
  return v_terminal;
end; $$;
revoke all on function luminar_media_internal.settle_job(text,integer) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.settle_job(text,integer) to service_role;
create function public.settle_shopee_media_job(p_key text,p_revision integer)
returns text language sql security invoker set search_path='' as $$ select luminar_media_internal.settle_job($1,$2); $$;
revoke all on function public.settle_shopee_media_job(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.settle_shopee_media_job(text,integer) to service_role;
