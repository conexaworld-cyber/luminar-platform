create table public.data_retention_operational_evidence_events (
  id uuid primary key default gen_random_uuid(),
  policy_key text not null references public.data_retention_policy_registry(policy_key) on delete restrict,
  evidence_key text not null check (evidence_key in (
    'implementation_verified',
    'data_inventory_reconciled',
    'lifecycle_tests_passed',
    'accountable_owner_assigned',
    'monitoring_enabled'
  )),
  attestation_revision integer not null check (attestation_revision >= 1),
  event_type text not null check (event_type in ('submitted', 'validated', 'rejected')),
  actor_user_id uuid not null,
  actor_role text not null check (actor_role in ('privacy_operator', 'privacy_evidence_reviewer')),
  accountable_owner_user_id uuid,
  evidence_reference text,
  evidence_sha256 text,
  valid_until timestamptz,
  review_of_event_id uuid references public.data_retention_operational_evidence_events(id) on delete restrict,
  decision_reference text,
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  constraint retention_operational_submission_fields check (
    (
      event_type = 'submitted'
      and actor_role = 'privacy_operator'
      and accountable_owner_user_id = actor_user_id
      and evidence_reference is not null
      and evidence_reference ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$'
      and evidence_reference !~* '^https?://'
      and evidence_sha256 is not null
      and evidence_sha256 ~ '^[0-9a-f]{64}$'
      and valid_until is not null
      and review_of_event_id is null
      and decision_reference is null
    )
    or
    (
      event_type in ('validated', 'rejected')
      and actor_role = 'privacy_evidence_reviewer'
      and accountable_owner_user_id is null
      and evidence_reference is null
      and evidence_sha256 is null
      and valid_until is null
      and review_of_event_id is not null
      and decision_reference is not null
      and decision_reference ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$'
      and decision_reference !~* '^https?://'
  )
  )
);

create unique index data_retention_operational_submission_revision_uidx
  on public.data_retention_operational_evidence_events(policy_key, evidence_key, attestation_revision)
  where event_type = 'submitted';
create unique index data_retention_operational_review_once_uidx
  on public.data_retention_operational_evidence_events(review_of_event_id)
  where review_of_event_id is not null;
create index data_retention_operational_history_idx
  on public.data_retention_operational_evidence_events(policy_key, evidence_key, attestation_revision desc, created_at desc);
create index data_retention_operational_events_created_idx
  on public.data_retention_operational_evidence_events(created_at desc);

alter table public.data_retention_operational_evidence_events enable row level security;
revoke all on table public.data_retention_operational_evidence_events from public, anon, authenticated, service_role;
grant select, insert on table public.data_retention_operational_evidence_events to service_role;
grant select on table public.data_retention_policy_registry to service_role;

