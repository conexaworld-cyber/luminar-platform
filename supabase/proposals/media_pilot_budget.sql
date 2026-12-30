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
  recognized_overage_micros bigint not null check(recognized_overage_micros between 0 and 9007199254740991),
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
-- Private, operator-reviewed statement totals. One terminal financial
-- observation per job; a provider invoice may cover multiple distinct items.
-- A hash does not authenticate the external source or authorize payment.
create table luminar_media_internal.pilot_cost_reviews (
  job_key text primary key references luminar_media_internal.pilot_budget_allocations on delete restrict,
  review_id uuid not null unique,
  provider text not null,
  billing_namespace text not null check(billing_namespace in ('xai','fal')),
  request_id text not null check(request_id ~ '^[A-Za-z0-9_.:-]{1,160}$'),
  charge_ref_sha256 text not null check(charge_ref_sha256 ~ '^[a-f0-9]{64}$'),
  evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
  source text not null check(source in ('submission_receipt','dispatch_reconciliation')),
  reported_micros bigint not null check(reported_micros between 0 and 9007199254740991),
  maximum_micros bigint not null check(maximum_micros>0),
  recorded_at timestamptz not null default pg_catalog.clock_timestamp(),
  unique(billing_namespace,charge_ref_sha256),
  unique(job_key,review_id)
);
alter table luminar_media_internal.pilot_cost_reviews enable row level security;
revoke all on luminar_media_internal.pilot_cost_reviews from public,anon,authenticated,service_role;
create function luminar_media_internal.reject_pilot_cost_review_mutation()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  raise exception 'pilot cost review is append-only' using errcode='55000';
end $$;
revoke all on function luminar_media_internal.reject_pilot_cost_review_mutation() from public,anon,authenticated,service_role;
create trigger pilot_cost_review_append_only before update or delete or truncate
  on luminar_media_internal.pilot_cost_reviews for each statement
  execute function luminar_media_internal.reject_pilot_cost_review_mutation();

-- Accepting a reviewed overage is an explicit administrative incident
-- resolution, not a refund, payment, verified signature or price change.
-- Only this append-only acceptance path can remove the issuance blocker.
create table luminar_media_internal.pilot_cost_resolutions (
  job_key text primary key,
  cost_review_id uuid not null unique,
  resolution_id uuid not null unique,
  evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
  acceptance_sha256 text not null unique check(acceptance_sha256 ~ '^[a-f0-9]{64}$'),
  excess_micros bigint not null check(excess_micros>0),
  recorded_at timestamptz not null default pg_catalog.clock_timestamp(),
  foreign key(job_key,cost_review_id) references luminar_media_internal.pilot_cost_reviews(job_key,review_id) on delete restrict,
  check(resolution_id<>cost_review_id and evidence_sha256<>acceptance_sha256)
);
alter table luminar_media_internal.pilot_cost_resolutions enable row level security;
revoke all on luminar_media_internal.pilot_cost_resolutions from public,anon,authenticated,service_role;
create trigger pilot_cost_resolution_append_only before update or delete or truncate
  on luminar_media_internal.pilot_cost_resolutions for each statement
  execute function luminar_media_internal.reject_pilot_cost_review_mutation();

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
  overage_total numeric;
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
  -- An audited overage is a stop signal, never a silent new budget or
  -- an automatic debit/release. Existing grants are not modified.
  if exists(select 1 from luminar_media_internal.pilot_cost_reviews r
    where r.reported_micros>r.maximum_micros and not exists(
      select 1 from luminar_media_internal.pilot_cost_resolutions x where x.job_key=r.job_key
        and x.cost_review_id=r.review_id and x.excess_micros=r.reported_micros-r.maximum_micros)) then
    raise exception 'pilot cost overage requires review' using errcode='55000';
  end if;
  -- Never reuse an incident acceptance as a new budget attestation.
  if exists(select 1 from luminar_media_internal.pilot_cost_resolutions where acceptance_sha256=p_approval_sha) then
    raise exception 'pilot approval already used for cost resolution' using errcode='22023';
  end if;
  -- All positive surprises remain in the conservative exposure, forever.
  -- Each issued batch records the cumulative overage included in its floor,
  -- so an already recognized excess cannot be charged to that floor twice.
  select coalesce(sum(reported_micros::numeric-maximum_micros),0) into overage_total
    from luminar_media_internal.pilot_cost_reviews where reported_micros>maximum_micros;
  if overage_total>prior then raise exception 'pilot prior exposure understates cost excess' using errcode='22023'; end if;
  insert into luminar_media_internal.pilot_budgets(plan_sha256,approval_sha256,review_id,project_ref,manifest,expires_at,
    budget_micros,prior_exposure_micros,other_costs_micros,created_at,recognized_overage_micros)
    values(p_plan_sha,p_approval_sha,(m->>'reviewId')::uuid,m->>'projectRef',p_manifest,expiry,budget,prior,other,at_time,overage_total);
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
       (select sum(pa.maximum_micros) from luminar_media_internal.pilot_budget_allocations pa where pa.plan_sha256=pb.plan_sha256)
       +overage_total-pb.recognized_overage_micros)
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

