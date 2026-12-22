-- ROLLBACK-ONLY PROPOSAL. One global recovery admission slot for the
-- offline pilot. No scheduler, provider dispatch, credit mutation or auto
-- takeover. A lost acquire response or crash holds the slot for review.
create table luminar_media_internal.recovery_admission (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  token uuid,
  acquired_at timestamptz,
  after_key text check (after_key is null or after_key ~ '^[a-f0-9]{64}$'),
  failures integer not null default 0 check (failures between 0 and 5),
  next_eligible_at timestamptz not null default '-infinity',
  check ((token is null)=(acquired_at is null))
);
insert into luminar_media_internal.recovery_admission default values;
alter table luminar_media_internal.recovery_admission enable row level security;
revoke all on luminar_media_internal.recovery_admission from public,anon,authenticated,service_role;

create function luminar_media_internal.acquire_recovery_admission()
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  -- Share locks coexist between accounts; only an administrative mode change
  -- takes an exclusive lock. No lock is held during external work.
  perform 1 from luminar_media_internal.recovery_execution_mode
    where singleton and mode='legacy' for share;
  if not found then return null; end if;
  -- Atomic conditional update serializes concurrent processes. No lock is
  -- held across HTTP calls; the durable opaque token is the admission fence.
  update luminar_media_internal.recovery_admission a
    set token=pg_catalog.gen_random_uuid(),acquired_at=pg_catalog.clock_timestamp()
    where a.singleton and a.enabled and a.token is null and a.next_eligible_at<=pg_catalog.clock_timestamp()
    returning pg_catalog.jsonb_build_object('token',a.token,'after',a.after_key) into result;
  return result;
end; $$;
revoke all on function luminar_media_internal.acquire_recovery_admission() from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.acquire_recovery_admission() to service_role;

create function luminar_media_internal.complete_recovery_admission(p_token uuid,p_outcome text,p_after text)
returns boolean language plpgsql security definer set search_path='' as $$
declare a luminar_media_internal.recovery_admission%rowtype;
  delay_seconds integer;
  next_failures integer;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_token is null or p_outcome is null or p_outcome not in ('page','sweep','unavailable')
    or (p_after is not null and p_after !~ '^[a-f0-9]{64}$') then
    raise exception using errcode='22023',message='Invalid recovery completion';
  end if;
  select * into a from luminar_media_internal.recovery_admission where singleton for update;
  if not found or a.token is distinct from p_token then return false; end if;
  if (p_outcome='page' and (p_after is null or (a.after_key is not null and p_after<=a.after_key)))
    or (p_outcome='sweep' and p_after is not null)
    or (p_outcome='unavailable' and p_after is distinct from a.after_key) then
    raise exception using errcode='22023',message='Invalid recovery cursor';
  end if;
  -- Persist progress and cooldown in the same transaction as release.
  -- This also works if an operator closes the gate during a live attempt.
  next_failures:=case when p_outcome='unavailable' then least(5,a.failures+1) else 0 end;
  delay_seconds:=case when p_outcome='page' then 5 when p_outcome='sweep' then 60
    else case next_failures when 1 then 30 when 2 then 60 when 3 then 120 when 4 then 240 else 300 end end;
  update luminar_media_internal.recovery_admission set token=null,acquired_at=null,after_key=p_after,
    failures=next_failures,next_eligible_at=pg_catalog.clock_timestamp()+pg_catalog.make_interval(secs=>delay_seconds)
    where singleton;
  return true;