create or replace function public.enforce_retention_operational_evidence_event()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_submission public.data_retention_operational_evidence_events%rowtype;
  v_latest_submission_id uuid;
  v_latest_revision integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.policy_key || ':' || new.evidence_key, 0)
  );

  if new.event_type = 'submitted' then
    if new.actor_role <> 'privacy_operator'
       or new.accountable_owner_user_id is distinct from new.actor_user_id then
      raise exception using errcode = '42501',
        message = 'an authorized privacy operator must own and submit operational evidence';
    end if;

    if new.valid_until is null or new.valid_until <= pg_catalog.clock_timestamp() then
      raise exception using errcode = '22023',
        message = 'operational evidence must have a future review-validity date';
    end if;

    select id, attestation_revision
      into v_latest_submission_id, v_latest_revision
    from public.data_retention_operational_evidence_events
    where policy_key = new.policy_key
      and evidence_key = new.evidence_key
      and event_type = 'submitted'
    order by attestation_revision desc
    limit 1;

    if not found then
      v_latest_revision := 0;
    elsif not exists (
      select 1
      from public.data_retention_operational_evidence_events decision
      where decision.review_of_event_id = v_latest_submission_id
        and decision.event_type in ('validated', 'rejected')
    ) then
      raise exception using errcode = '55000',
        message = 'the previous operational evidence submission must be reviewed before a new revision';
    end if;

    if new.attestation_revision <> v_latest_revision + 1 then
      raise exception using errcode = '22023',
        message = 'operational evidence revision must be the next sequential revision';
    end if;

    return new;
  end if;

  if new.actor_role <> 'privacy_evidence_reviewer'
     or new.review_of_event_id is null then
    raise exception using errcode = '42501',
      message = 'a separate operational evidence reviewer is required';
  end if;

  select *
    into v_submission
  from public.data_retention_operational_evidence_events
  where id = new.review_of_event_id
    and event_type = 'submitted'
  for key share;

  if not found
     or v_submission.policy_key is distinct from new.policy_key
     or v_submission.evidence_key is distinct from new.evidence_key
     or v_submission.attestation_revision is distinct from new.attestation_revision then
    raise exception using errcode = '22023',
      message = 'review must reference the exact submitted operational evidence revision';
  end if;

  if new.actor_user_id = v_submission.accountable_owner_user_id then
    raise exception using errcode = '42501',
      message = 'the operational evidence owner cannot validate their own submission';
  end if;

  select coalesce(max(attestation_revision), 0)
    into v_latest_revision
  from public.data_retention_operational_evidence_events
  where policy_key = new.policy_key
    and evidence_key = new.evidence_key
    and event_type = 'submitted';

  if new.attestation_revision <> v_latest_revision then
    raise exception using errcode = '22023',
      message = 'only the latest operational evidence revision can be reviewed';
  end if;

  if exists (
    select 1
    from public.data_retention_operational_evidence_events
    where review_of_event_id = new.review_of_event_id
  ) then
    raise exception using errcode = '23505',
      message = 'this operational evidence submission already has an administrative decision';
  end if;

  return new;
end;
$function$;

revoke all on function public.enforce_retention_operational_evidence_event()
  from public, anon, authenticated, service_role;

create trigger data_retention_operational_evidence_event_guard
before insert on public.data_retention_operational_evidence_events
for each row execute function public.enforce_retention_operational_evidence_event();

create or replace function public.prevent_retention_operational_evidence_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  raise exception using errcode = '42501',
    message = 'retention operational evidence history is append-only';
end;
$function$;

revoke all on function public.prevent_retention_operational_evidence_mutation()
  from public, anon, authenticated, service_role;

create trigger data_retention_operational_evidence_append_only
before update or delete on public.data_retention_operational_evidence_events
for each row execute function public.prevent_retention_operational_evidence_mutation();

create trigger data_retention_operational_evidence_no_truncate
before truncate on public.data_retention_operational_evidence_events
for each statement execute function public.prevent_retention_operational_evidence_mutation();

create or replace view public.data_retention_operational_evidence_current
with (security_invoker = true)
as
with latest_submissions as (
  select distinct on (policy_key, evidence_key)
    id,
    policy_key,
    evidence_key,
    attestation_revision,
    actor_user_id,
    accountable_owner_user_id,
    evidence_reference,
    evidence_sha256,
    valid_until,
    created_at
  from public.data_retention_operational_evidence_events
  where event_type = 'submitted'
  order by policy_key, evidence_key, attestation_revision desc
)
select
  submission.id as submission_event_id,
  submission.policy_key,
  submission.evidence_key,
  submission.attestation_revision,
  submission.accountable_owner_user_id,
  submission.evidence_reference,
  submission.evidence_sha256,
  submission.valid_until,
  submission.created_at as submitted_at,
  case
    when decision.event_type = 'validated' then 'validated'
    when decision.event_type = 'rejected' then 'rejected'
    else 'pending_review'
  end as current_status,
  decision.id as decision_event_id,
  decision.actor_user_id as reviewer_user_id,
  decision.actor_role as reviewer_role,
  decision.decision_reference,
  decision.created_at as reviewed_at
