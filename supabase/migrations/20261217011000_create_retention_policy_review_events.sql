create table public.data_retention_policy_review_events (
  id uuid primary key default gen_random_uuid(),
  policy_key text not null
    references public.data_retention_policy_registry(policy_key) on delete restrict,
  policy_revision integer not null check (policy_revision >= 1),
  review_decision text not null
    check (review_decision in ('approved','rejected','changes_requested','withdrawn')),
  actor_user_id uuid not null,
  actor_role text not null
    check (actor_role = 'privacy_legal_reviewer'),
  data_category text not null,
  system_area text not null,
  processing_purpose text not null,
  retention_trigger text not null
    check (pg_catalog.char_length(pg_catalog.btrim(retention_trigger)) between 8 and 1000),
  retention_period_days integer
    check (retention_period_days is null or retention_period_days between 1 and 36500),
  disposition text
    check (disposition is null or disposition in ('delete','anonymize','aggregate','archive','manual_review')),
  legal_basis_reference text not null
    check (
      pg_catalog.char_length(legal_basis_reference) between 3 and 200
      and legal_basis_reference ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$'
    ),
  approval_reference text not null
    check (
      pg_catalog.char_length(approval_reference) between 3 and 200
      and approval_reference ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$'
    ),
  approval_document_sha256 text
    check (approval_document_sha256 is null or approval_document_sha256 ~ '^[0-9a-f]{64}$'),
  reviewed_at timestamptz not null default pg_catalog.clock_timestamp(),
  approved_at timestamptz,
  constraint data_retention_policy_review_decision_consistency check (
    (
      review_decision = 'approved'
      and retention_period_days is not null
      and disposition is not null
      and approval_document_sha256 is not null
      and approved_at is not null
    )
    or
    (
      review_decision <> 'approved'
      and retention_period_days is null
      and disposition is null
      and approval_document_sha256 is null
      and approved_at is null
    )
  ),
  constraint data_retention_policy_review_revision_unique
    unique (policy_key, policy_revision)
);

create index data_retention_policy_review_latest_idx
  on public.data_retention_policy_review_events(policy_key, policy_revision desc);

alter table public.data_retention_policy_review_events enable row level security;

revoke all on table public.data_retention_policy_review_events
  from public, anon, authenticated, service_role;
grant select, insert on table public.data_retention_policy_review_events to service_role;

-- The revision trigger checks the category snapshot and serializes review
-- revisions per policy key. The server supplies the reviewer identity only
-- after validating the server-managed privacy_legal_reviewer claim.
create or replace function public.enforce_retention_policy_review_revision()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_expected_revision integer;
  v_data_category text;
  v_system_area text;
  v_processing_purpose text;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.policy_key, 0)
  );

  select
    data_category,
    system_area,
    processing_purpose
  into
    v_data_category,
    v_system_area,
    v_processing_purpose
  from public.data_retention_policy_registry
  where policy_key = new.policy_key;

  if not found then
    raise exception using errcode = '23503', message = 'retention policy key does not exist';
  end if;

  if new.data_category is distinct from v_data_category
     or new.system_area is distinct from v_system_area
     or new.processing_purpose is distinct from v_processing_purpose then
    raise exception using errcode = '23514', message = 'review snapshot does not match the registered policy category';
  end if;

  select pg_catalog.coalesce(pg_catalog.max(policy_revision), 0) + 1
  into v_expected_revision
  from public.data_retention_policy_review_events
  where policy_key = new.policy_key;

  if new.policy_revision <> v_expected_revision then
    raise exception using errcode = '22023',
      message = 'policy review revision must be the next sequential revision';
  end if;

  new.reviewed_at := pg_catalog.clock_timestamp();
  if new.review_decision = 'approved' then
    new.approved_at := new.reviewed_at;
  else
    new.approved_at := null;
  end if;

  return new;
end;
$function$;

revoke all on function public.enforce_retention_policy_review_revision()
  from public, anon, authenticated, service_role;

create trigger data_retention_policy_review_revision_guard
before insert on public.data_retention_policy_review_events
for each row execute function public.enforce_retention_policy_review_revision();

create or replace function public.prevent_retention_policy_review_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  raise exception using errcode = '42501', message = 'retention policy review history is append-only';
end;
$function$;

revoke all on function public.prevent_retention_policy_review_mutation()
  from public, anon, authenticated, service_role;

create trigger data_retention_policy_review_append_only
before update or delete on public.data_retention_policy_review_events
for each row execute function public.prevent_retention_policy_review_mutation();

grant select on table public.data_retention_policy_registry to service_role;

create or replace view public.data_retention_policy_latest_review
with (security_invoker = true)
as
select distinct on (policy_key)
  id,
  policy_key,
  policy_revision,
  review_decision,
  actor_user_id,
  actor_role,
  data_category,
  system_area,
  processing_purpose,
  retention_trigger,
  retention_period_days,
  disposition,
  legal_basis_reference,
  approval_reference,
  approval_document_sha256,
  reviewed_at,
  approved_at
from public.data_retention_policy_review_events
order by policy_key, policy_revision desc;

revoke all on public.data_retention_policy_latest_review
  from public, anon, authenticated, service_role;
grant select on public.data_retention_policy_latest_review to service_role;

comment on table public.data_retention_policy_review_events is
  'Versioned, append-only legal review decisions for retention policies. Stores reviewed policy snapshots and approval references. Not a retention executor and not a deletion authorization.';
comment on view public.data_retention_policy_latest_review is
  'Latest legal review decision per retention policy. Server-only, security-invoker view. An approved row is a legal review record, not proof that an archive implementation or deletion workflow is operational.';
comment on column public.data_retention_policy_review_events.actor_user_id is
  'Reviewer Auth UUID retained as restricted audit metadata without an auth.users foreign key, so reviewer offboarding cannot cascade-delete the review history.';