end; $$;
revoke all on function luminar_media_internal.complete_recovery_admission(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.complete_recovery_admission(uuid,text,text) to service_role;

create function public.acquire_shopee_media_recovery_admission()
returns jsonb language sql security invoker set search_path='' as $$
  select luminar_media_internal.acquire_recovery_admission();
$$;
revoke all on function public.acquire_shopee_media_recovery_admission() from public,anon,authenticated,service_role;
grant execute on function public.acquire_shopee_media_recovery_admission() to service_role;
create function public.complete_shopee_media_recovery_admission(p_token uuid,p_outcome text,p_after text)
returns boolean language sql security invoker set search_path='' as $$
  select luminar_media_internal.complete_recovery_admission($1,$2,$3);
$$;
revoke all on function public.complete_shopee_media_recovery_admission(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.complete_shopee_media_recovery_admission(uuid,text,text) to service_role;

-- Owner-only incident recovery. This remains a proposal, never an HTTP RPC.
-- A hash identifies the slot without copying its live credential into audit
-- records or operational commands. The evidence is an operator attestation,
-- NOT technical proof of worker termination; follow the incident runbook.
create table luminar_media_internal.recovery_admission_incidents (
  incident_id uuid primary key,
  slot_sha256 text not null unique check (slot_sha256 ~ '^[a-f0-9]{64}$'),
  evidence_sha256 text not null check (evidence_sha256 ~ '^[a-f0-9]{64}$'),
  reason text not null check (reason in ('worker_terminated','lost_response_worker_terminated')),
  slot_acquired_at timestamptz not null,
  stopped_at timestamptz not null,
  recorded_at timestamptz not null,
  database_actor name not null,
  preserved_after_key text check (preserved_after_key is null or preserved_after_key ~ '^[a-f0-9]{64}$'),
  check (slot_acquired_at<=stopped_at and stopped_at<=recorded_at)
);
alter table luminar_media_internal.recovery_admission_incidents enable row level security;
revoke all on luminar_media_internal.recovery_admission_incidents from public,anon,authenticated,service_role;

-- Defense in depth against accidental changes; the database owner can still
-- alter the schema. This is not a tamper-proof external audit repository.
create function luminar_media_internal.reject_recovery_incident_mutation()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  raise exception using errcode='55000',message='Recovery incident history is append-only';
end; $$;
revoke all on function luminar_media_internal.reject_recovery_incident_mutation() from public,anon,authenticated,service_role;
create trigger recovery_incidents_append_only
before update or delete or truncate on luminar_media_internal.recovery_admission_incidents
for each statement execute function luminar_media_internal.reject_recovery_incident_mutation();

create function luminar_media_internal.recover_orphaned_admission(
  p_incident_id uuid,p_slot_sha256 text,p_evidence_sha256 text,p_reason text,p_stopped_at timestamptz
) returns text language plpgsql security invoker set search_path='' as $$
declare a luminar_media_internal.recovery_admission%rowtype;
  previous luminar_media_internal.recovery_admission_incidents%rowtype;
  recovered_at timestamptz;
begin
  -- A service role key or tenant admin cannot attest to infrastructure
  -- termination. Direct owner SQL only, not a security definer or public RPC.
  if current_user<>'postgres' or session_user<>'postgres' then
    raise exception using errcode='42501',message='Database administration required';
  end if;
  if p_incident_id is null or p_slot_sha256 is null or p_slot_sha256 !~ '^[a-f0-9]{64}$'
    or p_evidence_sha256 is null or p_evidence_sha256 !~ '^[a-f0-9]{64}$'
    or p_reason is null or p_reason not in ('worker_terminated','lost_response_worker_terminated')
    or p_stopped_at is null or not pg_catalog.isfinite(p_stopped_at) then
    raise exception using errcode='22023',message='Invalid recovery incident';
  end if;
  -- Same row lock as normal completion. A concurrent completion or recovery
  -- wins once; an old incident can never release a new worker's token.
  select * into a from luminar_media_internal.recovery_admission where singleton for update;
  if not found then return 'stale'; end if;
  select * into previous from luminar_media_internal.recovery_admission_incidents where incident_id=p_incident_id;
  if found then
    if previous.slot_sha256=p_slot_sha256 and previous.evidence_sha256=p_evidence_sha256
      and previous.reason=p_reason and previous.stopped_at=p_stopped_at then
      return 'already_recovered';
    end if;
    raise exception using errcode='22023',message='Recovery incident replay conflict';
  end if;
  if a.token is null or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(a.token::text,'UTF8')),'hex')<>p_slot_sha256 then
    return 'stale';
  end if;
  if a.enabled then raise exception using errcode='55000',message='Pause recovery admission first'; end if;
  recovered_at:=pg_catalog.clock_timestamp();
  if p_stopped_at<a.acquired_at or p_stopped_at>recovered_at then
    raise exception using errcode='22023',message='Invalid worker termination time';
  end if;
  insert into luminar_media_internal.recovery_admission_incidents(
    incident_id,slot_sha256,evidence_sha256,reason,slot_acquired_at,stopped_at,recorded_at,database_actor,preserved_after_key
  ) values (p_incident_id,p_slot_sha256,p_evidence_sha256,p_reason,a.acquired_at,p_stopped_at,recovered_at,current_user,a.after_key);
  -- No job, proof, reservation, ledger, provider, failure count or cursor
  -- mutation. Keep gate closed and preserve any longer existing cooldown.
  update luminar_media_internal.recovery_admission
    set token=null,acquired_at=null,next_eligible_at=greatest(a.next_eligible_at,recovered_at+interval '60 seconds')
    where singleton;
  return 'recovered';