from latest_submissions submission
left join public.data_retention_operational_evidence_events decision
  on decision.review_of_event_id = submission.id;

revoke all on public.data_retention_operational_evidence_current
  from public, anon, authenticated, service_role;
grant select on public.data_retention_operational_evidence_current to service_role;

comment on table public.data_retention_operational_evidence_events is
  'Versioned append-only operational evidence journal. A privacy operator submits evidence as its accountable owner; a distinct privacy evidence reviewer validates or rejects the exact revision. No deletion or retention execution is authorized by these records.';
comment on view public.data_retention_operational_evidence_current is
  'Server-only latest operational evidence submission per category/check with pending, validated or rejected status. Only validated, non-expired evidence may count toward readiness.';
comment on column public.data_retention_operational_evidence_events.actor_user_id is
  'Supabase Auth UUID stored as restricted audit metadata without an auth.users foreign key so user offboarding cannot cascade-delete operational evidence history.';

      and evidence_sha256 is not null
      and evidence_sha256 ~ '^[0-9a-f]{64}$'
      and valid_until is not null
      and review_of_event_id is null
      and decision_reference is null
    )
    or
    (
      event_type in ('validated', 'rejected')
      and actor_role = 'privacy_evidence_reviewer'
      and accountable_owner_user_id is null
      and evidence_reference is null
      and evidence_sha256 is null
      and valid_until is null
      and review_of_event_id is not null
      and decision_reference is not null
      and decision_reference ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$'
      and decision_reference !~* '^https?://'
    )
  )
);

create unique index data_retention_operational_submission_revision_uidx
  on public.data_retention_operational_evidence_events(policy_key, evidence_key, attestation_revision)
  where event_type = 'submitted';
create unique index data_retention_operational_review_once_uidx
  on public.data_retention_operational_evidence_events(review_of_event_id)
  where review_of_event_id is not null;
create index data_retention_operational_history_idx
  on public.data_retention_operational_evidence_events(policy_key, evidence_key, attestation_revision desc, created_at desc);
create index data_retention_operational_events_created_idx
  on public.data_retention_operational_evidence_events(created_at desc);

alter table public.data_retention_operational_evidence_events enable row level security;
revoke all on table public.data_retention_operational_evidence_events from public, anon, authenticated, service_role;
grant select, insert on table public.data_retention_operational_evidence_events to service_role;
grant select on table public.data_retention_policy_registry to service_role;

