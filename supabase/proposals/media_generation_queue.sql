-- Independent account admission. A configuration read never consumes a
-- platform/workspace slot. Only one account can saturate its own allowance.
create table luminar_media_internal.generation_capacity (
  singleton boolean primary key default true check (singleton),
  user_limit integer not null default 3 check (user_limit between 1 and 128)
);
insert into luminar_media_internal.generation_capacity default values;
alter table luminar_media_internal.generation_capacity enable row level security;
revoke all on luminar_media_internal.generation_capacity from public,anon,authenticated,service_role;
-- A separate exact UUID row per account serializes only that account's claims,
-- including its membership in multiple workspaces. No hash collisions.
create table luminar_media_internal.generation_user_admission (
  user_id uuid primary key references auth.users(id) on delete restrict,
  admission_epoch bigint not null default 0 check (admission_epoch>=0)
);
alter table luminar_media_internal.generation_user_admission enable row level security;
revoke all on luminar_media_internal.generation_user_admission from public,anon,authenticated,service_role;
create index media_jobs_active_user_idx on luminar_media_internal.jobs(user_id)
  where claim_token is not null and status in ('dispatching','reconciliation_required','capture_pending','release_pending');
create index media_jobs_ready_user_idx on luminar_media_internal.jobs(user_id,created_at,job_key) where status='reserved';

-- The atomic reserved job row is the durable queue record; no second insert
-- can be lost between reservation and enqueue. Polling is trusted-only.
create function luminar_media_internal.ready_jobs(p_limit integer)
returns table(job_key text, revision integer) language plpgsql security definer set search_path='' as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_limit is null or p_limit not between 1 and 100 then raise exception using errcode='22023',message='Invalid batch size'; end if;
  return query select j.job_key,j.revision from luminar_media_internal.jobs j where j.status='reserved' order by j.created_at,j.job_key limit p_limit;
end; $$;
revoke all on function luminar_media_internal.ready_jobs(integer) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.ready_jobs(integer) to service_role;
create function public.list_ready_shopee_media_jobs(integer)
returns table(job_key text,revision integer) language sql security invoker set search_path='' as $$
  select * from luminar_media_internal.ready_jobs($1);
$$;
revoke all on function public.list_ready_shopee_media_jobs(integer) from public,anon,authenticated,service_role;
grant execute on function public.list_ready_shopee_media_jobs(integer) to service_role;

-- Trusted worker uses an account-specific page, never an ordered global
-- page as the sole dispatch path. Pending jobs of other accounts cannot
-- hide this account's job. No caller-supplied identity is accepted from UI;
-- the dispatcher must derive the account from verified/durable job context.
create function luminar_media_internal.ready_user_jobs(p_user uuid,p_limit integer)
returns table(job_key text,revision integer) language plpgsql security definer set search_path='' as $$
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_user is null or p_limit is null or p_limit not between 1 and 100 then raise exception using errcode='22023',message='Invalid account batch'; end if;
  return query select j.job_key,j.revision from luminar_media_internal.jobs j
    where j.user_id=p_user and j.status='reserved' order by j.created_at,j.job_key limit p_limit;
