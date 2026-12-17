create table public.legal_acceptance_evidence_archive (
 id uuid primary key default gen_random_uuid(),
 source_acceptance_id uuid not null unique,
 subject_fingerprint text not null check(subject_fingerprint ~ '^[0-9a-f]{64}$'),
 fingerprint_algorithm text not null check(fingerprint_algorithm='HMAC-SHA-256'),
 fingerprint_key_version text not null check(fingerprint_key_version ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$'),
 action_type text not null check(action_type in ('accepted_terms','acknowledged_privacy')),
 locale text not null check(locale='pt-BR'),
 accepted_at timestamptz not null,
 document_version_id uuid not null,
 document_type text not null check(document_type in ('terms_of_use','privacy_notice')),
 document_version text not null check(pg_catalog.char_length(pg_catalog.btrim(document_version)) between 1 and 40),
 document_content_snapshot text not null,
 document_content_sha256 text not null check(document_content_sha256 ~ '^[0-9a-f]{64}$'),
 policy_key text not null references public.data_retention_policy_registry(policy_key) on delete restrict,
 policy_revision integer not null check(policy_revision>=1),
 reviewed_by_user_id uuid not null,
 reviewed_by_role text not null check(reviewed_by_role='privacy_legal_reviewer'),
 retention_trigger text not null check(pg_catalog.char_length(pg_catalog.btrim(retention_trigger)) between 8 and 1000),
 retention_period_days integer not null check(retention_period_days between 1 and 36500),
 disposition text not null check(disposition='archive'),
 legal_basis_reference text not null check(legal_basis_reference ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$'),
 approval_reference text not null check(approval_reference ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$'),
 approval_document_sha256 text not null check(approval_document_sha256 ~ '^[0-9a-f]{64}$'),
 policy_reviewed_at timestamptz not null,
 policy_approved_at timestamptz not null,
 archive_record_sha256 text not null check(archive_record_sha256 ~ '^[0-9a-f]{64}$'),
 archived_at timestamptz not null default pg_catalog.clock_timestamp(),
 constraint legal_acceptance_archive_policy_revision_fk
  foreign key(policy_key,policy_revision)
  references public.data_retention_policy_review_events(policy_key,policy_revision)
  on delete restrict
);
create index legal_acceptance_archive_policy_idx on public.legal_acceptance_evidence_archive(policy_key,policy_revision);
create index legal_acceptance_archive_time_idx on public.legal_acceptance_evidence_archive(archived_at desc);
alter table public.legal_acceptance_evidence_archive enable row level security;
revoke all on table public.legal_acceptance_evidence_archive from public,anon,authenticated,service_role;
grant select,insert on table public.legal_acceptance_evidence_archive to service_role;

grant select on table public.user_legal_acceptances to service_role;
grant select on table public.legal_document_versions to service_role;
grant select on table public.data_retention_policy_latest_review to service_role;

create or replace function public.validate_legal_acceptance_archive_insert()
returns trigger language plpgsql security invoker set search_path=''
as $function$
declare
 v_source record; v_document record; v_review record; v_expected_action text; v_payload jsonb;
begin
 if new.subject_fingerprint !~ '^[0-9a-f]{64}$'
    or new.fingerprint_key_version !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$' then
  raise exception using errcode='22023',message='invalid pseudonymous subject fingerprint';
 end if;
 select id,user_id,document_version_id,action_type,locale,occurred_at
 into v_source from public.user_legal_acceptances where id=new.source_acceptance_id;
 if not found then raise exception using errcode='P0002',message='source legal acceptance not found'; end if;
 select id,document_type,version,content_sha256,content_text,status
 into v_document from public.legal_document_versions where id=v_source.document_version_id;
 if not found or v_document.status='draft' then
  raise exception using errcode='23514',message='published legal document snapshot is required';
 end if;
 v_expected_action:=case when v_document.document_type='terms_of_use' then 'accepted_terms'
                         when v_document.document_type='privacy_notice' then 'acknowledged_privacy' else null end;
 if v_expected_action is null
   or v_source.action_type is distinct from v_expected_action
   or new.action_type is distinct from v_source.action_type
   or new.locale is distinct from v_source.locale
   or new.accepted_at is distinct from v_source.occurred_at
   or new.document_version_id is distinct from v_document.id
   or new.document_type is distinct from v_document.document_type
   or new.document_version is distinct from v_document.version
   or new.document_content_snapshot is distinct from v_document.content_text
   or new.document_content_sha256 is distinct from v_document.content_sha256 then
  raise exception using errcode='23514',message='archive snapshot does not match source acceptance and legal document';
 end if;
 if pg_catalog.encode(extensions.digest(pg_catalog.convert_to(new.document_content_snapshot,'UTF8'),'sha256'),'hex')
    is distinct from new.document_content_sha256 then
  raise exception using errcode='23514',message='legal document snapshot SHA-256 verification failed';
 end if;
 select * into v_review from public.data_retention_policy_latest_review where policy_key=new.policy_key;
 if not found or v_review.review_decision<>'approved' or v_review.disposition<>'archive'
   or v_review.policy_revision<>new.policy_revision
   or v_review.actor_user_id is distinct from new.reviewed_by_user_id
   or v_review.actor_role is distinct from new.reviewed_by_role
   or v_review.retention_trigger is distinct from new.retention_trigger
   or v_review.retention_period_days is distinct from new.retention_period_days
   or v_review.legal_basis_reference is distinct from new.legal_basis_reference
   or v_review.approval_reference is distinct from new.approval_reference
   or v_review.approval_document_sha256 is distinct from new.approval_document_sha256
   or v_review.reviewed_at is distinct from new.policy_reviewed_at
   or v_review.approved_at is distinct from new.policy_approved_at then
  raise exception using errcode='42501',message='latest approved archive policy snapshot is required';
 end if;
 new.archived_at:=pg_catalog.clock_timestamp();
 v_payload:=pg_catalog.to_jsonb(new)-'id'-'archived_at'-'archive_record_sha256';
 new.archive_record_sha256:=pg_catalog.encode(
  extensions.digest(pg_catalog.convert_to(v_payload::text,'UTF8'),'sha256'),'hex');
 return new;
end;
$function$;
revoke all on function public.validate_legal_acceptance_archive_insert() from public,anon,authenticated,service_role;
create trigger legal_acceptance_archive_validate_before_insert
 before insert on public.legal_acceptance_evidence_archive
 for each row execute function public.validate_legal_acceptance_archive_insert();

create or replace function public.prevent_legal_acceptance_archive_mutation()
returns trigger language plpgsql security invoker set search_path=''
as $function$
begin
 raise exception using errcode='42501',message='legal acceptance evidence archive is append-only';
end;
$function$;
revoke all on function public.prevent_legal_acceptance_archive_mutation() from public,anon,authenticated,service_role;
create trigger legal_acceptance_archive_append_only
 before update or delete on public.legal_acceptance_evidence_archive
 for each row execute function public.prevent_legal_acceptance_archive_mutation();
create trigger legal_acceptance_archive_no_truncate
 before truncate on public.legal_acceptance_evidence_archive
 for each statement execute function public.prevent_legal_acceptance_archive_mutation();

create or replace function public.archive_legal_acceptance_evidence(
 p_source_acceptance_id uuid,p_subject_fingerprint text,p_fingerprint_key_version text
)
returns jsonb language plpgsql security invoker set search_path=''
as $function$
declare
 v_source public.user_legal_acceptances%rowtype;
 v_document public.legal_document_versions%rowtype;
 v_review record;
 v_archive_id uuid; v_record_sha256 text; v_archived_at timestamptz;
begin
 if p_source_acceptance_id is null or p_subject_fingerprint !~ '^[0-9a-f]{64}$'
  or p_fingerprint_key_version !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$' then
  raise exception using errcode='22023',message='valid acceptance reference and HMAC fingerprint are required';
 end if;
 select id,archive_record_sha256,archived_at into v_archive_id,v_record_sha256,v_archived_at
 from public.legal_acceptance_evidence_archive where source_acceptance_id=p_source_acceptance_id;
 if found then
  return pg_catalog.jsonb_build_object('status','already_archived','archive_id',v_archive_id,
    'archive_record_sha256',v_record_sha256,'archived_at',v_archived_at);
 end if;
 select * into v_source from public.user_legal_acceptances where id=p_source_acceptance_id;
 if not found then raise exception using errcode='P0002',message='source legal acceptance not found'; end if;
 select * into v_document from public.legal_document_versions where id=v_source.document_version_id;
 if not found or v_document.status='draft' then
  raise exception using errcode='23514',message='published legal document version is required';
 end if;
 select * into v_review from public.data_retention_policy_latest_review
 where policy_key='legal_acceptance_evidence';
 if not found or v_review.review_decision<>'approved' or v_review.disposition<>'archive'
   or v_review.retention_period_days is null then
  raise exception using errcode='42501',message='latest approved legal acceptance archive policy is required';
 end if;
 begin
  insert into public.legal_acceptance_evidence_archive (
   source_acceptance_id,subject_fingerprint,fingerprint_algorithm,fingerprint_key_version,
   action_type,locale,accepted_at,document_version_id,document_type,document_version,
   document_content_snapshot,document_content_sha256,policy_key,policy_revision,
   reviewed_by_user_id,reviewed_by_role,retention_trigger,retention_period_days,
   disposition,legal_basis_reference,approval_reference,approval_document_sha256,
   policy_reviewed_at,policy_approved_at,archive_record_sha256
  ) values (
   v_source.id,p_subject_fingerprint,'HMAC-SHA-256',p_fingerprint_key_version,
   v_source.action_type,v_source.locale,v_source.occurred_at,v_document.id,v_document.document_type,
   v_document.version,v_document.content_text,v_document.content_sha256,v_review.policy_key,
   v_review.policy_revision,v_review.actor_user_id,v_review.actor_role,v_review.retention_trigger,
   v_review.retention_period_days,v_review.disposition,v_review.legal_basis_reference,
   v_review.approval_reference,v_review.approval_document_sha256,v_review.reviewed_at,
   v_review.approved_at,pg_catalog.repeat('0',64)
  ) returning id,archive_record_sha256,archived_at
  into v_archive_id,v_record_sha256,v_archived_at;
 exception when unique_violation then
  select id,archive_record_sha256,archived_at into v_archive_id,v_record_sha256,v_archived_at
  from public.legal_acceptance_evidence_archive where source_acceptance_id=p_source_acceptance_id;
  if not found then raise; end if;
  return pg_catalog.jsonb_build_object('status','already_archived','archive_id',v_archive_id,
    'archive_record_sha256',v_record_sha256,'archived_at',v_archived_at);
 end;
 return pg_catalog.jsonb_build_object('status','archived','archive_id',v_archive_id,
  'archive_record_sha256',v_record_sha256,'archived_at',v_archived_at);
end;
$function$;
revoke all on function public.archive_legal_acceptance_evidence(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.archive_legal_acceptance_evidence(uuid,text,text) to service_role;

create or replace function public.verify_legal_acceptance_evidence_archive(
  p_source_acceptance_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_archive public.legal_acceptance_evidence_archive%rowtype;
  v_review public.data_retention_policy_review_events%rowtype;
  v_payload jsonb;
  v_document_sha256 text;
  v_record_sha256 text;
begin
  select * into v_archive
  from public.legal_acceptance_evidence_archive
  where source_acceptance_id = p_source_acceptance_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'legal acceptance archive record not found';
  end if;

  select * into v_review
  from public.data_retention_policy_review_events
  where policy_key = v_archive.policy_key
    and policy_revision = v_archive.policy_revision;

  if not found
     or v_review.review_decision <> 'approved'
     or v_review.disposition <> 'archive'
     or v_review.actor_user_id is distinct from v_archive.reviewed_by_user_id
     or v_review.actor_role is distinct from v_archive.reviewed_by_role
     or v_review.retention_trigger is distinct from v_archive.retention_trigger
     or v_review.retention_period_days is distinct from v_archive.retention_period_days
     or v_review.legal_basis_reference is distinct from v_archive.legal_basis_reference
     or v_review.approval_reference is distinct from v_archive.approval_reference
     or v_review.approval_document_sha256 is distinct from v_archive.approval_document_sha256
     or v_review.reviewed_at is distinct from v_archive.policy_reviewed_at
     or v_review.approved_at is distinct from v_archive.policy_approved_at then
    raise exception using errcode = '23514', message = 'archived legal approval snapshot verification failed';
  end if;

  v_document_sha256 := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_archive.document_content_snapshot, 'UTF8'), 'sha256'),
    'hex'
  );

  v_payload := pg_catalog.to_jsonb(v_archive) - 'id' - 'archived_at' - 'archive_record_sha256';
  v_record_sha256 := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_payload::text, 'UTF8'), 'sha256'),
    'hex'
  );

  if v_document_sha256 is distinct from v_archive.document_content_sha256
     or v_record_sha256 is distinct from v_archive.archive_record_sha256 then
    raise exception using errcode = '23514', message = 'legal acceptance archive integrity verification failed';
  end if;

  return pg_catalog.jsonb_build_object(
    'verified', true,
    'archive_id', v_archive.id,
    'archive_record_sha256', v_archive.archive_record_sha256,
    'policy_revision', v_archive.policy_revision,
    'archived_at', v_archive.archived_at
  );