create or replace function public.enforce_retention_operational_evidence_event()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_submission public.data_retention_operational_evidence_events%rowtype;
  v_latest_submission_id uuid;
  v_latest_revision integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.policy_key || ':' || new.evidence_key, 0)
  );

  if new.event_type = 'submitted' then
    if new.actor_role <> 'privacy_operator'
       or new.accountable_owner_user_id is distinct from new.actor_user_id then
      raise exception using errcode = '42501',
        message = 'an authorized privacy operator must own and submit operational evidence';
    end if;

    if new.valid_until is null or new.valid_until <= pg_catalog.clock_timestamp() then
      raise exception using errcode = '22023',
        message = 'operational evidence must have a future review-validity date';
    end if;

    select id, attestation_revision
      into v_latest_submission_id, v_latest_revision
    from public.data_retention_operational_evidence_events
    where policy_key = new.policy_key
      and evidence_key = new.evidence_key
      and event_type = 'submitted'
    order by attestation_revision desc
    limit 1;

    if not found then
      v_latest_revision := 0;
    elsif not exists (
      select 1
      from public.data_retention_operational_evidence_events decision
      where decision.review_of_event_id = v_latest_submission_id
        and decision.event_type in ('validated', 'rejected')
    ) then
      raise exception using errcode = '55000',
        message = 'the previous operational evidence submission must be reviewed before a new revision';
    end if;

    if new.attestation_revision <> v_latest_revision + 1 then
      raise exception using errcode = '22023',
        message = 'operational evidence revision must be the next sequential revision';
    end if;

    return new;
  end if;

  if new.actor_role <> 'privacy_evidence_reviewer'
     or new.review_of_event_id is null then
    raise exception using errcode = '42501',
      message = 'a separate operational evidence reviewer is required';
  end if;

  select *
    into v_submission
  from public.data_retention_operational_evidence_events
  where id = new.review_of_event_id
    and event_type = 'submitted'
  for key share;

  if not found
     or v_submission.policy_key is distinct from new.policy_key
     or v_submission.evidence_key is distinct from new.evidence_key
     or v_submission.attestation_revision is distinct from new.attestation_revision then
    raise exception using errcode = '22023',
      message = 'review must reference the exact submitted operational evidence revision';
  end if;

  if new.actor_user_id = v_submission.accountable_owner_user_id then
    raise exception using errcode = '42501',
      message = 'the operational evidence owner cannot validate their own submission';
  end if;

  select coalesce(max(attestation_revision), 0)
    into v_latest_revision
  from public.data_retention_operational_evidence_events
  where policy_key = new.policy_key
    and evidence_key = new.evidence_key
    and event_type = 'submitted';

  if new.attestation_revision <> v_latest_revision then
    raise exception using errcode = '22023',
      message = 'only the latest operational evidence revision can be reviewed';
  end if;

  if exists (
    select 1
    from public.data_retention_operational_evidence_events
    where review_of_event_id = new.review_of_event_id
  ) then
    raise exception using errcode = '23505',
      message = 'this operational evidence submission already has an administrative decision';
  end if;

  return new;
end;
$function$;

revoke all on function public.enforce_retention_operational_evidence_event()
  from public, anon, authenticated, service_role;

create trigger data_retention_operational_evidence_event_guard
before insert on public.data_retention_operational_evidence_events
for each row execute function public.enforce_retention_operational_evidence_event();

create or replace function public.prevent_retention_operational_evidence_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  raise exception using errcode = '42501',
    message = 'retention operational evidence history is append-only';
end;
$function$;

revoke all on function public.prevent_retention_operational_evidence_mutation()
  from public, anon, authenticated, service_role;

create trigger data_retention_operational_evidence_append_only
before update or delete on public.data_retention_operational_evidence_events
for each row execute function public.prevent_retention_operational_evidence_mutation();

create trigger data_retention_operational_evidence_no_truncate
before truncate on public.data_retention_operational_evidence_events
for each statement execute function public.prevent_retention_operational_evidence_mutation();

create or replace view public.data_retention_operational_evidence_current
with (security_invoker = true)
as
with latest_submissions as (
  select distinct on (policy_key, evidence_key)
    id,
    policy_key,
    evidence_key,
    attestation_revision,
    actor_user_id,
    accountable_owner_user_id,
    evidence_reference,
    evidence_sha256,
    valid_until,
    created_at
  from public.data_retention_operational_evidence_events
  where event_type = 'submitted'
  order by policy_key, evidence_key, attestation_revision desc
)
select
  submission.id as submission_event_id,
  submission.policy_key,
  submission.evidence_key,
  submission.attestation_revision,
  submission.accountable_owner_user_id,
  submission.evidence_reference,
  submission.evidence_sha256,
  submission.valid_until,
  submission.created_at as submitted_at,
  case
    when decision.event_type = 'validated' then 'validated'
    when decision.event_type = 'rejected' then 'rejected'
    else 'pending_review'
  end as current_status,
  decision.id as decision_event_id,
  decision.actor_user_id as reviewer_user_id,
  decision.actor_role as reviewer_role,
  decision.decision_reference,
  decision.created_at as reviewed_at