end; $$;
revoke all on function luminar_media_internal.recover_orphaned_admission(uuid,text,text,text,timestamptz) from public,anon,authenticated,service_role;

-- ROLLBACK-ONLY: one durable recovery lane per account. Provisioning is owner-only,
-- disabled by default. No automatic takeover or global recovery dependency.
create table luminar_media_internal.account_recovery_admission (
  user_id uuid primary key references auth.users(id) on delete restrict,
  enabled boolean not null default false,
  token uuid,
  acquired_at timestamptz,
  after_key text check (after_key is null or after_key ~ '^[a-f0-9]{64}$'),
  failures integer not null default 0 check (failures between 0 and 5),
  next_eligible_at timestamptz not null default '-infinity',
  check ((token is null)=(acquired_at is null))
);
alter table luminar_media_internal.account_recovery_admission enable row level security;
revoke all on luminar_media_internal.account_recovery_admission from public,anon,authenticated,service_role;

create function luminar_media_internal.acquire_account_recovery_admission(p_user uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  -- Share locks coexist between accounts; only an administrative mode change
  -- takes an exclusive lock. No lock is held during external work.
  perform 1 from luminar_media_internal.recovery_execution_mode
    where singleton and mode='account' for share;
  if not found then return null; end if;
  -- Atomic conditional update serializes concurrent processes. No lock is
  -- held across HTTP calls; the durable opaque token is the admission fence.
  update luminar_media_internal.account_recovery_admission a
    set token=pg_catalog.gen_random_uuid(),acquired_at=pg_catalog.clock_timestamp()
    where a.user_id=p_user and a.enabled and a.token is null and a.next_eligible_at<=pg_catalog.clock_timestamp()
    returning pg_catalog.jsonb_build_object('token',a.token,'after',a.after_key) into result;
  return result;
end; $$;
revoke all on function luminar_media_internal.acquire_account_recovery_admission(uuid) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.acquire_account_recovery_admission(uuid) to service_role;

create function luminar_media_internal.complete_account_recovery_admission(p_user uuid,p_token uuid,p_outcome text,p_after text)
returns boolean language plpgsql security definer set search_path='' as $$
declare a luminar_media_internal.account_recovery_admission%rowtype;
  delay_seconds integer;
  next_failures integer;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Trusted media worker required'; end if;
  if p_user is null or p_token is null or p_outcome is null or p_outcome not in ('page','sweep','unavailable')
    or (p_after is not null and p_after !~ '^[a-f0-9]{64}$') then
    raise exception using errcode='22023',message='Invalid recovery completion';
  end if;
  select * into a from luminar_media_internal.account_recovery_admission where user_id=p_user for update;
  if not found or a.token is distinct from p_token then return false; end if;
  if (p_outcome='page' and (p_after is null or (a.after_key is not null and p_after<=a.after_key)))
    or (p_outcome='sweep' and p_after is not null)
    or (p_outcome='unavailable' and p_after is distinct from a.after_key) then
    raise exception using errcode='22023',message='Invalid recovery cursor';
  end if;
  -- Persist progress and cooldown in the same transaction as release.
  -- This also works if an operator closes the gate during a live attempt.
  next_failures:=case when p_outcome='unavailable' then least(5,a.failures+1) else 0 end;
  delay_seconds:=case when p_outcome='page' then 5 when p_outcome='sweep' then 60
    else case next_failures when 1 then 30 when 2 then 60 when 3 then 120 when 4 then 240 else 300 end end;
  update luminar_media_internal.account_recovery_admission set token=null,acquired_at=null,after_key=p_after,
    failures=next_failures,next_eligible_at=pg_catalog.clock_timestamp()+pg_catalog.make_interval(secs=>delay_seconds)
    where user_id=p_user;
  return true;
end; $$;
revoke all on function luminar_media_internal.complete_account_recovery_admission(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.complete_account_recovery_admission(uuid,uuid,text,text) to service_role;

create function public.acquire_shopee_media_account_recovery_admission(p_user uuid)
returns jsonb language sql security invoker set search_path='' as $$
  select luminar_media_internal.acquire_account_recovery_admission($1);
$$;
revoke all on function public.acquire_shopee_media_account_recovery_admission(uuid) from public,anon,authenticated,service_role;
grant execute on function public.acquire_shopee_media_account_recovery_admission(uuid) to service_role;
create function public.complete_shopee_media_account_recovery_admission(p_user uuid,p_token uuid,p_outcome text,p_after text)
returns boolean language sql security invoker set search_path='' as $$
  select luminar_media_internal.complete_account_recovery_admission($1,$2,$3,$4);
$$;
revoke all on function public.complete_shopee_media_account_recovery_admission(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.complete_shopee_media_account_recovery_admission(uuid,uuid,text,text) to service_role;


-- Administrative account provisioning and orphan recovery. This is only
-- direct owner SQL, with no public wrapper or service-role execution. New
-- entries are disabled; provisioning is never an implicit toggle or reset.
create function luminar_media_internal.provision_account_recovery_lane(p_user uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if current_user<>'postgres' or session_user<>'postgres' then
    raise exception using errcode='42501',message='Database administration required';
  end if;
  if p_user is null then raise exception using errcode='22023',message='Invalid recovery account'; end if;
  insert into luminar_media_internal.account_recovery_admission(user_id) values(p_user)
    on conflict(user_id) do nothing;
  return found;
end; $$;
revoke all on function luminar_media_internal.provision_account_recovery_lane(uuid) from public,anon,authenticated,service_role;

-- The incident is bound to the exact account and token digest. Independent
-- accounts do not share a row lock; no elapsed-time takeover or auto reopen.
create table luminar_media_internal.account_recovery_admission_incidents (
  incident_id uuid primary key,
  user_id uuid not null references luminar_media_internal.account_recovery_admission(user_id) on delete restrict,
  slot_sha256 text not null unique check (slot_sha256 ~ '^[a-f0-9]{64}$'),
  evidence_sha256 text not null check (evidence_sha256 ~ '^[a-f0-9]{64}$'),
  reason text not null check (reason in ('worker_terminated','lost_response_worker_terminated')),
  slot_acquired_at timestamptz not null,
  stopped_at timestamptz not null,
  recorded_at timestamptz not null,
  database_actor name not null,
  preserved_after_key text check (preserved_after_key is null or preserved_after_key ~ '^[a-f0-9]{64}$'),
  check (slot_acquired_at<=stopped_at and stopped_at<=recorded_at)
);
alter table luminar_media_internal.account_recovery_admission_incidents enable row level security;
revoke all on luminar_media_internal.account_recovery_admission_incidents from public,anon,authenticated,service_role;

-- Defense in depth against accidental changes; the database owner can still
-- alter the schema. This is not a tamper-proof external audit repository.
create trigger account_recovery_incidents_append_only
before update or delete or truncate on luminar_media_internal.account_recovery_admission_incidents
for each statement execute function luminar_media_internal.reject_recovery_incident_mutation();

create function luminar_media_internal.recover_orphaned_account_admission(
  p_user uuid,p_incident_id uuid,p_slot_sha256 text,p_evidence_sha256 text,p_reason text,p_stopped_at timestamptz
) returns text language plpgsql security invoker set search_path='' as $$
declare a luminar_media_internal.account_recovery_admission%rowtype;
  previous luminar_media_internal.account_recovery_admission_incidents%rowtype;
  recovered_at timestamptz;
begin
  -- A service role key or tenant admin cannot attest to infrastructure
  -- termination. Direct owner SQL only, not a security definer or public RPC.
  if current_user<>'postgres' or session_user<>'postgres' then
    raise exception using errcode='42501',message='Database administration required';
  end if;
  if p_user is null or p_incident_id is null or p_slot_sha256 is null or p_slot_sha256 !~ '^[a-f0-9]{64}$'
    or p_evidence_sha256 is null or p_evidence_sha256 !~ '^[a-f0-9]{64}$'
    or p_reason is null or p_reason not in ('worker_terminated','lost_response_worker_terminated')
    or p_stopped_at is null or not pg_catalog.isfinite(p_stopped_at) then
    raise exception using errcode='22023',message='Invalid recovery incident';
  end if;
  -- Same row lock as normal completion. A concurrent completion or recovery
  -- wins once; an old incident can never release a new worker's token.
  select * into a from luminar_media_internal.account_recovery_admission where user_id=p_user for update;
  if not found then return 'stale'; end if;
  select * into previous from luminar_media_internal.account_recovery_admission_incidents where incident_id=p_incident_id;
  if found then
    if previous.user_id=p_user and previous.slot_sha256=p_slot_sha256 and previous.evidence_sha256=p_evidence_sha256
      and previous.reason=p_reason and previous.stopped_at=p_stopped_at then
      return 'already_recovered';
    end if;
    raise exception using errcode='22023',message='Recovery incident replay conflict';
  end if;
  if a.token is null or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(a.token::text,'UTF8')),'hex')<>p_slot_sha256 then
    return 'stale';
  end if;
  if a.enabled then raise exception using errcode='55000',message='Pause recovery admission first'; end if;
  recovered_at:=pg_catalog.clock_timestamp();
  if p_stopped_at<a.acquired_at or p_stopped_at>recovered_at then
    raise exception using errcode='22023',message='Invalid worker termination time';
  end if;
  insert into luminar_media_internal.account_recovery_admission_incidents(
    incident_id,user_id,slot_sha256,evidence_sha256,reason,slot_acquired_at,stopped_at,recorded_at,database_actor,preserved_after_key
  ) values (p_incident_id,p_user,p_slot_sha256,p_evidence_sha256,p_reason,a.acquired_at,p_stopped_at,recovered_at,current_user,a.after_key);
  -- No job, proof, reservation, ledger, provider, failure count or cursor
  -- mutation. Keep gate closed and preserve any longer existing cooldown.
  update luminar_media_internal.account_recovery_admission
    set token=null,acquired_at=null,next_eligible_at=greatest(a.next_eligible_at,recovered_at+interval '60 seconds')
    where user_id=p_user;
  return 'recovered';
end; $$;
revoke all on function luminar_media_internal.recover_orphaned_account_admission(uuid,uuid,text,text,text,timestamptz) from public,anon,authenticated,service_role;


-- Owner-only compare-and-set. Switching always passes through disabled.
-- An acquired token is never discarded by a mode change; drain or resolve it
-- using the existing completion/incident procedures before opening any mode.
create function luminar_media_internal.set_recovery_execution_mode(p_expected text,p_target text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v_mode text;
begin
  if current_user<>'postgres' or session_user<>'postgres' then
    raise exception using errcode='42501',message='Database administration required';
  end if;
  -- Token checks must observe commits made before the administrative lock was
  -- acquired, not an earlier repeatable-read transaction snapshot.
  if pg_catalog.current_setting('transaction_isolation')<>'read committed' then
    raise exception using errcode='25001',message='Recovery mode changes require READ COMMITTED';
  end if;
  if p_expected is null or p_target is null
    or p_expected not in ('disabled','legacy','account') or p_target not in ('disabled','legacy','account')
    or p_expected=p_target or (p_expected<>'disabled' and p_target<>'disabled') then
    raise exception using errcode='22023',message='Invalid recovery mode transition';
  end if;
  select mode into v_mode from luminar_media_internal.recovery_execution_mode where singleton for update;
  if not found or v_mode is distinct from p_expected then return false; end if;
  if p_target<>'disabled' and (
    exists(select 1 from luminar_media_internal.recovery_admission where token is not null)
    or exists(select 1 from luminar_media_internal.account_recovery_admission where token is not null)
  ) then
    raise exception using errcode='55000',message='Recovery tokens must be drained first';
  end if;
  update luminar_media_internal.recovery_execution_mode set mode=p_target where singleton;
  return true;
end; $$;
revoke all on function luminar_media_internal.set_recovery_execution_mode(text,text) from public,anon,authenticated,service_role;