-- Financial review is independent of customer credit settlement and media
-- success. Only a consumed, exact grant plus a bound, evidenced dispatch is
-- eligible. No lookup by prompt, output, account similarity or amount.
create function luminar_media_internal.record_pilot_cost_review(
  p_job text,p_provider text,p_request_id text,p_review uuid,p_charge_ref_sha text,
  p_evidence_sha text,p_currency text,p_amount_micros numeric
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
  a luminar_media_internal.pilot_budget_allocations%rowtype;
  previous luminar_media_internal.pilot_cost_reviews%rowtype;
  namespace_name text; receipt_source text; used_at timestamptz;
begin
  if current_user<>'postgres' or session_user<>'postgres' then
    raise exception 'operator required' using errcode='42501';
  end if;
  if p_job is null or p_job !~ '^[a-f0-9]{64}$' or p_provider is null
    or p_request_id is null or p_request_id !~ '^[A-Za-z0-9_.:-]{1,160}$'
    or p_review is null or p_charge_ref_sha is null or p_charge_ref_sha !~ '^[a-f0-9]{64}$'
    or p_evidence_sha is null or p_evidence_sha !~ '^[a-f0-9]{64}$'
    or p_currency is distinct from 'USD' or p_amount_micros is null
    or p_amount_micros<0 or p_amount_micros>9007199254740991 or p_amount_micros<>pg_catalog.trunc(p_amount_micros) then
    raise exception 'invalid pilot cost review' using errcode='22023';
  end if;
  namespace_name:=case p_provider when 'grok-imagine-video-1.5-lite' then 'xai'
    when 'fal-minimax-h3-max' then 'fal' when 'fal-flux-schnell' then 'fal' end;
  if namespace_name is null then raise exception 'unknown pilot provider' using errcode='22023'; end if;
  -- Same administrative write lock as issuance: a concurrent overage
  -- cannot be missed through an old repeatable-read snapshot. No normal
  -- dispatch, polling, recovery or customer credit path takes this lock.
  update luminar_media_internal.pilot_budget_issuance set revision=revision+1 where singleton;
  if not found then raise exception 'pilot issuance unavailable' using errcode='22023'; end if;
  select * into a from luminar_media_internal.pilot_budget_allocations where job_key=p_job;
  if not found or a.provider is distinct from p_provider then raise exception 'pilot allocation mismatch' using errcode='22023'; end if;
  perform 1 from luminar_media_internal.jobs where job_key=p_job for update;
  if not found then raise exception 'pilot job missing' using errcode='22023'; end if;
  select * into previous from luminar_media_internal.pilot_cost_reviews where job_key=p_job;
  if found then
    if previous.review_id=p_review and previous.provider=p_provider and previous.request_id=p_request_id
      and previous.charge_ref_sha256=p_charge_ref_sha and previous.evidence_sha256=p_evidence_sha
      and previous.reported_micros=p_amount_micros then
      -- No additional financial row; the administrative revision advances
      -- on a successful replay as a transaction fence only.
      return false;
    end if;
    raise exception 'pilot cost review conflicts' using errcode='22023';
  end if;
  perform 1 from luminar_media_internal.dispatches where job_key=p_job and provider=p_provider and request_id=p_request_id;
  if not found then raise exception 'pilot dispatch not bound' using errcode='22023'; end if;
  if p_provider='fal-flux-schnell' then
    select consumed_at into used_at from luminar_media_internal.image_submission_grants
      where job_key=p_job and provider=p_provider and request_sha256=a.request_sha256 and expires_at=a.expires_at;
    if exists(select 1 from luminar_media_internal.image_submission_receipts
      where job_key=p_job and provider=p_provider and request_id=p_request_id and request_sha256=a.request_sha256) then
      receipt_source:='submission_receipt';
    end if;
  else
    select consumed_at into used_at from luminar_media_internal.video_submission_grants
      where job_key=p_job and provider=p_provider and request_sha256=a.request_sha256 and expires_at=a.expires_at;
    if exists(select 1 from luminar_media_internal.video_submission_receipts
      where job_key=p_job and provider=p_provider and request_id=p_request_id and request_sha256=a.request_sha256) then
      receipt_source:='submission_receipt';
    end if;
  end if;
  if used_at is null then raise exception 'pilot grant not consumed' using errcode='22023'; end if;
  if receipt_source is null and exists(select 1 from luminar_media_internal.dispatch_reconciliations
    where job_key=p_job and provider=p_provider and request_id=p_request_id) then
    receipt_source:='dispatch_reconciliation';
  end if;
  if receipt_source is null then raise exception 'pilot dispatch evidence missing' using errcode='22023'; end if;
  insert into luminar_media_internal.pilot_cost_reviews(job_key,review_id,provider,billing_namespace,
    request_id,charge_ref_sha256,evidence_sha256,source,reported_micros,maximum_micros)
    values(p_job,p_review,p_provider,namespace_name,p_request_id,p_charge_ref_sha,p_evidence_sha,
      receipt_source,p_amount_micros::bigint,a.maximum_micros);
  return true;
end $$;
revoke all on function luminar_media_internal.record_pilot_cost_review(text,text,text,uuid,text,text,text,numeric)
  from public,anon,authenticated,service_role;

-- Acknowledge the exact positive cost difference with *new* evidence and
-- a separate acceptance digest, without changing the original review.
-- The hash is only an operator attestation and must be independently
-- verified before hosted activation. No correction/refund path is implied.
create function luminar_media_internal.resolve_pilot_cost_overage(
  p_job text,p_cost_review uuid,p_resolution uuid,p_expected_excess numeric,
  p_evidence_sha text,p_acceptance_sha text
) returns boolean language plpgsql security invoker set search_path='' as $$
declare r luminar_media_internal.pilot_cost_reviews%rowtype;
  existing luminar_media_internal.pilot_cost_resolutions%rowtype;
begin
  if current_user<>'postgres' or session_user<>'postgres' then
    raise exception 'operator required' using errcode='42501';
  end if;
  if p_job is null or p_job !~ '^[a-f0-9]{64}$' or p_cost_review is null
    or p_resolution is null or p_resolution=p_cost_review or p_expected_excess is null
    or p_expected_excess<=0 or p_expected_excess>9007199254740991 or p_expected_excess<>pg_catalog.trunc(p_expected_excess)
    or p_evidence_sha is null or p_evidence_sha !~ '^[a-f0-9]{64}$'
    or p_acceptance_sha is null or p_acceptance_sha !~ '^[a-f0-9]{64}$' or p_evidence_sha=p_acceptance_sha then
    raise exception 'invalid pilot overage resolution' using errcode='22023';
  end if;
  -- The same transaction fence used by issuance and cost review prevents
  -- stale snapshots or a concurrent unresolved excess being overlooked.
  update luminar_media_internal.pilot_budget_issuance set revision=revision+1 where singleton;
  if not found then raise exception 'pilot issuance unavailable' using errcode='22023'; end if;
  select * into r from luminar_media_internal.pilot_cost_reviews where job_key=p_job;
  if not found or r.review_id is distinct from p_cost_review or r.reported_micros<=r.maximum_micros
    or r.reported_micros-r.maximum_micros<>p_expected_excess or r.evidence_sha256=p_evidence_sha
    or r.evidence_sha256=p_acceptance_sha or r.charge_ref_sha256 in (p_evidence_sha,p_acceptance_sha) then
    raise exception 'pilot overage evidence mismatch' using errcode='22023';
  end if;
  select * into existing from luminar_media_internal.pilot_cost_resolutions where job_key=p_job;
  if found then
    if existing.cost_review_id=p_cost_review and existing.resolution_id=p_resolution
      and existing.excess_micros=p_expected_excess and existing.evidence_sha256=p_evidence_sha
      and existing.acceptance_sha256=p_acceptance_sha then return false; end if;
    raise exception 'pilot overage resolution conflicts' using errcode='22023';
  end if;
  if exists(select 1 from luminar_media_internal.pilot_budgets where approval_sha256=p_acceptance_sha) then
    raise exception 'pilot acceptance already used for budget' using errcode='22023';
  end if;
  insert into luminar_media_internal.pilot_cost_resolutions(job_key,cost_review_id,resolution_id,
    evidence_sha256,acceptance_sha256,excess_micros)
    values(p_job,p_cost_review,p_resolution,p_evidence_sha,p_acceptance_sha,p_expected_excess::bigint);
  return true;
end $$;
revoke all on function luminar_media_internal.resolve_pilot_cost_overage(text,uuid,uuid,numeric,text,text)
  from public,anon,authenticated,service_role;

-- Never present a consumed grant as a confirmed charge. The operator review
-- is an attestation, not authenticated billing data. All reservations remain
-- held even when the reviewed amount is zero or less than the quoted cap.
create view luminar_media_internal.pilot_cost_review_status with (security_invoker=true) as
select a.job_key,a.plan_sha256,a.provider,a.user_id,a.maximum_micros,
  coalesce(v.consumed_at,i.consumed_at) as consumed_at,
  r.reported_micros,r.recorded_at as reviewed_at,
  case when r.reported_micros>a.maximum_micros and x.job_key is not null then 'reviewed_over_cap_accepted'
       when r.reported_micros>a.maximum_micros then 'reviewed_over_cap'
       when r.job_key is not null then 'reviewed_within_cap'
       when coalesce(v.consumed_at,i.consumed_at) is not null then 'possible_charge'
       else 'not_consumed' end as cost_state,
  x.resolution_id,x.excess_micros,x.recorded_at as resolved_at
from luminar_media_internal.pilot_budget_allocations a
left join luminar_media_internal.video_submission_grants v on v.job_key=a.job_key
left join luminar_media_internal.image_submission_grants i on i.job_key=a.job_key
left join luminar_media_internal.pilot_cost_reviews r on r.job_key=a.job_key
left join luminar_media_internal.pilot_cost_resolutions x on x.job_key=r.job_key
  and x.cost_review_id=r.review_id and x.excess_micros=r.reported_micros-r.maximum_micros;
revoke all on luminar_media_internal.pilot_cost_review_status from public,anon,authenticated,service_role;

-- Prepared, private administrative reads. No provider call, secret, proof of
-- ownership of the external account, cost review or user credit movement.
-- The original dispatch and consumed budget grant determine identity and cap.
create function luminar_media_internal.pilot_fal_dispatch_binding(p_job text,p_user uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare binding jsonb;
begin
  if current_user<>'postgres' or session_user<>'postgres' then
    raise exception 'operator required' using errcode='42501';
  end if;
  with grants as (
    select job_key,provider,request_sha256,expires_at,consumed_at from luminar_media_internal.video_submission_grants
      where job_key=p_job and provider='fal-minimax-h3-max'
    union all
    select job_key,provider,request_sha256,expires_at,consumed_at from luminar_media_internal.image_submission_grants
      where job_key=p_job and provider='fal-flux-schnell'
  ), receipts as (
    select job_key,provider,request_id,request_sha256,response_sha256 from luminar_media_internal.video_submission_receipts
      where job_key=p_job and provider='fal-minimax-h3-max'
    union all
    select job_key,provider,request_id,request_sha256,response_sha256 from luminar_media_internal.image_submission_receipts
      where job_key=p_job and provider='fal-flux-schnell'
  )
  select pg_catalog.jsonb_build_object(
    'jobKey',a.job_key,'userId',j.user_id,'workspaceId',j.workspace_id,'projectRef',b.project_ref,
    'planSha256',a.plan_sha256,'provider',a.provider,'requestId',d.request_id,
    'requestSha256',a.request_sha256,'maximumMicros',a.maximum_micros,'consumedAt',pg_catalog.to_char(g.consumed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'source',case when r.job_key is not null then 'submission_receipt' else 'dispatch_reconciliation' end,
    'dispatchEvidenceSha256',coalesce(r.response_sha256,x.evidence_sha256))
  into binding
  from luminar_media_internal.pilot_budget_allocations a
  join luminar_media_internal.pilot_budgets b on b.plan_sha256=a.plan_sha256
  join luminar_media_internal.jobs j on j.job_key=a.job_key and j.user_id=a.user_id
  join luminar_media_internal.dispatches d on d.job_key=a.job_key and d.provider=a.provider
  join grants g on g.job_key=a.job_key and g.provider=a.provider
    and g.request_sha256=a.request_sha256 and g.expires_at=a.expires_at
  left join receipts r on r.job_key=a.job_key and r.provider=a.provider
    and r.request_id=d.request_id and r.request_sha256=a.request_sha256
  left join luminar_media_internal.dispatch_reconciliations x on x.job_key=a.job_key
    and x.provider=a.provider and x.request_id=d.request_id
  where a.job_key=p_job and j.user_id=p_user
    and g.consumed_at is not null
    and d.request_id ~ '^[A-Za-z0-9_-]{1,160}$'
    and a.maximum_micros between 1 and 9007199254740991
    and ((a.provider='fal-minimax-h3-max' and j.action_key='affiliate.shopee.video.minimax.generate')
      or (a.provider='fal-flux-schnell' and j.action_key='affiliate.shopee.image.generate'
        and d.request_id ~* '^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'))
    and (r.job_key is not null or x.job_key is not null)
    -- A shared fal charge reference must not resolve to two jobs, even across models.
    and not exists(select 1 from luminar_media_internal.dispatches other
      where other.provider in ('fal-minimax-h3-max','fal-flux-schnell')
        and other.request_id=d.request_id and other.job_key<>d.job_key);
  if binding is null then raise exception 'fal dispatch binding unavailable' using errcode='22023'; end if;
  return binding;
end $$;
revoke all on function luminar_media_internal.pilot_fal_dispatch_binding(text,uuid) from public,anon,authenticated,service_role;

-- Unique durable binding prevents competing scope attestations even under
-- repeatable-read snapshots. A job can renew read authorization but cannot
-- silently switch its external billing scope or dispatch identity.
create table luminar_media_internal.pilot_fal_billing_scope_bindings (
  job_key text primary key references luminar_media_internal.pilot_budget_allocations on delete restrict,
  scope_sha256 text not null check(scope_sha256 ~ '^[a-f0-9]{64}$'),
  dispatch_binding jsonb not null,
  unique(job_key,scope_sha256)
);
alter table luminar_media_internal.pilot_fal_billing_scope_bindings enable row level security;
revoke all on luminar_media_internal.pilot_fal_billing_scope_bindings from public,anon,authenticated,service_role;
create trigger pilot_fal_billing_scope_append_only before update or delete or truncate
  on luminar_media_internal.pilot_fal_billing_scope_bindings for each statement
  execute function luminar_media_internal.reject_pilot_cost_review_mutation();

create table luminar_media_internal.pilot_fal_billing_read_authorizations (
  read_id uuid primary key,
  job_key text not null references luminar_media_internal.pilot_budget_allocations on delete restrict,
  user_id uuid not null,
  scope_sha256 text not null check(scope_sha256 ~ '^[a-f0-9]{64}$'),
  scope_evidence_sha256 text not null check(scope_evidence_sha256 ~ '^[a-f0-9]{64}$'),
  approval_sha256 text not null unique check(approval_sha256 ~ '^[a-f0-9]{64}$'),
  dispatch_binding jsonb not null,
  window_start timestamptz not null,
  window_end timestamptz not null,
  expires_at timestamptz not null,
  recorded_at timestamptz not null,
  foreign key(job_key,scope_sha256) references luminar_media_internal.pilot_fal_billing_scope_bindings(job_key,scope_sha256) on delete restrict,
  check(scope_sha256<>scope_evidence_sha256 and approval_sha256<>scope_sha256 and approval_sha256<>scope_evidence_sha256),
  check(window_end>window_start and window_end-window_start<=interval '90 days'),
  check(expires_at>recorded_at and expires_at-recorded_at<=interval '15 minutes')
);
create index pilot_fal_billing_reads_job_idx on luminar_media_internal.pilot_fal_billing_read_authorizations(job_key);
alter table luminar_media_internal.pilot_fal_billing_read_authorizations enable row level security;
revoke all on luminar_media_internal.pilot_fal_billing_read_authorizations from public,anon,authenticated,service_role;
create trigger pilot_fal_billing_read_append_only before update or delete or truncate
  on luminar_media_internal.pilot_fal_billing_read_authorizations for each statement
  execute function luminar_media_internal.reject_pilot_cost_review_mutation();

-- New read authorization is separate from generation approval and external
-- scope evidence; all three are operator attestations, not verified signatures.
-- The per-job lock serializes only administrative issuance, not execution.
create function luminar_media_internal.prepare_pilot_fal_billing_read(
  p_read uuid,p_job text,p_user uuid,p_project text,p_scope text,p_scope_evidence text,p_approval text,
  p_start timestamptz,p_end timestamptz,p_expires timestamptz
) returns boolean language plpgsql security invoker set search_path='' as $$
declare binding jsonb; previous luminar_media_internal.pilot_fal_billing_read_authorizations%rowtype;
  stamp timestamptz;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  if p_read is null or p_job is null or p_job !~ '^[a-f0-9]{64}$' or p_user is null
    or p_project is null or p_project !~ '^[a-z0-9]{20}$'
    or p_scope is null or p_scope !~ '^[a-f0-9]{64}$'
    or p_scope_evidence is null or p_scope_evidence !~ '^[a-f0-9]{64}$'
    or p_approval is null or p_approval !~ '^[a-f0-9]{64}$'
    or p_scope=p_scope_evidence or p_approval in (p_scope,p_scope_evidence)
    or p_start is null or p_end is null or p_expires is null
    or not pg_catalog.isfinite(p_start) or not pg_catalog.isfinite(p_end) or not pg_catalog.isfinite(p_expires)
    or p_start<>pg_catalog.date_trunc('second',p_start) or p_end<>pg_catalog.date_trunc('second',p_end)
    or p_end<=p_start or p_end-p_start>interval '90 days' then
    raise exception 'invalid fal billing read' using errcode='22023';
  end if;
  perform 1 from luminar_media_internal.jobs where job_key=p_job and user_id=p_user for update;
  if not found then raise exception 'fal dispatch binding unavailable' using errcode='22023'; end if;
  binding:=luminar_media_internal.pilot_fal_dispatch_binding(p_job,p_user);
  stamp:=pg_catalog.clock_timestamp();
  if binding->>'projectRef' is distinct from p_project
    or (binding->>'consumedAt')::timestamptz<p_start or (binding->>'consumedAt')::timestamptz>=p_end
    or p_end>pg_catalog.date_trunc('second',stamp)+interval '1 second'
    or p_expires<=stamp or p_expires>stamp+interval '15 minutes'
    or exists(select 1 from luminar_media_internal.pilot_budgets where approval_sha256=p_approval)
    or p_approval=binding->>'dispatchEvidenceSha256' or p_scope_evidence=binding->>'dispatchEvidenceSha256' then
    raise exception 'fal read scope or window mismatch' using errcode='22023';
  end if;
  -- A retained pre-dispatch observation fixes the scope; the historical
  -- synthetic path without an observation remains unavailable for real use.
  if exists(select 1 from luminar_media_internal.pilot_fal_dispatch_identities i
    where i.job_key=p_job and i.scope_sha256<>p_scope) then
    raise exception 'fal identity scope conflict' using errcode='22023'; end if;
  insert into luminar_media_internal.pilot_fal_billing_scope_bindings(job_key,scope_sha256,dispatch_binding)
    values(p_job,p_scope,binding) on conflict(job_key) do nothing;
  if not exists(select 1 from luminar_media_internal.pilot_fal_billing_scope_bindings
    where job_key=p_job and scope_sha256=p_scope and dispatch_binding=binding) then
    raise exception 'fal billing scope conflict' using errcode='22023';
  end if;
  select * into previous from luminar_media_internal.pilot_fal_billing_read_authorizations where read_id=p_read;
  if found then
    if previous.job_key=p_job and previous.user_id=p_user and previous.scope_sha256=p_scope
      and previous.scope_evidence_sha256=p_scope_evidence and previous.approval_sha256=p_approval
      and previous.dispatch_binding=binding and previous.window_start=p_start and previous.window_end=p_end
      and previous.expires_at=p_expires then return false; end if;
    raise exception 'fal read approval conflicts' using errcode='22023';
  end if;
  insert into luminar_media_internal.pilot_fal_billing_read_authorizations(
    read_id,job_key,user_id,scope_sha256,scope_evidence_sha256,approval_sha256,dispatch_binding,
    window_start,window_end,expires_at,recorded_at)
    values(p_read,p_job,p_user,p_scope,p_scope_evidence,p_approval,binding,p_start,p_end,p_expires,stamp);
  return true;
end $$;
revoke all on function luminar_media_internal.prepare_pilot_fal_billing_read(uuid,text,uuid,text,text,text,text,timestamptz,timestamptz,timestamptz)
  from public,anon,authenticated,service_role;

-- Re-read the exact durable context; no caller-supplied request ID, model,
-- request digest, amount or time window. No execution grant or cost review.
create function luminar_media_internal.load_pilot_fal_billing_read(
  p_read uuid,p_job text,p_user uuid,p_project text,p_scope text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a luminar_media_internal.pilot_fal_billing_read_authorizations%rowtype; binding jsonb;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  select * into a from luminar_media_internal.pilot_fal_billing_read_authorizations
    where read_id=p_read and job_key=p_job and user_id=p_user and scope_sha256=p_scope
      and expires_at>pg_catalog.clock_timestamp();
  if not found or a.dispatch_binding->>'projectRef' is distinct from p_project then
    raise exception 'fal read authorization unavailable' using errcode='22023';
  end if;
  binding:=luminar_media_internal.pilot_fal_dispatch_binding(p_job,p_user);
  if binding is distinct from a.dispatch_binding or not exists(
    select 1 from luminar_media_internal.pilot_fal_billing_scope_bindings s
    where s.job_key=a.job_key and s.scope_sha256=a.scope_sha256 and s.dispatch_binding=binding
  ) then raise exception 'fal dispatch binding changed' using errcode='22023'; end if;
  return pg_catalog.jsonb_build_object(
    'jobKey',binding->>'jobKey','provider',binding->>'provider','requestId',binding->>'requestId',
    'requestSha256',binding->>'requestSha256','maximumMicros',binding->'maximumMicros',
    'billingScopeSha256',a.scope_sha256,
    'start',pg_catalog.to_char(a.window_start at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'end',pg_catalog.to_char(a.window_end at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'));
end $$;
revoke all on function luminar_media_internal.load_pilot_fal_billing_read(uuid,text,uuid,text,text)
  from public,anon,authenticated,service_role;

-- Disposable private custody of a complete, validated capture. Raw response
-- bytes are NOT a verified invoice, no payment/ledger mutation is possible.
-- One capture per authorized read; raw contents immutable until an audited logical purge.
-- Approved real retention policy and external identity verification are release gates;
-- do not deploy this proposal with real data.
create table luminar_media_internal.pilot_fal_billing_captures (
  read_id uuid primary key references luminar_media_internal.pilot_fal_billing_read_authorizations on delete restrict,
  capture_sha256 text not null unique check(capture_sha256 ~ '^[a-f0-9]{64}$'),
  manifest text check(pg_catalog.octet_length(manifest) between 1 and 65536),
  pages bytea[] check(pg_catalog.cardinality(pages) between 1 and 20),
  recorded_at timestamptz not null default pg_catalog.clock_timestamp(),
  retention_revision integer not null default 0 check(retention_revision>=0),
  check((manifest is null)=(pages is null)),
  check(manifest is not null or retention_revision>0)
);
alter table luminar_media_internal.pilot_fal_billing_captures enable row level security;
revoke all on luminar_media_internal.pilot_fal_billing_captures from public,anon,authenticated,service_role;
create trigger pilot_fal_billing_capture_append_only before delete or truncate
  on luminar_media_internal.pilot_fal_billing_captures for each statement
  execute function luminar_media_internal.reject_pilot_cost_review_mutation();

-- The capture digest and authorization survive logical removal of raw data.
-- Default hold: no release policy is inferred from an expired read grant.
create table luminar_media_internal.pilot_fal_capture_retention_events (
  read_id uuid not null references luminar_media_internal.pilot_fal_billing_captures on delete restrict,
  revision integer not null check(revision>0),
  action text not null check(action in ('release','hold','purge')),
  policy_sha256 text not null,
  eligible_at text not null,
  evidence_sha256 text not null unique check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
  event_sha256 text not null unique check(event_sha256 ~ '^[a-f0-9]{64}$'),
  recorded_at timestamptz not null default pg_catalog.clock_timestamp(),
  primary key(read_id,revision),
  check((action='hold' and policy_sha256='' and eligible_at='') or
    (action in ('release','purge') and policy_sha256 ~ '^[a-f0-9]{64}$' and eligible_at<>''))
);
alter table luminar_media_internal.pilot_fal_capture_retention_events enable row level security;
revoke all on luminar_media_internal.pilot_fal_capture_retention_events from public,anon,authenticated,service_role;
create trigger pilot_fal_capture_retention_event_append_only before update or delete or truncate
  on luminar_media_internal.pilot_fal_capture_retention_events for each statement
  execute function luminar_media_internal.reject_pilot_cost_review_mutation();

-- Only a matching append-only transition can advance the same capture row.
-- A purged row is a tombstone: never restore raw bytes or change its digest.
create function luminar_media_internal.guard_pilot_fal_capture_retention()
returns trigger language plpgsql security invoker set search_path='' as $$
declare step text;
begin
  if current_user<>'postgres' or session_user<>'postgres' or old.manifest is null
    or new.read_id is distinct from old.read_id or new.capture_sha256 is distinct from old.capture_sha256
    or new.recorded_at is distinct from old.recorded_at or new.retention_revision<>old.retention_revision+1 then
    raise exception 'fal capture mutation prohibited' using errcode='55000'; end if;
  select e.action into step from luminar_media_internal.pilot_fal_capture_retention_events e
    where e.read_id=old.read_id and e.revision=new.retention_revision;
  if not found or (step='purge' and (new.manifest is not null or new.pages is not null))
    or (step<>'purge' and (new.manifest is distinct from old.manifest or new.pages is distinct from old.pages)) then
    raise exception 'fal capture mutation prohibited' using errcode='55000'; end if;
  return new;
end $$;
revoke all on function luminar_media_internal.guard_pilot_fal_capture_retention() from public,anon,authenticated,service_role;
create trigger pilot_fal_capture_guard before update on luminar_media_internal.pilot_fal_billing_captures
  for each row execute function luminar_media_internal.guard_pilot_fal_capture_retention();

-- Exact private inventory, no manifest, page bytes, provider request or credentials.
create function luminar_media_internal.inspect_pilot_fal_capture_retention(
  p_read uuid,p_job text,p_user uuid,p_project text,p_scope text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare c luminar_media_internal.pilot_fal_billing_captures%rowtype;
  e luminar_media_internal.pilot_fal_capture_retention_events%rowtype;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  select b.* into c from luminar_media_internal.pilot_fal_billing_captures b
    join luminar_media_internal.pilot_fal_billing_read_authorizations a using(read_id)
    where a.read_id=p_read and a.job_key=p_job and a.user_id=p_user and a.scope_sha256=p_scope
      and a.dispatch_binding->>'projectRef'=p_project;
  if not found then raise exception 'fal capture unavailable' using errcode='22023'; end if;
  select * into e from luminar_media_internal.pilot_fal_capture_retention_events where read_id=p_read and revision=c.retention_revision;
  return pg_catalog.jsonb_build_object('captureSha256',c.capture_sha256,'revision',c.retention_revision,
    'state',case when c.manifest is null then 'purged' when e.action='release' then 'released' else 'held' end,
    'policySha256',nullif(e.policy_sha256,''),'eligibleAt',nullif(e.eligible_at,''),
    'eventSha256',e.event_sha256,'rawBytes',coalesce(pg_catalog.octet_length(c.manifest),0)+coalesce((
      select pg_catalog.sum(pg_catalog.octet_length(v)) from pg_catalog.unnest(c.pages) as p(v)),0));
end $$;
revoke all on function luminar_media_internal.inspect_pilot_fal_capture_retention(uuid,text,uuid,text,text)
  from public,anon,authenticated,service_role;

-- Disposable operator-only lifecycle. Each release is a specific policy +
-- evidence attestation; no statutory/default duration, batch or scheduler.
-- Hold/release/purge serialize by writing the capture revision. Exact replays
-- return the historical receipt, never change the current state.
create function luminar_media_internal.apply_pilot_fal_capture_retention(
  p_read uuid,p_job text,p_user uuid,p_project text,p_scope text,p_capture text,
  p_revision integer,p_action text,p_policy text,p_eligible text,p_evidence text,p_event text
) returns text language plpgsql security invoker set search_path='' as $$
declare c luminar_media_internal.pilot_fal_billing_captures%rowtype;
  a luminar_media_internal.pilot_fal_billing_read_authorizations%rowtype;
  prior luminar_media_internal.pilot_fal_capture_retention_events%rowtype;
  r luminar_media_internal.pilot_cost_reviews%rowtype;
  j luminar_media_internal.jobs%rowtype;
  eligibility timestamptz; stamp timestamptz; expected text;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  if p_read is null or p_job is null or p_job !~ '^[a-f0-9]{64}$' or p_user is null
    or p_project is null or p_project !~ '^[a-z0-9]{20}$' or p_scope is null or p_scope !~ '^[a-f0-9]{64}$'
    or p_capture is null or p_capture !~ '^[a-f0-9]{64}$' or p_revision is null or p_revision not between 0 and 2147483646
    or p_action is null or p_action not in ('release','hold','purge') or p_policy is null or p_eligible is null
    or p_evidence is null or p_evidence !~ '^[a-f0-9]{64}$' or p_evidence in (p_capture,p_policy)
    or p_event is null or p_event !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid fal retention event' using errcode='22023'; end if;
  if p_action='hold' then
    if p_policy<>'' or p_eligible<>'' then raise exception 'invalid fal hold event' using errcode='22023'; end if;
  else
    if p_policy !~ '^[a-f0-9]{64}$' or p_policy=p_capture or p_eligible !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$' then
      raise exception 'invalid fal retention policy' using errcode='22023'; end if;
    begin eligibility:=p_eligible::timestamptz;
    exception when others then raise exception 'invalid fal retention date' using errcode='22023'; end;
    if pg_catalog.to_char(eligibility at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')<>p_eligible then
      raise exception 'invalid fal retention date' using errcode='22023'; end if;
  end if;
  expected:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.format(
    '["fal-capture-retention-v1","%s","%s","%s","%s","%s","%s",%s,"%s","%s","%s","%s"]',
    p_read,p_job,p_user,p_project,p_scope,p_capture,p_revision,p_action,p_policy,p_eligible,p_evidence),'UTF8')),'hex');
  if expected<>p_event then raise exception 'fal retention digest mismatch' using errcode='22023'; end if;
  select * into a from luminar_media_internal.pilot_fal_billing_read_authorizations
    where read_id=p_read and job_key=p_job and user_id=p_user and scope_sha256=p_scope
      and dispatch_binding->>'projectRef'=p_project;
  if not found then raise exception 'fal capture unavailable' using errcode='22023'; end if;
  select * into c from luminar_media_internal.pilot_fal_billing_captures
    where read_id=p_read and capture_sha256=p_capture for update;
  if not found then raise exception 'fal capture unavailable' using errcode='22023'; end if;
  select * into prior from luminar_media_internal.pilot_fal_capture_retention_events where read_id=p_read and revision=p_revision+1;
  if found then
    if prior.event_sha256=p_event and c.retention_revision>=prior.revision then return p_event; end if;
    raise exception 'fal retention event conflict' using errcode='22023';
  end if;
  if c.manifest is null or c.retention_revision<>p_revision then raise exception 'fal retention state changed' using errcode='22023'; end if;
  select * into prior from luminar_media_internal.pilot_fal_capture_retention_events where read_id=p_read and revision=p_revision;
  if p_revision>0 and not found then raise exception 'fal retention history missing' using errcode='22023'; end if;
  stamp:=pg_catalog.clock_timestamp();
  if p_action='release' then
    if (p_revision>0 and prior.action<>'hold') or eligibility<c.recorded_at then
      raise exception 'fal release requires held capture and valid retention policy' using errcode='22023'; end if;
  elsif p_action='hold' then
    if prior.action is distinct from 'release' then raise exception 'fal capture already held' using errcode='22023'; end if;
  else
    if prior.action is distinct from 'release' or prior.policy_sha256 is distinct from p_policy
      or prior.eligible_at is distinct from p_eligible or eligibility>stamp or a.expires_at>stamp then
      raise exception 'fal purge held or retention not elapsed' using errcode='22023'; end if;
    -- Require an exact settled customer job and corresponding operator cost
    -- review; an unresolved provider overage blocks removal of raw evidence.
    select * into j from luminar_media_internal.jobs where job_key=p_job and user_id=p_user for update;
    if not found or j.status not in ('succeeded','failed','cancelled') or not exists(
      select 1 from public.workspace_hub_credit_reservations v where v.id=j.reservation_id
        and v.workspace_id=j.workspace_id and v.created_by=j.user_id and v.hub_key='affiliate'
        and v.idempotency_key='media:'||j.job_key and v.amount_credits=j.price_credits
        and v.status=case when j.status='succeeded' then 'captured' else 'released' end
        and exists(select 1 from public.workspace_hub_credit_ledger l where l.reservation_id=v.id
          and l.workspace_id=j.workspace_id and l.hub_key='affiliate'
          and l.entry_type=case when j.status='succeeded' then 'capture' else 'release' end
          and l.idempotency_key=(case when j.status='succeeded' then 'capture:' else 'release:' end)||v.id::text
          and l.amount_credits=case when j.status='succeeded' then -j.price_credits else j.price_credits end)
    ) then raise exception 'fal purge requires settled job' using errcode='22023'; end if;
    select * into r from luminar_media_internal.pilot_cost_reviews where job_key=p_job
      and billing_namespace='fal' and provider=a.dispatch_binding->>'provider' and request_id=a.dispatch_binding->>'requestId';
    if not found or p_evidence in (r.evidence_sha256,r.charge_ref_sha256)
      or (r.reported_micros>r.maximum_micros and not exists(
        select 1 from luminar_media_internal.pilot_cost_resolutions x where x.job_key=p_job and x.cost_review_id=r.review_id
          and x.excess_micros=r.reported_micros-r.maximum_micros)) then
      raise exception 'fal purge requires resolved financial review' using errcode='22023'; end if;
  end if;
  insert into luminar_media_internal.pilot_fal_capture_retention_events(read_id,revision,action,policy_sha256,eligible_at,evidence_sha256,event_sha256)
    values(p_read,p_revision+1,p_action,p_policy,p_eligible,p_evidence,p_event);
  update luminar_media_internal.pilot_fal_billing_captures set retention_revision=p_revision+1,
    manifest=case when p_action='purge' then null else manifest end,
    pages=case when p_action='purge' then null else pages end where read_id=p_read;
  return p_event;
end $$;
revoke all on function luminar_media_internal.apply_pilot_fal_capture_retention(uuid,text,uuid,text,text,text,integer,text,text,text,text,text)
  from public,anon,authenticated,service_role;

-- Validate the exact persisted context and the manifest/byte hashes before
-- storing atomically. Bytea retains whitespace, duplicate keys and decimal
-- lexemes; JSONB is only a structural cross-check, not the strict parser.
-- The caller must use the server's lossless parser prior to calling and again
-- on review. Do not consider a stored capture authenticated financial proof.
create function luminar_media_internal.record_pilot_fal_billing_capture(
  p_read uuid,p_job text,p_user uuid,p_project text,p_scope text,
  p_manifest text,p_capture_sha text,p_pages_hex jsonb
) returns text language plpgsql security invoker set search_path='' as $$
declare context jsonb; m jsonb; meta jsonb; payload jsonb; item jsonb;
  idx integer; page_count integer; events_count integer:=0; this_count integer;
  raw_hex text; raw_bytes bytea; saved bytea[]:=array[]::bytea[];
  cursor_value text:=null; next_value text; seen text[]:=array[]::text[];
  endpoint text;
  previous luminar_media_internal.pilot_fal_billing_captures%rowtype;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  if p_manifest is null or pg_catalog.octet_length(p_manifest) not between 1 and 65536
    or p_capture_sha is null or p_capture_sha !~ '^[a-f0-9]{64}$'
    or p_capture_sha<>pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_manifest,'UTF8')),'hex')
    or pg_catalog.jsonb_typeof(p_pages_hex) is distinct from 'array'
    or pg_catalog.octet_length(p_pages_hex::text)>2622000 then
    raise exception 'invalid fal capture envelope' using errcode='22023';
  end if;
  page_count:=pg_catalog.jsonb_array_length(p_pages_hex);
  if page_count not between 1 and 20 then raise exception 'invalid fal capture envelope' using errcode='22023'; end if;
  -- Serializes custody only with the same administrative authorization.
  perform 1 from luminar_media_internal.pilot_fal_billing_read_authorizations
    where read_id=p_read and job_key=p_job and user_id=p_user and scope_sha256=p_scope for update;
  if not found then raise exception 'fal read authorization unavailable' using errcode='22023'; end if;
  context:=luminar_media_internal.load_pilot_fal_billing_read(p_read,p_job,p_user,p_project,p_scope);
  begin m:=p_manifest::jsonb;
  exception when others then raise exception 'invalid fal capture manifest' using errcode='22023'; end;
  if pg_catalog.jsonb_typeof(m) is distinct from 'object' then raise exception 'invalid fal capture manifest' using errcode='22023'; end if;
  if (select count(*) from pg_catalog.jsonb_object_keys(m))<>5
    or m->'version' is distinct from '1'::jsonb or m->>'readId' is distinct from p_read::text
    or m->'context' is distinct from context or coalesce(m->>'outcome','') not in ('candidate','no_billing_event')
    or pg_catalog.jsonb_typeof(m->'pages') is distinct from 'array' then
    raise exception 'invalid fal capture manifest' using errcode='22023';
  end if;
  if pg_catalog.jsonb_array_length(m->'pages')<>page_count then raise exception 'invalid fal capture manifest' using errcode='22023'; end if;
  endpoint:=case context->>'provider' when 'fal-minimax-h3-max' then 'minimax/h3-max/text-to-video'
    when 'fal-flux-schnell' then 'fal-ai/flux/schnell' end;
  for idx in 0..page_count-1 loop
    meta:=m->'pages'->idx;
    if pg_catalog.jsonb_typeof(meta) is distinct from 'object' then raise exception 'invalid fal capture page' using errcode='22023'; end if;
    if (select count(*) from pg_catalog.jsonb_object_keys(meta))<>3
      or meta->'cursor' is distinct from coalesce(pg_catalog.to_jsonb(cursor_value),'null'::jsonb)
      or pg_catalog.jsonb_typeof(meta->'byteLength') is distinct from 'number'
      or pg_catalog.jsonb_typeof(p_pages_hex->idx) is distinct from 'string' then
      raise exception 'invalid fal capture page' using errcode='22023';
    end if;
    raw_hex:=p_pages_hex->>idx;
    if pg_catalog.length(raw_hex) not between 2 and 131072 or pg_catalog.length(raw_hex)%2<>0
      or raw_hex !~ '^[a-f0-9]+$' then raise exception 'invalid fal capture bytes' using errcode='22023'; end if;
    raw_bytes:=pg_catalog.decode(raw_hex,'hex');
    if meta->'byteLength' is distinct from pg_catalog.to_jsonb(pg_catalog.octet_length(raw_bytes))
      or meta->>'sha256' is distinct from pg_catalog.encode(pg_catalog.sha256(raw_bytes),'hex') then
      raise exception 'fal capture integrity mismatch' using errcode='22023';
    end if;
    begin payload:=pg_catalog.convert_from(raw_bytes,'UTF8')::jsonb;
    exception when others then raise exception 'invalid fal capture bytes' using errcode='22023'; end;
    if pg_catalog.jsonb_typeof(payload) is distinct from 'object'
      or pg_catalog.jsonb_typeof(payload->'billing_events') is distinct from 'array'
      or pg_catalog.jsonb_typeof(payload->'has_more') is distinct from 'boolean'
      or coalesce(pg_catalog.jsonb_typeof(payload->'next_cursor'),'') not in ('null','string') then
      raise exception 'invalid fal capture pagination' using errcode='22023';
    end if;
    this_count:=pg_catalog.jsonb_array_length(payload->'billing_events');
    events_count:=events_count+this_count;
    if this_count>100 or events_count>1 then raise exception 'ambiguous fal capture events' using errcode='22023'; end if;
    for item in select value from pg_catalog.jsonb_array_elements(payload->'billing_events') loop
      if pg_catalog.jsonb_typeof(item) is distinct from 'object'
        or item->>'request_id' is distinct from context->>'requestId'
        or item->>'endpoint_id' is distinct from endpoint then
        raise exception 'fal capture event mismatch' using errcode='22023';
      end if;
    end loop;
    next_value:=payload->>'next_cursor';
    if payload->'has_more' is distinct from pg_catalog.to_jsonb(next_value is not null)
      or (idx=page_count-1 and next_value is not null)
      or (idx<page_count-1 and (next_value is null or pg_catalog.length(next_value) not between 1 and 1024
        or next_value !~ '^[A-Za-z0-9_+/=-]+$'
        or next_value=any(seen) or this_count=0)) then
      raise exception 'invalid fal capture pagination' using errcode='22023';
    end if;
    if next_value is not null then seen:=pg_catalog.array_append(seen,next_value); end if;
    cursor_value:=next_value;
    saved:=pg_catalog.array_append(saved,raw_bytes);
  end loop;
  if (m->>'outcome'='candidate' and events_count<>1) or (m->>'outcome'='no_billing_event' and events_count<>0) then
    raise exception 'invalid fal capture outcome' using errcode='22023';
  end if;
  if not exists(select 1 from luminar_media_internal.pilot_fal_billing_read_authorizations
    where read_id=p_read and expires_at>pg_catalog.clock_timestamp()) then
    raise exception 'fal read authorization expired' using errcode='22023';
  end if;
  insert into luminar_media_internal.pilot_fal_billing_captures(read_id,capture_sha256,manifest,pages)
    values(p_read,p_capture_sha,p_manifest,saved) on conflict(read_id) do nothing;
  select * into previous from luminar_media_internal.pilot_fal_billing_captures where read_id=p_read;
  if not found or previous.capture_sha256<>p_capture_sha or previous.manifest is distinct from p_manifest or previous.pages is distinct from saved then
    raise exception 'fal capture conflicts with retained evidence' using errcode='22023';
  end if;
  return previous.capture_sha256;
end $$;
revoke all on function luminar_media_internal.record_pilot_fal_billing_capture(uuid,text,uuid,text,text,text,text,jsonb)
  from public,anon,authenticated,service_role;

-- Historical evidence retrieval is private to an exact operator reference,
-- including after the GET authorization expires. No provider lookup/review.
create function luminar_media_internal.load_pilot_fal_billing_capture(
  p_read uuid,p_job text,p_user uuid,p_project text,p_scope text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare retained luminar_media_internal.pilot_fal_billing_captures%rowtype;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  select c.* into retained from luminar_media_internal.pilot_fal_billing_captures c
    join luminar_media_internal.pilot_fal_billing_read_authorizations a on a.read_id=c.read_id
    where a.read_id=p_read and a.job_key=p_job and a.user_id=p_user and a.scope_sha256=p_scope
      and a.dispatch_binding->>'projectRef'=p_project;
  if not found or retained.manifest is null then raise exception 'fal capture unavailable' using errcode='22023'; end if;
  return pg_catalog.jsonb_build_object('manifest',retained.manifest,'captureSha256',retained.capture_sha256,
    'pagesHex',(select pg_catalog.jsonb_agg(pg_catalog.encode(value,'hex') order by ordinality)
      from pg_catalog.unnest(retained.pages) with ordinality as p(value,ordinality)));
end $$;
revoke all on function luminar_media_internal.load_pilot_fal_billing_capture(uuid,text,uuid,text,text)
  from public,anon,authenticated,service_role;

-- Disposable-only observation of identity BEFORE the single-use grant is consumed.
-- Does not authenticate fal, grant execution, or change any financial state.
create table luminar_media_internal.pilot_fal_dispatch_identities (
  job_key text primary key references luminar_media_internal.pilot_budget_allocations on delete restrict,
  identity_sha256 text not null unique check(identity_sha256 ~ '^[a-f0-9]{64}$'),
  scope_sha256 text not null check(scope_sha256 ~ '^[a-f0-9]{64}$'),
  plan_sha256 text not null,
  grant_approved_at timestamptz not null,
  grant_expires_at timestamptz not null,
  claim_sha256 text not null check(claim_sha256 ~ '^[a-f0-9]{64}$'),
  observed_at timestamptz not null,
  recorded_at timestamptz not null,
  manifest text not null check(pg_catalog.octet_length(manifest) between 1 and 8192),
  check(observed_at<=recorded_at and recorded_at<grant_expires_at)
);
alter table luminar_media_internal.pilot_fal_dispatch_identities enable row level security;
revoke all on luminar_media_internal.pilot_fal_dispatch_identities from public,anon,authenticated,service_role;
create trigger pilot_fal_dispatch_identity_append_only before update or delete or truncate
  on luminar_media_internal.pilot_fal_dispatch_identities for each statement
  execute function luminar_media_internal.reject_pilot_cost_review_mutation();

-- Permanent local retirement by key-ID digest, irrespective of job or role.
-- This is not provider revocation and never authorizes replacement credentials.
create table luminar_media_internal.pilot_fal_credential_retirements (
  key_sha256 text primary key check(key_sha256 ~ '^[a-f0-9]{64}$'),
  reason text not null check(reason in ('rotated','compromised','withdrawn')),
  evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
  retirement_sha256 text not null unique check(retirement_sha256 ~ '^[a-f0-9]{64}$'),
  recorded_at timestamptz not null default pg_catalog.clock_timestamp()
);
alter table luminar_media_internal.pilot_fal_credential_retirements enable row level security;
revoke all on luminar_media_internal.pilot_fal_credential_retirements from public,anon,authenticated,service_role;
create trigger pilot_fal_credential_retirement_append_only before update or delete or truncate
  on luminar_media_internal.pilot_fal_credential_retirements for each statement
  execute function luminar_media_internal.reject_pilot_cost_review_mutation();

create function luminar_media_internal.retire_pilot_fal_credential(p_key text,p_reason text,p_evidence text,p_retirement text)
returns text language plpgsql security invoker set search_path='' as $$
declare saved luminar_media_internal.pilot_fal_credential_retirements%rowtype;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' or p_reason is null or p_reason not in ('rotated','compromised','withdrawn')
    or p_evidence is null or p_evidence !~ '^[a-f0-9]{64}$' or p_retirement is null
    or p_retirement<>pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
      pg_catalog.format('["fal-credential-retirement-v1","%s","%s","%s"]',p_key,p_reason,p_evidence),'UTF8')),'hex') then
    raise exception 'invalid fal credential retirement' using errcode='22023'; end if;
  -- The same canonical retirement conflicts on BOTH unique indexes. A
  -- targeted arbiter can still raise 23505 on the other index in a race.
  -- Suppress either conflict, then require the exact key and digest below.
  insert into luminar_media_internal.pilot_fal_credential_retirements(key_sha256,reason,evidence_sha256,retirement_sha256)
    values(p_key,p_reason,p_evidence,p_retirement) on conflict do nothing;
  select * into saved from luminar_media_internal.pilot_fal_credential_retirements where key_sha256=p_key;
  if not found or saved.retirement_sha256<>p_retirement then raise exception 'fal credential retirement conflict' using errcode='22023'; end if;
  return saved.retirement_sha256;
end $$;
revoke all on function luminar_media_internal.retire_pilot_fal_credential(text,text,text,text) from public,anon,authenticated,service_role;

create function luminar_media_internal.check_pilot_fal_credential_pair(p_generation text,p_billing text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  return p_generation is not null and p_billing is not null and p_generation ~ '^[a-f0-9]{64}$'
    and p_billing ~ '^[a-f0-9]{64}$' and p_generation<>p_billing
    and not exists(select 1 from luminar_media_internal.pilot_fal_credential_retirements where key_sha256 in (p_generation,p_billing));
end $$;
revoke all on function luminar_media_internal.check_pilot_fal_credential_pair(text,text) from public,anon,authenticated,service_role;

create function luminar_media_internal.record_pilot_fal_dispatch_identity(
  p_job text,p_user uuid,p_project text,p_scope text,p_manifest text,p_identity text
) returns text language plpgsql security invoker set search_path='' as $$
declare j luminar_media_internal.jobs%rowtype; a luminar_media_internal.pilot_budget_allocations%rowtype;
  prior luminar_media_internal.pilot_fal_dispatch_identities%rowtype;
  m jsonb; ctx jsonb; observed timestamptz; stamp timestamptz; approved timestamptz; expiration timestamptz; consumed timestamptz;
  pages text; canonical text; claim_hash text;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  if p_job is null or p_job !~ '^[a-f0-9]{64}$' or p_user is null or p_project is null or p_project !~ '^[a-z0-9]{20}$'
    or p_scope is null or p_scope !~ '^[a-f0-9]{64}$' or p_manifest is null or pg_catalog.octet_length(p_manifest) not between 1 and 8192
    or p_identity is null or p_identity !~ '^[a-f0-9]{64}$'
    or p_identity<>pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_manifest,'UTF8')),'hex') then
    raise exception 'invalid fal dispatch identity' using errcode='22023'; end if;
  begin m:=p_manifest::jsonb;
  exception when others then raise exception 'invalid fal dispatch identity' using errcode='22023'; end;
  if pg_catalog.jsonb_typeof(m) is distinct from 'object' then raise exception 'invalid fal identity manifest' using errcode='22023'; end if;
  ctx:=m->'context';
  if pg_catalog.jsonb_typeof(ctx) is distinct from 'object' or m->'version' is distinct from '1'::jsonb
    or coalesce(m->>'observedAt','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$'
    or coalesce(m->>'generationKeyIdSha256','') !~ '^[a-f0-9]{64}$'
    or coalesce(m->>'billingKeyIdSha256','') !~ '^[a-f0-9]{64}$'
    or m->>'generationKeyIdSha256'=m->>'billingKeyIdSha256'
    or coalesce(m->>'accountBodySha256','') !~ '^[a-f0-9]{64}$'
    or pg_catalog.jsonb_typeof(m->'inventoryPageSha256') is distinct from 'array' then
    raise exception 'invalid fal identity manifest' using errcode='22023'; end if;
  if pg_catalog.jsonb_array_length(m->'inventoryPageSha256') not between 1 and 10 or exists(
    select 1 from pg_catalog.jsonb_array_elements(m->'inventoryPageSha256') p(value)
      where pg_catalog.jsonb_typeof(p.value)<>'string' or (p.value #>> '{}') !~ '^[a-f0-9]{64}$') then
    raise exception 'invalid fal identity pages' using errcode='22023'; end if;
  begin observed:=(m->>'observedAt')::timestamptz;
  exception when others then raise exception 'invalid fal identity date' using errcode='22023'; end;
  if pg_catalog.to_char(observed at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')<>m->>'observedAt' then
    raise exception 'invalid fal identity date' using errcode='22023'; end if;
  -- Serialize with the same job row locked by consumption; no account/global lock.
  select * into j from luminar_media_internal.jobs where job_key=p_job and user_id=p_user for update;
  if not found then raise exception 'fal identity job unavailable' using errcode='22023'; end if;
  select al.* into a from luminar_media_internal.pilot_budget_allocations al
    join luminar_media_internal.pilot_budgets b on b.plan_sha256=al.plan_sha256
    where al.job_key=p_job and al.user_id=p_user and b.project_ref=p_project;
  if not found or not ((a.provider='fal-minimax-h3-max' and j.action_key='affiliate.shopee.video.minimax.generate')
    or (a.provider='fal-flux-schnell' and j.action_key='affiliate.shopee.image.generate')) then
    raise exception 'fal identity allocation unavailable' using errcode='22023'; end if;
  if ctx is distinct from pg_catalog.jsonb_build_object('jobKey',p_job,'userId',p_user,'projectRef',p_project,
    'provider',a.provider,'requestSha256',a.request_sha256,'billingScopeSha256',p_scope) then
    raise exception 'fal identity context mismatch' using errcode='22023'; end if;
  select pg_catalog.string_agg(value::text,',' order by ord) into pages
    from pg_catalog.jsonb_array_elements(m->'inventoryPageSha256') with ordinality p(value,ord);
  -- Exact canonical bytes: rejects duplicate/unknown fields and alternate JSON encodings.
  canonical:=pg_catalog.format('{"version":1,"context":{"jobKey":"%s","userId":"%s","projectRef":"%s","provider":"%s","requestSha256":"%s","billingScopeSha256":"%s"},"observedAt":"%s","generationKeyIdSha256":"%s","billingKeyIdSha256":"%s","accountBodySha256":"%s","inventoryPageSha256":[%s]}',
    p_job,p_user,p_project,a.provider,a.request_sha256,p_scope,m->>'observedAt',m->>'generationKeyIdSha256',m->>'billingKeyIdSha256',m->>'accountBodySha256',pages);
  if canonical is distinct from p_manifest then raise exception 'fal identity not canonical' using errcode='22023'; end if;
  if not luminar_media_internal.check_pilot_fal_credential_pair(m->>'generationKeyIdSha256',m->>'billingKeyIdSha256') then
    raise exception 'fal credential retired or unavailable' using errcode='22023'; end if;
  if a.provider='fal-minimax-h3-max' then
    select approved_at,expires_at,consumed_at into approved,expiration,consumed from luminar_media_internal.video_submission_grants
      where job_key=p_job and provider=a.provider and request_sha256=a.request_sha256 and expires_at=a.expires_at;
  else
    select approved_at,expires_at,consumed_at into approved,expiration,consumed from luminar_media_internal.image_submission_grants
      where job_key=p_job and provider=a.provider and request_sha256=a.request_sha256 and expires_at=a.expires_at;
  end if;
  stamp:=pg_catalog.clock_timestamp();
  if not found or approved is null or consumed is not null or expiration<=stamp or j.status<>'dispatching' or j.revision<>2
    or j.claim_token is null or j.claim_expires_at<=stamp or observed<approved or observed>stamp or observed<stamp-interval '60 seconds'
    or exists(select 1 from luminar_media_internal.dispatches d where d.job_key=p_job and (d.request_id is not null or d.provider<>a.provider)) then
    raise exception 'fal identity pre-dispatch window unavailable' using errcode='22023'; end if;
  claim_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(j.claim_token::text,'UTF8')),'hex');
  insert into luminar_media_internal.pilot_fal_dispatch_identities(job_key,identity_sha256,scope_sha256,plan_sha256,grant_approved_at,grant_expires_at,claim_sha256,observed_at,recorded_at,manifest)
    values(p_job,p_identity,p_scope,a.plan_sha256,approved,expiration,claim_hash,observed,stamp,p_manifest) on conflict(job_key) do nothing;
  select * into prior from luminar_media_internal.pilot_fal_dispatch_identities where job_key=p_job;
  if not found or prior.identity_sha256<>p_identity or prior.manifest<>p_manifest or prior.scope_sha256<>p_scope
    or prior.claim_sha256<>claim_hash or prior.plan_sha256<>a.plan_sha256 or prior.grant_approved_at<>approved or prior.grant_expires_at<>expiration then
    raise exception 'fal identity conflict' using errcode='22023'; end if;
  return prior.identity_sha256;
end $$;
revoke all on function luminar_media_internal.record_pilot_fal_dispatch_identity(text,uuid,text,text,text,text) from public,anon,authenticated,service_role;

-- Historical lookup only via an exact, still-current billing read authorization.
-- consumed_at is the local last pre-POST boundary, not a provider timestamp.
create function luminar_media_internal.load_pilot_fal_dispatch_identity(
  p_read uuid,p_job text,p_user uuid,p_project text,p_scope text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare saved luminar_media_internal.pilot_fal_dispatch_identities%rowtype; binding jsonb; consumed timestamptz;
  approved timestamptz; expiration timestamptz; claim_hash text;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  perform luminar_media_internal.load_pilot_fal_billing_read(p_read,p_job,p_user,p_project,p_scope);
  binding:=luminar_media_internal.pilot_fal_dispatch_binding(p_job,p_user);
  select * into saved from luminar_media_internal.pilot_fal_dispatch_identities where job_key=p_job and scope_sha256=p_scope;
  if not found or saved.plan_sha256 is distinct from binding->>'planSha256'
    or (saved.manifest::jsonb)->'context' is distinct from pg_catalog.jsonb_build_object('jobKey',p_job,'userId',p_user,'projectRef',p_project,
      'provider',binding->>'provider','requestSha256',binding->>'requestSha256','billingScopeSha256',p_scope) then
    raise exception 'fal dispatch identity unavailable' using errcode='22023'; end if;
  consumed:=(binding->>'consumedAt')::timestamptz;
  select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(j.claim_token::text,'UTF8')),'hex') into claim_hash
    from luminar_media_internal.jobs j where j.job_key=p_job and j.user_id=p_user;
  if binding->>'provider'='fal-minimax-h3-max' then
    select approved_at,expires_at into approved,expiration from luminar_media_internal.video_submission_grants where job_key=p_job;
  else
    select approved_at,expires_at into approved,expiration from luminar_media_internal.image_submission_grants where job_key=p_job;
  end if;
  if saved.claim_sha256 is distinct from claim_hash or saved.grant_approved_at is distinct from approved or saved.grant_expires_at is distinct from expiration
    or consumed<saved.recorded_at or consumed>saved.observed_at+interval '60 seconds' or consumed>=expiration
    or saved.identity_sha256<>pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(saved.manifest,'UTF8')),'hex') then
    raise exception 'fal dispatch identity timing or grant mismatch' using errcode='22023'; end if;
  return pg_catalog.jsonb_build_object('evidence',saved.manifest::jsonb,'identitySha256',saved.identity_sha256,
    'dispatchedAt',pg_catalog.to_char(consumed at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
end $$;
revoke all on function luminar_media_internal.load_pilot_fal_dispatch_identity(uuid,text,uuid,text,text) from public,anon,authenticated,service_role;

-- Disposable-only independent account association declaration. No raw fal
-- account ID, provider credential, evidence body, or authority to submit.
create table luminar_media_internal.pilot_fal_account_approvals (
  job_key text primary key references luminar_media_internal.pilot_fal_dispatch_identities(job_key) on delete restrict,
  identity_sha256 text not null check(identity_sha256 ~ '^[a-f0-9]{64}$'),
  provider_account_sha256 text not null check(provider_account_sha256 ~ '^[a-f0-9]{64}$'),
  source_evidence_sha256 text not null check(source_evidence_sha256 ~ '^[a-f0-9]{64}$'),
  approval_sha256 text not null unique check(approval_sha256 ~ '^[a-f0-9]{64}$'),
  valid_from timestamptz not null,
  valid_until timestamptz not null,
  recorded_at timestamptz not null,
  check(valid_from<=recorded_at and recorded_at<valid_until and valid_until-valid_from<=interval '24 hours')
);
alter table luminar_media_internal.pilot_fal_account_approvals enable row level security;
revoke all on luminar_media_internal.pilot_fal_account_approvals from public,anon,authenticated,service_role;
create trigger pilot_fal_account_approval_append_only before update or delete or truncate
  on luminar_media_internal.pilot_fal_account_approvals for each statement
  execute function luminar_media_internal.reject_pilot_cost_review_mutation();

-- A separate, irreversible per-job revocation preserves the approval and
-- evidence history. It is NOT a provider-side key revoke or a credit action.
create table luminar_media_internal.pilot_fal_account_revocations (
  job_key text primary key references luminar_media_internal.pilot_fal_account_approvals(job_key) on delete restrict,
  approval_sha256 text not null check(approval_sha256 ~ '^[a-f0-9]{64}$'),
  reason text not null check(reason in ('credential_compromised','credential_rotated','account_mismatch','approval_withdrawn')),
  evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
  revocation_sha256 text not null unique check(revocation_sha256 ~ '^[a-f0-9]{64}$'),
  revoked_at timestamptz not null default pg_catalog.clock_timestamp()
);
alter table luminar_media_internal.pilot_fal_account_revocations enable row level security;
revoke all on luminar_media_internal.pilot_fal_account_revocations from public,anon,authenticated,service_role;
create trigger pilot_fal_account_revocation_append_only before update or delete or truncate
  on luminar_media_internal.pilot_fal_account_revocations for each statement
  execute function luminar_media_internal.reject_pilot_cost_review_mutation();

-- All arguments are fixed ASCII after caller validation; canonical array bytes
-- match JSON.stringify exactly and the digest binds the independent declaration.
create function luminar_media_internal.fal_account_approval_digest(
  p_job text,p_user uuid,p_project text,p_scope text,p_identity text,p_account text,p_source text,p_from text,p_until text
) returns text language sql immutable security invoker set search_path='' as $$
  select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.format(
    '["fal-account-approval-v1","%s","%s","%s","%s","%s","%s","%s","%s","%s"]',
    p_job,p_user,p_project,p_scope,p_identity,p_account,p_source,p_from,p_until),'UTF8')),'hex');