from latest_submissions submission
left join public.data_retention_operational_evidence_events decision
  on decision.review_of_event_id = submission.id;

revoke all on public.data_retention_operational_evidence_current
  from public, anon, authenticated, service_role;
grant select on public.data_retention_operational_evidence_current to service_role;

comment on table public.data_retention_operational_evidence_events is
  'Versioned append-only operational evidence journal. A privacy operator submits evidence as its accountable owner; a distinct privacy evidence reviewer validates or rejects the exact revision. No deletion or retention execution is authorized by these records.';
comment on view public.data_retention_operational_evidence_current is
  'Server-only latest operational evidence submission per category/check with pending, validated or rejected status. Only validated, non-expired evidence may count toward readiness.';
comment on column public.data_retention_operational_evidence_events.actor_user_id is
  'Supabase Auth UUID stored as restricted audit metadata without an auth.users foreign key so user offboarding cannot cascade-delete operational evidence history.';

    )
  )
);

create unique index data_retention_operational_submission_revision_uidx
  on public.data_retention_operational_evidence_events(policy_key, evidence_key, attestation_revision)
  where event_type = 'submitted';
create unique index data_retention_operational_review_once_uidx
  on public.data_retention_operational_evidence_events(review_of_event_id)
  where review_of_event_id is not null;
create index data_retention_operational_history_idx
  on public.data_retention_operational_evidence_events(policy_key, evidence_key, attestation_revision desc, created_at desc);
create index data_retention_operational_events_created_idx
  on public.data_retention_operational_evidence_events(created_at desc);

alter table public.data_retention_operational_evidence_events enable row level security;
revoke all on table public.data_retention_operational_evidence_events from public, anon, authenticated, service_role;
grant select, insert on table public.data_retention_operational_evidence_events to service_role;
grant select on table public.data_retention_policy_registry to service_role;

create or replace function public.enforce_retention_operational_evidence_event()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_submission public.data_retention_operational_evidence_events%rowtype;
  v_latest_submission_id uuid;
  v_latest_revision integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.policy_key || ':' || new.evidence_key, 0)
  );

  if new.event_type = 'submitted' then
    if new.actor_role <> 'privacy_operator'
       or new.accountable_owner_user_id is distinct from new.actor_user_id then
      raise exception using errcode = '42501',
        message = 'an authorized privacy operator must own and submit operational evidence';
    end if;

    if new.valid_until is null or new.valid_until <= pg_catalog.clock_timestamp() then
      raise exception using errcode = '22023',
        message = 'operational evidence must have a future review-validity date';
    end if;

    select id, attestation_revision
      into v_latest_submission_id, v_latest_revision
    from public.data_retention_operational_evidence_events
    where policy_key = new.policy_key
      and evidence_key = new.evidence_key
      and event_type = 'submitted'
    order by attestation_revision desc
    limit 1;

    if not found then
      v_latest_revision := 0;
    elsif not exists (
      select 1
      from public.data_retention_operational_evidence_events decision
      where decision.review_of_event_id = v_latest_submission_id
        and decision.event_type in ('validated', 'rejected')
    ) then
      raise exception using errcode = '55000',
        message = 'the previous operational evidence submission must be reviewed before a new revision';
    end if;

    if new.attestation_revision <> v_latest_revision + 1 then
      raise exception using errcode = '22023',
        message = 'operational evidence revision must be the next sequential revision';
    end if;

    return new;
  end if;

  if new.actor_role <> 'privacy_evidence_reviewer'
     or new.review_of_event_id is null then
    raise exception using errcode = '42501',
      message = 'a separate operational evidence reviewer is required';
  end if;

  select *
    into v_submission
  from public.data_retention_operational_evidence_events
  where id = new.review_of_event_id
    and event_type = 'submitted'
  for key share;

  if not found
     or v_submission.policy_key is distinct from new.policy_key
     or v_submission.evidence_key is distinct from new.evidence_key
     or v_submission.attestation_revision is distinct from new.attestation_revision then
    raise exception using errcode = '22023',
      message = 'review must reference the exact submitted operational evidence revision';
  end if;

  if new.actor_user_id = v_submission.accountable_owner_user_id then
    raise exception using errcode = '42501',
      message = 'the operational evidence owner cannot validate their own submission';
  end if;

  select coalesce(max(attestation_revision), 0)
    into v_latest_revision
  from public.data_retention_operational_evidence_events
  where policy_key = new.policy_key
    and evidence_key = new.evidence_key
    and event_type = 'submitted';

  if new.attestation_revision <> v_latest_revision then
    raise exception using errcode = '22023',
      message = 'only the latest operational evidence revision can be reviewed';
  end if;

  if exists (
    select 1
    from public.data_retention_operational_evidence_events
    where review_of_event_id = new.review_of_event_id
  ) then
    raise exception using errcode = '23505',
      message = 'this operational evidence submission already has an administrative decision';
  end if;

  return new;
