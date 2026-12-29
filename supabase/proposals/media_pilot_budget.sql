-- Disposable proposal only. No hosted activation or provider authorization.
-- USD holds are separate from customer credits; no automatic recycling.
create table luminar_media_internal.pilot_budget_issuance (
  singleton boolean primary key check(singleton),
  revision bigint not null check(revision>=0)
);
insert into luminar_media_internal.pilot_budget_issuance values(true,0);
create table luminar_media_internal.pilot_budgets (
  plan_sha256 text primary key check(plan_sha256 ~ '^[a-f0-9]{64}$'),
  approval_sha256 text not null unique check(approval_sha256 ~ '^[a-f0-9]{64}$'),
  review_id uuid not null unique,
  project_ref text not null,
  manifest text not null,
  expires_at timestamptz not null,
  budget_micros bigint not null,
  prior_exposure_micros bigint not null,
  other_costs_micros bigint not null,
  created_at timestamptz not null,
  check(budget_micros>0 and prior_exposure_micros>=0 and other_costs_micros>=0)
);
create table luminar_media_internal.pilot_budget_quotes (
  plan_sha256 text not null references luminar_media_internal.pilot_budgets on delete restrict,
  provider text not null,
  maximum_micros bigint not null check(maximum_micros>0),
  max_attempts integer not null check(max_attempts between 1 and 500),
  primary key(plan_sha256,provider)
);
create table luminar_media_internal.pilot_budget_allocations (
  job_key text primary key references luminar_media_internal.jobs on delete restrict,
  plan_sha256 text not null,
  provider text not null,
  user_id uuid not null,
  request_sha256 text not null check(request_sha256 ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  maximum_micros bigint not null check(maximum_micros>0),
  foreign key(plan_sha256,provider) references luminar_media_internal.pilot_budget_quotes on delete restrict,
  unique(job_key,provider,request_sha256,expires_at)
);
alter table luminar_media_internal.video_submission_grants add constraint video_grant_budget_fk
  foreign key(job_key,provider,request_sha256,expires_at) references luminar_media_internal.pilot_budget_allocations(job_key,provider,request_sha256,expires_at) on delete restrict;
alter table luminar_media_internal.image_submission_grants add constraint image_grant_budget_fk
  foreign key(job_key,provider,request_sha256,expires_at) references luminar_media_internal.pilot_budget_allocations(job_key,provider,request_sha256,expires_at) on delete restrict;
alter table luminar_media_internal.pilot_budget_issuance enable row level security;
alter table luminar_media_internal.pilot_budgets enable row level security;
alter table luminar_media_internal.pilot_budget_quotes enable row level security;
alter table luminar_media_internal.pilot_budget_allocations enable row level security;
revoke all on luminar_media_internal.pilot_budget_issuance,luminar_media_internal.pilot_budgets,luminar_media_internal.pilot_budget_quotes,
  luminar_media_internal.pilot_budget_allocations from public,anon,authenticated,service_role;

create function luminar_media_internal.pilot_budget_integer(v jsonb,lo bigint,hi bigint) returns bigint
language plpgsql immutable security invoker set search_path='' as $$
declare n numeric;
begin
  if pg_catalog.jsonb_typeof(v) is distinct from 'number' then raise exception 'invalid pilot number' using errcode='22023'; end if;
  n:=(v #>> '{}')::numeric;
  if n<>pg_catalog.trunc(n) or n<lo or n>hi then raise exception 'invalid pilot number' using errcode='22023'; end if;
  return n::bigint;
end $$;
create function luminar_media_internal.pilot_budget_date(v jsonb) returns timestamptz
language plpgsql stable security invoker set search_path='' as $$
declare d timestamptz;
begin
  if pg_catalog.jsonb_typeof(v) is distinct from 'string' or (v #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$' then
    raise exception 'invalid pilot date' using errcode='22023';
  end if;
  d:=(v #>> '{}')::timestamptz;
  if pg_catalog.to_char(d at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') <> (v #>> '{}') then
    raise exception 'invalid pilot date' using errcode='22023';
  end if;
  return d;
end $$;

-- Operator attestation hash is NOT a verified founder signature or invoice.
-- Issuance is one transaction; runtime consumes the existing job-local grant.
create function luminar_media_internal.provision_pilot_budget(p_manifest text,p_plan_sha text,p_approval_sha text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  m jsonb; q jsonb; item jsonb; j luminar_media_internal.jobs%rowtype;
  quote_row luminar_media_internal.pilot_budget_quotes%rowtype;
  at_time timestamptz:=pg_catalog.clock_timestamp(); expiry timestamptz; reviewed timestamptz; validity timestamptz;
  max_safe constant bigint:=9007199254740991;
  budget bigint; prior bigint; other bigint; account_cap bigint; account_attempts bigint;
  provider_name text; action_name text; profile_name text;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  if p_manifest is null or pg_catalog.octet_length(p_manifest)>262144 or p_plan_sha is null
    or p_plan_sha !~ '^[a-f0-9]{64}$' or p_approval_sha is null or p_approval_sha !~ '^[a-f0-9]{64}$'
    or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_manifest,'UTF8')),'hex')<>p_plan_sha then
    raise exception 'invalid pilot digest' using errcode='22023';
  end if;
  m:=p_manifest::jsonb;
  if pg_catalog.jsonb_typeof(m) is distinct from 'object' or not (m ?& array['version','mode','currency','reviewId','projectRef','expiresAt','budgetMicros','priorExposureMicros','otherCostsMicros','maxAttemptsPerAccount','maxMicrosPerAccount','quotes','jobs']) then
    raise exception 'invalid pilot manifest' using errcode='22023';
  end if;
  if (select count(*) from pg_catalog.jsonb_object_keys(m))<>13 or m->'version' is distinct from '1'::jsonb
    or m->'mode' is distinct from '"budget_review_only"'::jsonb or m->'currency' is distinct from '"USD"'::jsonb
    or pg_catalog.jsonb_typeof(m->'projectRef') is distinct from 'string' or m->>'projectRef' !~ '^[a-z0-9]{20}$'
    or m->>'projectRef'='iyckoxyjjnsuaykcjzee' or pg_catalog.jsonb_typeof(m->'reviewId') is distinct from 'string'
    or m->>'reviewId' !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
    or pg_catalog.jsonb_typeof(m->'quotes') is distinct from 'array' or pg_catalog.jsonb_typeof(m->'jobs') is distinct from 'array' then
    raise exception 'invalid pilot manifest' using errcode='22023';
  end if;
  if pg_catalog.jsonb_array_length(m->'quotes') not between 1 and 3 or pg_catalog.jsonb_array_length(m->'jobs') not between 1 and 500 then
    raise exception 'invalid pilot size' using errcode='22023';
  end if;
  expiry:=luminar_media_internal.pilot_budget_date(m->'expiresAt');
  if expiry<=at_time then raise exception 'expired pilot' using errcode='22023'; end if;
  budget:=luminar_media_internal.pilot_budget_integer(m->'budgetMicros',1,max_safe);
  prior:=luminar_media_internal.pilot_budget_integer(m->'priorExposureMicros',0,max_safe);
  other:=luminar_media_internal.pilot_budget_integer(m->'otherCostsMicros',0,max_safe);
  account_cap:=luminar_media_internal.pilot_budget_integer(m->'maxMicrosPerAccount',1,max_safe);
  account_attempts:=luminar_media_internal.pilot_budget_integer(m->'maxAttemptsPerAccount',1,500);
  -- Serialize only administrative issuance (never dispatch or recovery).
  -- Earlier holds remain outstanding even after expiry or consumed grants.
  -- A write (not just an advisory lock) forces stale repeatable-read
  -- snapshots to abort instead of issuing against an old exposure total.
  update luminar_media_internal.pilot_budget_issuance set revision=revision+1 where singleton;
  if not found then raise exception 'pilot issuance unavailable' using errcode='22023'; end if;
  insert into luminar_media_internal.pilot_budgets values(p_plan_sha,p_approval_sha,(m->>'reviewId')::uuid,m->>'projectRef',p_manifest,expiry,budget,prior,other,at_time);
  for q in select value from pg_catalog.jsonb_array_elements(m->'quotes') loop
    if pg_catalog.jsonb_typeof(q) is distinct from 'object' or not(q ?& array['provider','profile','maximumMicrosPerAttempt','maxAttempts','reviewedAt','validUntil','evidenceSha256']) then
      raise exception 'invalid pilot quote' using errcode='22023';
    end if;
    provider_name:=q->>'provider';
    profile_name:=case provider_name when 'fal-flux-schnell' then 'image-576x1024-jpeg-4steps'
      when 'grok-imagine-video-1.5-lite' then 'video-8s-9x16-480p-silent'
      when 'fal-minimax-h3-max' then 'video-8s-9x16-480p-silent' end;
    if (select count(*) from pg_catalog.jsonb_object_keys(q))<>7 or profile_name is null
      or q->>'profile' is distinct from profile_name or pg_catalog.jsonb_typeof(q->'evidenceSha256') is distinct from 'string'
      or q->>'evidenceSha256' !~ '^[a-f0-9]{64}$' then raise exception 'invalid pilot quote' using errcode='22023'; end if;
    reviewed:=luminar_media_internal.pilot_budget_date(q->'reviewedAt');
    validity:=luminar_media_internal.pilot_budget_date(q->'validUntil');
    if reviewed>at_time or validity<=at_time or validity<expiry or validity<=reviewed then raise exception 'invalid quote validity' using errcode='22023'; end if;
    insert into luminar_media_internal.pilot_budget_quotes values(p_plan_sha,provider_name,
      luminar_media_internal.pilot_budget_integer(q->'maximumMicrosPerAttempt',1,max_safe),
      luminar_media_internal.pilot_budget_integer(q->'maxAttempts',1,500));
  end loop;
  for item in select value from pg_catalog.jsonb_array_elements(m->'jobs') order by value->>'jobKey' loop
    if pg_catalog.jsonb_typeof(item) is distinct from 'object' or not(item ?& array['accountId','jobKey','provider','requestSha256']) then
      raise exception 'invalid pilot job' using errcode='22023';
    end if;
    if (select count(*) from pg_catalog.jsonb_object_keys(item))<>4 or pg_catalog.jsonb_typeof(item->'accountId') is distinct from 'string'
      or item->>'accountId' !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
      or pg_catalog.jsonb_typeof(item->'jobKey') is distinct from 'string' or item->>'jobKey' !~ '^[a-f0-9]{64}$'
      or pg_catalog.jsonb_typeof(item->'requestSha256') is distinct from 'string' or item->>'requestSha256' !~ '^[a-f0-9]{64}$' then
      raise exception 'invalid pilot job' using errcode='22023';
    end if;
    provider_name:=item->>'provider';
    action_name:=case provider_name when 'fal-flux-schnell' then 'affiliate.shopee.image.generate'
      when 'grok-imagine-video-1.5-lite' then 'affiliate.shopee.video.grok_lite.generate'
      when 'fal-minimax-h3-max' then 'affiliate.shopee.video.minimax.generate' end;
    select * into quote_row from luminar_media_internal.pilot_budget_quotes where plan_sha256=p_plan_sha and provider=provider_name;
    if not found then raise exception 'missing pilot quote' using errcode='22023'; end if;
    select * into j from luminar_media_internal.jobs where job_key=item->>'jobKey' for update;
    if not found or j.user_id is distinct from (item->>'accountId')::uuid or j.action_key is distinct from action_name
      or j.status not in ('reserved','dispatching') or exists(select 1 from luminar_media_internal.dispatches where job_key=j.job_key) then
      raise exception 'pilot job mismatch' using errcode='22023';
    end if;
    insert into luminar_media_internal.pilot_budget_allocations values(j.job_key,p_plan_sha,provider_name,j.user_id,item->>'requestSha256',expiry,quote_row.maximum_micros);
    if provider_name='fal-flux-schnell' then
      insert into luminar_media_internal.image_submission_grants(job_key,provider,request_sha256,expires_at) values(j.job_key,provider_name,item->>'requestSha256',expiry);
    else
      insert into luminar_media_internal.video_submission_grants(job_key,provider,request_sha256,expires_at) values(j.job_key,provider_name,item->>'requestSha256',expiry);
    end if;
  end loop;
  if exists(select 1 from luminar_media_internal.pilot_budgets where project_ref<>m->>'projectRef')
    or prior < coalesce((select max(pb.prior_exposure_micros::numeric+pb.other_costs_micros+
       (select sum(pa.maximum_micros) from luminar_media_internal.pilot_budget_allocations pa where pa.plan_sha256=pb.plan_sha256))
       from luminar_media_internal.pilot_budgets pb where pb.plan_sha256<>p_plan_sha),0) then
    raise exception 'pilot prior exposure understated or project changed' using errcode='22023';
  end if;
  if (select sum(maximum_micros) from luminar_media_internal.pilot_budget_allocations where plan_sha256=p_plan_sha)+prior+other>budget
    or exists(select 1 from luminar_media_internal.pilot_budget_allocations where plan_sha256=p_plan_sha group by user_id having count(*)>account_attempts or sum(maximum_micros)>account_cap)
    or exists(select 1 from luminar_media_internal.pilot_budget_quotes pq left join luminar_media_internal.pilot_budget_allocations pa
      on pa.plan_sha256=pq.plan_sha256 and pa.provider=pq.provider where pq.plan_sha256=p_plan_sha
      group by pq.provider,pq.max_attempts having count(pa.job_key) not between 1 and pq.max_attempts)
    or expiry<=pg_catalog.clock_timestamp() then
    raise exception 'pilot budget exceeded or expired' using errcode='22023';
  end if;
  return true;
end $$;
revoke all on function luminar_media_internal.pilot_budget_integer(jsonb,bigint,bigint),
  luminar_media_internal.pilot_budget_date(jsonb),luminar_media_internal.provision_pilot_budget(text,text,text)
  from public,anon,authenticated,service_role;