end;
$function$;

revoke all on function public.verify_legal_acceptance_evidence_archive(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.verify_legal_acceptance_evidence_archive(uuid)
  to service_role;

create or replace function public.prevent_legal_acceptance_source_deletion()
returns trigger language plpgsql security invoker set search_path=''
as $function$
begin
 raise exception using errcode='42501',
  message='Luminar: legal acceptance source records cannot be deleted while retention governance is incomplete';
end;
$function$;
revoke all on function public.prevent_legal_acceptance_source_deletion() from public,anon,authenticated,service_role;
create trigger legal_acceptance_source_deletion_guard
 before delete on public.user_legal_acceptances
 for each row execute function public.prevent_legal_acceptance_source_deletion();

create or replace function public.block_auth_user_deletion_until_governance_release()
returns trigger language plpgsql security invoker set search_path=''
as $function$
begin
 if tg_op='UPDATE' then
  if old.deleted_at is null and new.deleted_at is not null then
   raise exception using errcode='42501',
    message='Luminar: Auth soft deletion is blocked until all retention controls and evidence preservation are operationally verified';
  end if;
  return new;
 end if;
 raise exception using errcode='42501',
  message='Luminar: Auth user deletion is blocked until all retention controls and evidence preservation are operationally verified';
end;
$function$;
revoke all on function public.block_auth_user_deletion_until_governance_release()
 from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.block_auth_user_deletion_until_governance_release() to supabase_auth_admin;
create trigger luminar_block_auth_user_deletion
 before delete or update of deleted_at on auth.users
 for each row execute function public.block_auth_user_deletion_until_governance_release();

comment on table public.legal_acceptance_evidence_archive is
 'Server-only append-only evidence archive. Stores exact document snapshots, a pseudonymous HMAC subject fingerprint and approved retention decision snapshot; no raw Auth user UUID or email.';
comment on function public.archive_legal_acceptance_evidence(uuid,text,text) is
 'Service-role-only idempotent archive operation. Verifies current approved archive policy and document integrity. Does not delete source rows or authorize Auth account deletion.';
comment on function public.block_auth_user_deletion_until_governance_release() is
 'Blocks physical and soft Auth user deletion until a future release migration validates all retention categories and operational dispositions.';