end;
$function$;

revoke all on function public.enforce_retention_operational_evidence_event()
  from public, anon, authenticated, service_role;

create trigger data_retention_operational_evidence_event_guard
before insert on public.data_retention_operational_evidence_events
for each row execute function public.enforce_retention_operational_evidence_event();

create or replace function public.prevent_retention_operational_evidence_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  raise exception using errcode = '42501',
    message = 'retention operational evidence history is append-only';
end;
$function$;

revoke all on function public.prevent_retention_operational_evidence_mutation()
  from public, anon, authenticated, service_role;

create trigger data_retention_operational_evidence_append_only
before update or delete on public.data_retention_operational_evidence_events
for each row execute function public.prevent_retention_operational_evidence_mutation();

create trigger data_retention_operational_evidence_no_truncate
before truncate on public.data_retention_operational_evidence_events
for each statement execute function public.prevent_retention_operational_evidence_mutation();

create or replace view public.data_retention_operational_evidence_current
with (security_invoker = true)
as
with latest_submissions as (
  select distinct on (policy_key, evidence_key)
    id,
    policy_key,
    evidence_key,
    attestation_revision,
    actor_user_id,
    accountable_owner_user_id,
    evidence_reference,
    evidence_sha256,
    valid_until,
    created_at
  from public.data_retention_operational_evidence_events
  where event_type = 'submitted'
  order by policy_key, evidence_key, attestation_revision desc
)
select
  submission.id as submission_event_id,
  submission.policy_key,
  submission.evidence_key,
  submission.attestation_revision,
  submission.accountable_owner_user_id,
  submission.evidence_reference,
  submission.evidence_sha256,
  submission.valid_until,
  submission.created_at as submitted_at,
  case
    when decision.event_type = 'validated' then 'validated'
    when decision.event_type = 'rejected' then 'rejected'
    else 'pending_review'
  end as current_status,
  decision.id as decision_event_id,
  decision.actor_user_id as reviewer_user_id,
  decision.actor_role as reviewer_role,
  decision.decision_reference,
  decision.created_at as reviewed_at
from latest_submissions submission
left join public.data_retention_operational_evidence_events decision
  on decision.review_of_event_id = submission.id;

revoke all on public.data_retention_operational_evidence_current
  from public, anon, authenticated, service_role;
grant select on public.data_retention_operational_evidence_current to service_role;

comment on table public.data_retention_operational_evidence_events is
  'Versioned append-only operational evidence journal. A privacy operator submits evidence as its accountable owner; a distinct privacy evidence reviewer validates or rejects the exact revision. No deletion or retention execution is authorized by these records.';
comment on view public.data_retention_operational_evidence_current is
  'Server-only latest operational evidence submission per category/check with pending, validated or rejected status. Only validated, non-expired evidence may count toward readiness.';
