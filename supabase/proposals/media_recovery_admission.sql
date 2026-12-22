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
