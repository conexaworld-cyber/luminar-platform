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