comment on column public.data_retention_operational_evidence_events.actor_user_id is
  'Supabase Auth UUID stored as restricted audit metadata without an auth.users foreign key so user offboarding cannot cascade-delete operational evidence history.';

      and evidence_sha256 is not null
      and evidence_sha256 ~ '^[0-9a-f]{64}$'
      and valid_until is not null
      and review_of_event_id is null
      and decision_reference is null
    )
    or
    (
      event_type in ('validated', 'rejected')
      and actor_role = 'privacy_evidence_reviewer'
      and accountable_owner_user_id is null
      and evidence_reference is null
      and evidence_sha256 is null
      and valid_until is null
      and review_of_event_id is not null
      and decision_reference is not null
      and decision_reference ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$'
      and decision_reference !~* '^https?://'
    )
  )
);

create unique index data_retention_operational_submission_revision_uidx
  on public.data_retention_operational_evidence_events(policy_key, evidence_key, attestation_revision)
  where event_type = 'submitted';
create unique index data_retention_operational_review_once_uidx
  on public.data_retention_operational_evidence_events(review_of_event_id)
  where review_of_event_id is not null;
create index data_retention_operational_history_idx
  on public.data_retention_operational_evidence_events(policy_key, evidence_key, attestation_revision desc, created_at desc);
create index data_retention_operational_events_created_idx
  on public.data_retention_operational_evidence_events(created_at desc);

alter table public.data_retention_operational_evidence_events enable row level security;
revoke all on table public.data_retention_operational_evidence_events from public, anon, authenticated, service_role;
grant select, insert on table public.data_retention_operational_evidence_events to service_role;
grant select on table public.data_retention_policy_registry to service_role;

create or replace function public.enforce_retention_operational_evidence_event()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_submission public.data_retention_operational_evidence_events%rowtype;
  v_latest_submission_id uuid;
  v_latest_revision integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.policy_key || ':' || new.evidence_key, 0)
  );

  if new.event_type = 'submitted' then
    if new.actor_role <> 'privacy_operator'
       or new.accountable_owner_user_id is distinct from new.actor_user_id then
      raise exception using errcode = '42501',
        message = 'an authorized privacy operator must own and submit operational evidence';
    end if;

    if new.valid_until is null or new.valid_until <= pg_catalog.clock_timestamp() then
      raise exception using errcode = '22023',
        message = 'operational evidence must have a future review-validity date';
    end if;

    select id, attestation_revision
      into v_latest_submission_id, v_latest_revision
    from public.data_retention_operational_evidence_events
    where policy_key = new.policy_key
      and evidence_key = new.evidence_key
      and event_type = 'submitted'
    order by attestation_revision desc
    limit 1;

    if not found then
      v_latest_revision := 0;
    elsif not exists (
      select 1
      from public.data_retention_operational_evidence_events decision
      where decision.review_of_event_id = v_latest_submission_id
        and decision.event_type in ('validated', 'rejected')
    ) then
      raise exception using errcode = '55000',
        message = 'the previous operational evidence submission must be reviewed before a new revision';
    end if;

    if new.attestation_revision <> v_latest_revision + 1 then
      raise exception using errcode = '22023',
        message = 'operational evidence revision must be the next sequential revision';
    end if;

    return new;
  end if;

  if new.actor_role <> 'privacy_evidence_reviewer'
     or new.review_of_event_id is null then
    raise exception using errcode = '42501',
      message = 'a separate operational evidence reviewer is required';
  end if;

  select *
    into v_submission
  from public.data_retention_operational_evidence_events
  where id = new.review_of_event_id
    and event_type = 'submitted'
  for key share;

  if not found
     or v_submission.policy_key is distinct from new.policy_key
     or v_submission.evidence_key is distinct from new.evidence_key
     or v_submission.attestation_revision is distinct from new.attestation_revision then
    raise exception using errcode = '22023',
      message = 'review must reference the exact submitted operational evidence revision';
  end if;

  if new.actor_user_id = v_submission.accountable_owner_user_id then
    raise exception using errcode = '42501',
      message = 'the operational evidence owner cannot validate their own submission';
  end if;

  select coalesce(max(attestation_revision), 0)
    into v_latest_revision
  from public.data_retention_operational_evidence_events
  where policy_key = new.policy_key
    and evidence_key = new.evidence_key
    and event_type = 'submitted';

  if new.attestation_revision <> v_latest_revision then
    raise exception using errcode = '22023',
      message = 'only the latest operational evidence revision can be reviewed';
  end if;

  if exists (
    select 1
    from public.data_retention_operational_evidence_events
    where review_of_event_id = new.review_of_event_id
  ) then
    raise exception using errcode = '23505',
      message = 'this operational evidence submission already has an administrative decision';
  end if;

  return new;