$$;
revoke all on function luminar_media_internal.fal_account_approval_digest(text,uuid,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;

create function luminar_media_internal.record_pilot_fal_account_approval(
  p_job text,p_user uuid,p_project text,p_scope text,p_identity text,p_account text,p_source text,p_from text,p_until text,p_approval text
) returns text language plpgsql security invoker set search_path='' as $$
declare obs luminar_media_internal.pilot_fal_dispatch_identities%rowtype;
  prior luminar_media_internal.pilot_fal_account_approvals%rowtype; start_at timestamptz; end_at timestamptz; stamp timestamptz;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  if p_job is null or p_job !~ '^[a-f0-9]{64}$' or p_user is null or p_project is null or p_project !~ '^[a-z0-9]{20}$'
    or p_scope is null or p_scope !~ '^[a-f0-9]{64}$' or p_identity is null or p_identity !~ '^[a-f0-9]{64}$'
    or p_account is null or p_account !~ '^[a-f0-9]{64}$' or p_source is null or p_source !~ '^[a-f0-9]{64}$'
    or p_source in (p_scope,p_identity,p_account) or p_account in (p_scope,p_identity)
    or p_approval is null or p_approval !~ '^[a-f0-9]{64}$'
    or coalesce(p_from,'') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$'
    or coalesce(p_until,'') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$'
    or p_approval<>luminar_media_internal.fal_account_approval_digest(p_job,p_user,p_project,p_scope,p_identity,p_account,p_source,p_from,p_until) then
    raise exception 'invalid fal account approval' using errcode='22023'; end if;
  begin start_at:=p_from::timestamptz; end_at:=p_until::timestamptz;
  exception when others then raise exception 'invalid fal account approval date' using errcode='22023'; end;
  if pg_catalog.to_char(start_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')<>p_from
    or pg_catalog.to_char(end_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')<>p_until then
    raise exception 'invalid fal account approval date' using errcode='22023'; end if;
  perform 1 from luminar_media_internal.jobs where job_key=p_job and user_id=p_user for update;
  if not found then raise exception 'fal account approval job unavailable' using errcode='22023'; end if;
  if exists(select 1 from luminar_media_internal.pilot_fal_account_revocations where job_key=p_job) then
    raise exception 'fal account approval unavailable' using errcode='22023'; end if;
  select * into obs from luminar_media_internal.pilot_fal_dispatch_identities where job_key=p_job and identity_sha256=p_identity and scope_sha256=p_scope;
  if not found then raise exception 'fal account approval identity unavailable' using errcode='22023'; end if;
  -- Reuse the existing pre-consumption guard, exact job/claim/grant and 60s window.
  perform luminar_media_internal.record_pilot_fal_dispatch_identity(p_job,p_user,p_project,p_scope,obs.manifest,p_identity);
  stamp:=pg_catalog.clock_timestamp();
  if start_at>obs.observed_at or end_at<=stamp or end_at-start_at>interval '24 hours'
    or stamp>obs.observed_at+interval '60 seconds' or stamp>=obs.grant_expires_at
    or p_source in (obs.claim_sha256,obs.plan_sha256,(obs.manifest::jsonb)->>'accountBodySha256',
       (obs.manifest::jsonb)->>'generationKeyIdSha256',(obs.manifest::jsonb)->>'billingKeyIdSha256')
    or exists(select 1 from pg_catalog.jsonb_array_elements_text((obs.manifest::jsonb)->'inventoryPageSha256') p(value) where p.value=p_source) then
    raise exception 'fal account approval window or source mismatch' using errcode='22023'; end if;
  insert into luminar_media_internal.pilot_fal_account_approvals(job_key,identity_sha256,provider_account_sha256,source_evidence_sha256,approval_sha256,valid_from,valid_until,recorded_at)
    values(p_job,p_identity,p_account,p_source,p_approval,start_at,end_at,stamp) on conflict(job_key) do nothing;
  select * into prior from luminar_media_internal.pilot_fal_account_approvals where job_key=p_job;
  if not found or prior.approval_sha256<>p_approval then raise exception 'fal account approval conflict' using errcode='22023'; end if;
  return prior.approval_sha256;
end $$;
revoke all on function luminar_media_internal.record_pilot_fal_account_approval(text,uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;

create function luminar_media_internal.load_pilot_fal_account_approval(p_read uuid,p_job text,p_user uuid,p_project text,p_scope text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare retained luminar_media_internal.pilot_fal_account_approvals%rowtype; obs jsonb; ctx jsonb; stamp timestamptz;
  from_text text; until_text text; consumed timestamptz;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  ctx:=luminar_media_internal.load_pilot_fal_billing_read(p_read,p_job,p_user,p_project,p_scope);
  obs:=luminar_media_internal.load_pilot_fal_dispatch_identity(p_read,p_job,p_user,p_project,p_scope);
  select * into retained from luminar_media_internal.pilot_fal_account_approvals where job_key=p_job and identity_sha256=obs->>'identitySha256';
  stamp:=pg_catalog.clock_timestamp(); consumed:=(obs->>'dispatchedAt')::timestamptz;
  if not found or retained.recorded_at>consumed or consumed>=retained.valid_until or retained.valid_until<=stamp
    or not luminar_media_internal.check_pilot_fal_credential_pair(obs->'evidence'->>'generationKeyIdSha256',obs->'evidence'->>'billingKeyIdSha256')
    or exists(select 1 from luminar_media_internal.pilot_fal_account_revocations where job_key=p_job)
    or retained.valid_from>(obs->'evidence'->>'observedAt')::timestamptz then
    raise exception 'fal account approval unavailable' using errcode='22023'; end if;
  from_text:=pg_catalog.to_char(retained.valid_from at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  until_text:=pg_catalog.to_char(retained.valid_until at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  if retained.approval_sha256<>luminar_media_internal.fal_account_approval_digest(p_job,p_user,p_project,p_scope,retained.identity_sha256,
    retained.provider_account_sha256,retained.source_evidence_sha256,from_text,until_text) then
    raise exception 'fal account approval digest mismatch' using errcode='22023'; end if;
  return pg_catalog.jsonb_build_object('reference',pg_catalog.jsonb_build_object('readId',p_read,'jobKey',p_job,'userId',p_user,
    'projectRef',p_project,'billingScopeSha256',p_scope),'identitySha256',retained.identity_sha256,'requestId',ctx->>'requestId',
    'providerAccountSha256',retained.provider_account_sha256,'approvalSha256',retained.approval_sha256,'validFrom',from_text,'validUntil',until_text);
end $$;
revoke all on function luminar_media_internal.load_pilot_fal_account_approval(uuid,text,uuid,text,text) from public,anon,authenticated,service_role;

-- Explicit operator event, exact approval reference. Revocation remains
-- possible after expiry/consumption, without a current financial read grant.
-- No external call, cancellation, refund, gate opening, global key lock or
-- reactivation. The same job lock serializes record/revoke, not other jobs.
create function luminar_media_internal.revoke_pilot_fal_account_approval(
  p_job text,p_user uuid,p_project text,p_scope text,p_approval text,p_reason text,p_evidence text,p_revocation text
) returns text language plpgsql security invoker set search_path='' as $$
declare approved luminar_media_internal.pilot_fal_account_approvals%rowtype;
  obs luminar_media_internal.pilot_fal_dispatch_identities%rowtype;
  prior luminar_media_internal.pilot_fal_account_revocations%rowtype;
  expected text;
begin
  if current_user<>'postgres' or session_user<>'postgres' then raise exception 'operator required' using errcode='42501'; end if;
  if p_job is null or p_job !~ '^[a-f0-9]{64}$' or p_user is null or p_project is null or p_project !~ '^[a-z0-9]{20}$'
    or p_scope is null or p_scope !~ '^[a-f0-9]{64}$' or p_approval is null or p_approval !~ '^[a-f0-9]{64}$'
    or p_reason is null or p_reason not in ('credential_compromised','credential_rotated','account_mismatch','approval_withdrawn')
    or p_evidence is null or p_evidence !~ '^[a-f0-9]{64}$' or p_evidence in (p_approval,p_scope)
    or p_revocation is null or p_revocation !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid fal account revocation' using errcode='22023'; end if;
  expected:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.format(
    '["fal-account-revocation-v1","%s","%s","%s","%s","%s","%s","%s"]',p_job,p_user,p_project,p_scope,p_approval,p_reason,p_evidence),'UTF8')),'hex');
  if p_revocation<>expected then raise exception 'invalid fal account revocation digest' using errcode='22023'; end if;
  perform 1 from luminar_media_internal.jobs where job_key=p_job and user_id=p_user for update;
  if not found then raise exception 'fal account approval unavailable' using errcode='22023'; end if;
  select * into approved from luminar_media_internal.pilot_fal_account_approvals where job_key=p_job and approval_sha256=p_approval;
  if not found then raise exception 'fal account approval unavailable' using errcode='22023'; end if;
  select * into obs from luminar_media_internal.pilot_fal_dispatch_identities where job_key=p_job and identity_sha256=approved.identity_sha256 and scope_sha256=p_scope;
  if not found or obs.manifest::jsonb->'context'->>'projectRef' is distinct from p_project
    or obs.manifest::jsonb->'context'->>'userId' is distinct from p_user::text
    or p_evidence in (approved.identity_sha256,approved.provider_account_sha256,approved.source_evidence_sha256) then
    raise exception 'fal account approval unavailable' using errcode='22023'; end if;
  if approved.approval_sha256<>luminar_media_internal.fal_account_approval_digest(p_job,p_user,p_project,p_scope,approved.identity_sha256,
    approved.provider_account_sha256,approved.source_evidence_sha256,
    pg_catalog.to_char(approved.valid_from at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    pg_catalog.to_char(approved.valid_until at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) then
    raise exception 'fal account approval digest mismatch' using errcode='22023'; end if;
  insert into luminar_media_internal.pilot_fal_account_revocations(job_key,approval_sha256,reason,evidence_sha256,revocation_sha256)
    values(p_job,p_approval,p_reason,p_evidence,p_revocation) on conflict(job_key) do nothing;
  select * into prior from luminar_media_internal.pilot_fal_account_revocations where job_key=p_job;
  if not found or prior.revocation_sha256<>p_revocation then raise exception 'fal account revocation conflict' using errcode='22023'; end if;
  return prior.revocation_sha256;
end $$;
revoke all on function luminar_media_internal.revoke_pilot_fal_account_approval(text,uuid,text,text,text,text,text,text) from public,anon,authenticated,service_role;