end; $$;
revoke all on function luminar_media_internal.ready_user_jobs(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.ready_user_jobs(uuid,integer) to service_role;
create function public.list_ready_shopee_media_jobs_for_user(p_user uuid,p_limit integer)
returns table(job_key text,revision integer) language sql security invoker set search_path='' as $$
  select * from luminar_media_internal.ready_user_jobs($1,$2);
$$;
revoke all on function public.list_ready_shopee_media_jobs_for_user(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.list_ready_shopee_media_jobs_for_user(uuid,integer) to service_role;

create function luminar_media_internal.claim_job(p_key text,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_job luminar_media_internal.jobs%rowtype;
  v_allowed boolean := true;
  v_count integer;
  v_accepted integer;
  v_user_limit integer;
  v_user_active bigint;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' or p_revision is null or p_revision<>1 then
    raise exception using errcode='22023',message='Invalid media claim'; end if;
  -- Read immutable scope before locking. Maintain create_job lock order
  -- (identity -> membership -> entitlement -> legal -> job -> gate/price).
  select * into v_job from luminar_media_internal.jobs j where j.job_key=p_key and j.status='reserved' and j.revision=p_revision;
  if not found then return null; end if;
  perform 1 from auth.users u where u.id=v_job.user_id and u.email_confirmed_at is not null and u.is_anonymous=false for share;
  v_allowed:=v_allowed and found;
  perform 1 from auth.sessions s where s.id=v_job.session_id and s.user_id=v_job.user_id and (s.not_after is null or s.not_after>pg_catalog.now()) for share;
  v_allowed:=v_allowed and found;
  perform 1 from public.workspace_members m where m.workspace_id=v_job.workspace_id and m.user_id=v_job.user_id
    and m.status='active' and m.role in ('owner','admin','member') for update;
  v_allowed:=v_allowed and found;
  perform 1 from public.workspace_hub_entitlements e where e.workspace_id=v_job.workspace_id and e.hub_key='affiliate'
    and e.status='active' and e.plan_code is not null and (e.starts_at is null or e.starts_at<=pg_catalog.now())
    and (e.ends_at is null or e.ends_at>pg_catalog.now()) for update;
  v_allowed:=v_allowed and found;
  perform 1 from public.legal_document_versions d where d.status='published' and d.is_current
    and d.document_type in ('terms_of_use','privacy_notice') order by d.document_type for share;
  perform 1 from public.user_legal_acceptances a join public.legal_document_versions d on d.id=a.document_version_id
    where a.user_id=v_job.user_id and d.status='published' and d.is_current order by d.document_type for share of a;
  select pg_catalog.count(*) into v_count from public.legal_document_versions d where d.status='published' and d.is_current
    and d.document_type in ('terms_of_use','privacy_notice');
  select pg_catalog.count(distinct d.document_type) into v_accepted from public.legal_document_versions d
    join public.user_legal_acceptances a on a.document_version_id=d.id and a.user_id=v_job.user_id where d.status='published' and d.is_current
    and ((d.document_type='terms_of_use' and a.action_type='accepted_terms') or (d.document_type='privacy_notice' and a.action_type='acknowledged_privacy'));
  v_allowed:=v_allowed and v_count=2 and v_accepted=2;
  select * into v_job from luminar_media_internal.jobs j where j.job_key=p_key and j.status='reserved' and j.revision=p_revision for update;
  if not found then return null; end if;
  perform 1 from luminar_media_internal.release_gates g where g.action_key=v_job.action_key and g.enabled for share;
  v_allowed:=v_allowed and found;
  -- Honor the reserved amount; do not dispatch if its price or quota has since
  -- been disabled. No second rate slot or reservation is taken.
  perform 1 from public.workspace_hub_action_prices p where p.hub_key='affiliate' and p.action_key=v_job.action_key
    and p.version=v_job.price_version and p.credits_per_use=v_job.price_credits and p.is_active
    and (p.starts_at is null or p.starts_at<=pg_catalog.now()) and (p.ends_at is null or p.ends_at>pg_catalog.now()) for share;
  v_allowed:=v_allowed and found;
  perform 1 from public.workspace_hub_action_rate_policies p where p.hub_key='affiliate' and p.action_key=v_job.action_key
    and p.is_active and (p.starts_at is null or p.starts_at<=pg_catalog.now()) and (p.ends_at is null or p.ends_at>pg_catalog.now()) for share;
  v_allowed:=v_allowed and found;
  perform 1 from public.workspace_hub_credit_reservations r where r.id=v_job.reservation_id and r.workspace_id=v_job.workspace_id
    and r.created_by=v_job.user_id and r.hub_key='affiliate' and r.idempotency_key='media:'||v_job.job_key
    and r.amount_credits=v_job.price_credits and r.status='reserved' for update;
  if not found then raise exception using errcode='P0001',message='Media reservation requires reconciliation'; end if;
  if not v_allowed then
    update luminar_media_internal.jobs set status='release_pending',revision=2,release_outcome='cancelled' where job_key=p_key;
    return null; -- No dispatch; future job-bound release remains pending.
  end if;
  -- Shared configuration READ only (no shared admission lock). The owner
  -- row derives from the authorized durable job, never request input.
  select c.user_limit into v_user_limit from luminar_media_internal.generation_capacity c where c.singleton;
  if not found then return null; end if;
  -- ON CONFLICT UPDATE creates a new MVCC version for the same account,
  -- preventing stale repeatable-read snapshots from over-admitting it.
  -- Other users have independent rows; no platform/workspace capacity cap.
  insert into luminar_media_internal.generation_user_admission as a(user_id,admission_epoch)
    values(v_job.user_id,1)
    on conflict(user_id) do update set admission_epoch=a.admission_epoch+1;
  select pg_catalog.count(*) into v_user_active
    from luminar_media_internal.jobs j
    where j.user_id=v_job.user_id and j.claim_token is not null
      and j.status in ('dispatching','reconciliation_required','capture_pending','release_pending');
  if v_user_active>=v_user_limit then return null; end if;
  update luminar_media_internal.jobs set status='dispatching',revision=2,claim_token=gen_random_uuid(),
    claim_expires_at=pg_catalog.clock_timestamp()+interval '5 minutes' where job_key=p_key returning * into v_job;
  return pg_catalog.jsonb_build_object('jobKey',v_job.job_key,'revision',v_job.revision,'claimToken',v_job.claim_token,
    'claimExpiresAt',v_job.claim_expires_at,'actionKey',v_job.action_key,'productName',v_job.product_name,'benefit',v_job.benefit,'channel',v_job.channel);
end; $$;
revoke all on function luminar_media_internal.claim_job(text,integer) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.claim_job(text,integer) to service_role;
create function public.claim_shopee_media_job(text,integer)
returns jsonb language sql security invoker set search_path='' as $$ select luminar_media_internal.claim_job($1,$2); $$;
revoke all on function public.claim_shopee_media_job(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.claim_shopee_media_job(text,integer) to service_role;

-- Once a dispatch has been claimed, expiry is NOT a retry signal. A crash
-- could occur after the provider accepted; hold the reservation for evidence.
create function luminar_media_internal.expire_claim(p_key text,p_revision integer)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' or p_revision is null or p_revision<>2 then
    raise exception using errcode='22023',message='Invalid media claim expiry'; end if;
  update luminar_media_internal.jobs j set status='reconciliation_required',revision=3
    where j.job_key=p_key and j.status='dispatching' and j.revision=p_revision and j.claim_expires_at<=pg_catalog.clock_timestamp();
  return found;
end; $$;
revoke all on function luminar_media_internal.expire_claim(text,integer) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.expire_claim(text,integer) to service_role;
create function public.expire_shopee_media_claim(text,integer)
returns boolean language sql security invoker set search_path='' as $$ select luminar_media_internal.expire_claim($1,$2); $$;
revoke all on function public.expire_shopee_media_claim(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.expire_shopee_media_claim(text,integer) to service_role;

-- Exact account/event claim for video dispatch. The job identity and format
-- are immutable in this private proposal. Existing claim_job revalidates all
-- authorization and atomically reserves its account slot; no global FIFO.
create function luminar_media_internal.claim_account_video_job(p_user uuid,p_key text,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_user is null or p_key is null or p_key !~ '^[a-f0-9]{64}$' or p_revision is distinct from 1 then
    raise exception using errcode='22023',message='Invalid video event';
  end if;
  if not exists(select 1 from luminar_media_internal.jobs j where j.user_id=p_user and j.job_key=p_key
    and j.action_key in ('affiliate.shopee.video.grok_lite.generate','affiliate.shopee.video.minimax.generate')) then return null; end if;
  result:=luminar_media_internal.claim_job(p_key,p_revision);
  if result is null then return null; end if;
  return result || pg_catalog.jsonb_build_object('userId',p_user);
end; $$;
revoke all on function luminar_media_internal.claim_account_video_job(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.claim_account_video_job(uuid,text,integer) to service_role;
create function public.claim_shopee_account_video_job(p_user uuid,p_key text,p_revision integer)
returns jsonb language sql security invoker set search_path='' as $$ select luminar_media_internal.claim_account_video_job($1,$2,$3); $$;
revoke all on function public.claim_shopee_account_video_job(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.claim_shopee_account_video_job(uuid,text,integer) to service_role;

-- Durable event source: the same reserved job row committed with its wallet
-- reservation is the outbox. No second message insert can be lost.
-- This delivery delay is NOT a provider claim, quota, or permission to send.
alter table luminar_media_internal.jobs
  add column next_video_delivery_at timestamptz not null default pg_catalog.now();
create index media_jobs_due_video_account_idx on luminar_media_internal.jobs(user_id,next_video_delivery_at,created_at,job_key)
  where status='reserved' and action_key in ('affiliate.shopee.video.grok_lite.generate','affiliate.shopee.video.minimax.generate');

-- Deliver only this account's currently due video events. The row locks
-- vanish before the caller performs I/O; concurrent consumers skip locked
-- jobs, never another account's queue. A lost response while still reserved
-- becomes due again in 30s. Once claim commits, reserved is no longer true.
create function luminar_media_internal.take_due_account_video_events(p_user uuid,p_limit integer)
returns table("userId" uuid,"jobKey" text,revision integer)
language plpgsql security definer set search_path='' as $$
declare v_now timestamptz:=pg_catalog.clock_timestamp();
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_user is null or p_limit is null or p_limit not between 1 and 10 then
    raise exception using errcode='22023',message='Invalid video event page';
  end if;
  return query
    with due as materialized (
      select j.job_key from luminar_media_internal.jobs j
      where j.user_id=p_user and j.status='reserved'
        and j.action_key in ('affiliate.shopee.video.grok_lite.generate','affiliate.shopee.video.minimax.generate')
        and j.next_video_delivery_at<=v_now
      order by j.next_video_delivery_at,j.created_at,j.job_key limit p_limit
      for update of j skip locked
    ), moved as (
      update luminar_media_internal.jobs j set next_video_delivery_at=v_now+interval '30 seconds'
      from due where j.job_key=due.job_key returning j.user_id,j.job_key,j.revision
    ) select m.user_id,m.job_key,m.revision from moved m order by m.job_key;
end; $$;
revoke all on function luminar_media_internal.take_due_account_video_events(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.take_due_account_video_events(uuid,integer) to service_role;
create function public.take_due_shopee_account_video_events(p_user uuid,p_limit integer)
returns table("userId" uuid,"jobKey" text,revision integer)
language sql security invoker set search_path='' as $$ select * from luminar_media_internal.take_due_account_video_events($1,$2); $$;
revoke all on function public.take_due_shopee_account_video_events(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.take_due_shopee_account_video_events(uuid,integer) to service_role;

-- Optional read-only repair discovery for lost wake-ups. The normal path is
-- the trusted account wake; this page never claims jobs or holds admission.
-- A future scheduler may fan out independent account invocations and resume
-- by UUID keyset. It must never await every preceding account's completion.
create function luminar_media_internal.list_due_video_accounts(p_after uuid,p_limit integer)
returns table("userId" uuid) language plpgsql stable security definer set search_path='' as $$
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_limit is null or p_limit not between 1 and 100 then raise exception using errcode='22023',message='Invalid due account page'; end if;
  return query select distinct j.user_id from luminar_media_internal.jobs j
    where (p_after is null or j.user_id>p_after) and j.status='reserved'
      and j.action_key in ('affiliate.shopee.video.grok_lite.generate','affiliate.shopee.video.minimax.generate')
      and j.next_video_delivery_at<=pg_catalog.statement_timestamp()
    order by j.user_id limit p_limit;
end; $$;
revoke all on function luminar_media_internal.list_due_video_accounts(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.list_due_video_accounts(uuid,integer) to service_role;
create function public.list_due_shopee_video_accounts(p_after uuid,p_limit integer)
returns table("userId" uuid) language sql stable security invoker set search_path='' as $$ select * from luminar_media_internal.list_due_video_accounts($1,$2); $$;
revoke all on function public.list_due_shopee_video_accounts(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.list_due_shopee_video_accounts(uuid,integer) to service_role;