end;
$function$;

revoke all on function public.enforce_retention_operational_evidence_event()
  from public, anon, authenticated, service_role;

create trigger data_retention_operational_evidence_event_guard
before insert on public.data_retention_operational_evidence_events
for each row execute function public.enforce_retention_operational_evidence_event();

create or replace function public.prevent_retention_operational_evidence_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  raise exception using errcode = '42501',
    message = 'retention operational evidence history is append-only';
end;
$function$;

revoke all on function public.prevent_retention_operational_evidence_mutation()
  from public, anon, authenticated, service_role;

create trigger data_retention_operational_evidence_append_only
before update or delete on public.data_retention_operational_evidence_events
for each row execute function public.prevent_retention_operational_evidence_mutation();

create trigger data_retention_operational_evidence_no_truncate
before truncate on public.data_retention_operational_evidence_events
for each statement execute function public.prevent_retention_operational_evidence_mutation();

create or replace view public.data_retention_operational_evidence_current
with (security_invoker = true)
as
with latest_submissions as (
  select distinct on (policy_key, evidence_key)
    id,
    policy_key,
    evidence_key,
    attestation_revision,
    actor_user_id,
    accountable_owner_user_id,
    evidence_reference,
    evidence_sha256,
    valid_until,
    created_at
  from public.data_retention_operational_evidence_events
  where event_type = 'submitted'
  order by policy_key, evidence_key, attestation_revision desc
)
select
  submission.id as submission_event_id,
  submission.policy_key,
  submission.evidence_key,
  submission.attestation_revision,
  submission.accountable_owner_user_id,
  submission.evidence_reference,
  submission.evidence_sha256,
  submission.valid_until,
  submission.created_at as submitted_at,
  case
    when decision.event_type = 'validated' then 'validated'
    when decision.event_type = 'rejected' then 'rejected'
    else 'pending_review'
  end as current_status,
  decision.id as decision_event_id,
  decision.actor_user_id as reviewer_user_id,
  decision.actor_role as reviewer_role,
  decision.decision_reference,
  decision.created_at as reviewed_at
from latest_submissions submission
left join public.data_retention_operational_evidence_events decision
  on decision.review_of_event_id = submission.id;

revoke all on public.data_retention_operational_evidence_current
  from public, anon, authenticated, service_role;
grant select on public.data_retention_operational_evidence_current to service_role;

comment on table public.data_retention_operational_evidence_events is
  'Versioned append-only operational evidence journal. A privacy operator submits evidence as its accountable owner; a distinct privacy evidence reviewer validates or rejects the exact revision. No deletion or retention execution is authorized by these records.';
comment on view public.data_retention_operational_evidence_current is
  'Server-only latest operational evidence submission per category/check with pending, validated or rejected status. Only validated, non-expired evidence may count toward readiness.';
comment on column public.data_retention_operational_evidence_events.actor_user_id is
  'Supabase Auth UUID stored as restricted audit metadata without an auth.users foreign key so user offboarding cannot cascade-delete operational evidence history.';
