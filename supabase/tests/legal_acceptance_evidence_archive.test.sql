begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(26);

select extensions.ok(to_regclass('public.legal_acceptance_evidence_archive') is not null,'archive table exists');
select extensions.ok((select relrowsecurity from pg_catalog.pg_class where oid='public.legal_acceptance_evidence_archive'::regclass),'archive RLS enabled');
select extensions.ok(
 not has_table_privilege('anon','public.legal_acceptance_evidence_archive','SELECT')
 and not has_table_privilege('anon','public.legal_acceptance_evidence_archive','INSERT')
 and not has_table_privilege('authenticated','public.legal_acceptance_evidence_archive','SELECT')
 and not has_table_privilege('authenticated','public.legal_acceptance_evidence_archive','INSERT')
 and has_table_privilege('service_role','public.legal_acceptance_evidence_archive','SELECT')
 and has_table_privilege('service_role','public.legal_acceptance_evidence_archive','INSERT')
 and not has_table_privilege('service_role','public.legal_acceptance_evidence_archive','UPDATE')
 and not has_table_privilege('service_role','public.legal_acceptance_evidence_archive','DELETE')
 and not has_table_privilege('service_role','public.legal_acceptance_evidence_archive','TRUNCATE'),
 'only service_role can read or append archive rows');
select extensions.ok(
 exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.legal_acceptance_evidence_archive'::regclass and tgname='legal_acceptance_archive_append_only' and not tgisinternal)
 and exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.legal_acceptance_evidence_archive'::regclass and tgname='legal_acceptance_archive_no_truncate' and not tgisinternal),
 'archive cannot be updated, deleted or truncated');
select extensions.ok(
 exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.legal_acceptance_evidence_archive'::regclass and tgname='legal_acceptance_archive_validate_before_insert' and not tgisinternal),
 'archive insert validates source, policy and content digest');
select extensions.ok(
 exists(select 1 from pg_catalog.pg_constraint where conrelid='public.legal_acceptance_evidence_archive'::regclass and conname='legal_acceptance_archive_policy_revision_fk' and pg_catalog.pg_get_constraintdef(oid) ilike '%ON DELETE RESTRICT%'),
 'archive references a legal policy revision with RESTRICT');
select extensions.ok(
 not exists(select 1 from pg_catalog.pg_constraint where conrelid='public.legal_acceptance_evidence_archive'::regclass and contype='f' and confrelid='auth.users'::regclass)
 and not exists(select 1 from information_schema.columns where table_schema='public' and table_name='legal_acceptance_evidence_archive' and column_name in ('user_id','email')),
 'archive contains no raw Auth user identifier or email');
select extensions.ok(
 not has_function_privilege('anon','public.archive_legal_acceptance_evidence(uuid,text,text)','EXECUTE')
 and not has_function_privilege('authenticated','public.archive_legal_acceptance_evidence(uuid,text,text)','EXECUTE')
 and has_function_privilege('service_role','public.archive_legal_acceptance_evidence(uuid,text,text)','EXECUTE'),
 'archive RPC only executable by service_role');
select extensions.ok(
 exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.user_legal_acceptances'::regclass and tgname='legal_acceptance_source_deletion_guard' and not tgisinternal),
 'source acceptance ledger has a delete guard');
select extensions.ok(
 exists(select 1 from pg_catalog.pg_trigger where tgrelid='auth.users'::regclass and tgname='luminar_block_auth_user_deletion' and not tgisinternal)
 and has_function_privilege('supabase_auth_admin','public.block_auth_user_deletion_until_governance_release()','EXECUTE'),
 'Auth users has a physical and soft-delete guard executable by the Auth database role');

insert into auth.users(id,aud,role,email,encrypted_password,created_at,updated_at)
values('aa100000-0000-4000-8000-000000000001','authenticated','authenticated','archive-guard-test@luminar.invalid','',pg_catalog.now(),pg_catalog.now());

set local role service_role;
insert into public.legal_document_versions(id,document_type,version,content_sha256,document_path,status,is_current,published_at,content_text)
values
('aa200000-0000-4000-8000-000000000001','terms_of_use','test-archive-terms-1',
 pg_catalog.encode(extensions.digest(pg_catalog.convert_to('Luminar archive test terms','UTF8'),'sha256'),'hex'),
 '/legal/terms','published',false,pg_catalog.now(),'Luminar archive test terms'),
('aa200000-0000-4000-8000-000000000002','privacy_notice','test-archive-privacy-1',
 pg_catalog.encode(extensions.digest(pg_catalog.convert_to('Luminar archive test privacy','UTF8'),'sha256'),'hex'),
 '/legal/privacy','published',false,pg_catalog.now(),'Luminar archive test privacy');

insert into public.user_legal_acceptances(id,user_id,document_version_id,action_type,locale,occurred_at)
values
('aa300000-0000-4000-8000-000000000001','aa100000-0000-4000-8000-000000000001','aa200000-0000-4000-8000-000000000001','accepted_terms','pt-BR','2026-12-16T22:00:00Z'),
('aa300000-0000-4000-8000-000000000002','aa100000-0000-4000-8000-000000000001','aa200000-0000-4000-8000-000000000002','acknowledged_privacy','pt-BR','2026-12-16T22:00:01Z');

insert into public.data_retention_policy_review_events(
 policy_key,policy_revision,review_decision,actor_user_id,actor_role,data_category,system_area,processing_purpose,
 retention_trigger,retention_period_days,disposition,legal_basis_reference,approval_reference,approval_document_sha256)
select policy_key,1,'approved','bb100000-0000-4000-8000-000000000002','privacy_legal_reviewer',data_category,system_area,processing_purpose,
 'TEST: after the source acceptance archive is verified',365,'archive','TEST-LAW-REF-001','TEST-APPROVAL-REF-001',pg_catalog.repeat('b',64)
from public.data_retention_policy_registry where policy_key='legal_acceptance_evidence';

select public.archive_legal_acceptance_evidence('aa300000-0000-4000-8000-000000000001',pg_catalog.repeat('a',64),'test-v1');
reset role;

select extensions.ok(
 exists(select 1 from public.legal_acceptance_evidence_archive where source_acceptance_id='aa300000-0000-4000-8000-000000000001'
 and subject_fingerprint=pg_catalog.repeat('a',64) and fingerprint_algorithm='HMAC-SHA-256' and fingerprint_key_version='test-v1'
 and action_type='accepted_terms' and document_content_snapshot='Luminar archive test terms'
 and document_content_sha256=pg_catalog.encode(extensions.digest(pg_catalog.convert_to('Luminar archive test terms','UTF8'),'sha256'),'hex')
 and policy_revision=1 and reviewed_by_role='privacy_legal_reviewer' and disposition='archive'),
 'archive stores exact acceptance, document, pseudonymous subject and approved policy snapshot');
select extensions.ok(
 exists(select 1 from public.legal_acceptance_evidence_archive a where a.source_acceptance_id='aa300000-0000-4000-8000-000000000001'
 and a.archive_record_sha256=pg_catalog.encode(extensions.digest(pg_catalog.convert_to((pg_catalog.to_jsonb(a)-'id'-'archived_at'-'archive_record_sha256')::text,'UTF8'),'sha256'),'hex')),
 'archive record SHA-256 is recomputable');
select extensions.is((select count(*)::integer from public.legal_acceptance_evidence_archive),1,'first archive request creates one row');
set local role service_role;
select extensions.is(
  public.verify_legal_acceptance_evidence_archive('aa300000-0000-4000-8000-000000000001')->>'verified',
  'true',
  'newly archived evidence passes an independent database integrity verification'
);
reset role;


set local role service_role;
select extensions.is(
 public.archive_legal_acceptance_evidence('aa300000-0000-4000-8000-000000000001',pg_catalog.repeat('c',64),'test-v2')->>'status',
 'already_archived','archive retries are idempotent');
reset role;

select extensions.is((select count(*)::integer from public.legal_acceptance_evidence_archive where source_acceptance_id='aa300000-0000-4000-8000-000000000001'),1,'retries do not duplicate evidence');
select extensions.is((select subject_fingerprint from public.legal_acceptance_evidence_archive where source_acceptance_id='aa300000-0000-4000-8000-000000000001'),
 pg_catalog.repeat('a',64),'retry preserves the original fingerprint');

select extensions.throws_ok(
 $$delete from public.user_legal_acceptances where id='aa300000-0000-4000-8000-000000000001'$$,'42501',
 'Luminar: legal acceptance source records cannot be deleted while retention governance is incomplete',
 'direct source-ledger deletion is blocked');

set local role service_role;
insert into public.data_retention_policy_review_events(
 policy_key,policy_revision,review_decision,actor_user_id,actor_role,data_category,system_area,processing_purpose,
 retention_trigger,legal_basis_reference,approval_reference)
select policy_key,2,'changes_requested','bb100000-0000-4000-8000-000000000002','privacy_legal_reviewer',data_category,system_area,processing_purpose,
 'TEST: newer legal review requests revised trigger','TEST-LAW-REF-002','TEST-APPROVAL-REF-002'
from public.data_retention_policy_registry where policy_key='legal_acceptance_evidence';

select extensions.throws_ok(
 $$select public.archive_legal_acceptance_evidence('aa300000-0000-4000-8000-000000000002',
 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd','test-v1')$$,
 '42501','latest approved legal acceptance archive policy is required',
 'new archive rows require the latest approved policy');
select public.archive_legal_acceptance_evidence('aa300000-0000-4000-8000-000000000001',pg_catalog.repeat('c',64),'test-v2');
reset role;

select extensions.is((select count(*)::integer from public.legal_acceptance_evidence_archive),1,
 'existing archive evidence remains after a newer review requests changes');
select extensions.is((select policy_revision from public.data_retention_policy_latest_review where policy_key='legal_acceptance_evidence'),2,
 'newer review becomes the current policy decision');
set local role service_role;
select extensions.is(
  public.verify_legal_acceptance_evidence_archive('aa300000-0000-4000-8000-000000000001')->>'verified',
  'true',
  'historical archive remains verifiable after a newer review supersedes the old approval'
);
reset role;


select extensions.throws_ok(
 $$delete from auth.users where id='aa100000-0000-4000-8000-000000000001'$$,'42501',
 'Luminar: Auth user deletion is blocked until all retention controls and evidence preservation are operationally verified',
 'physical Auth user deletion is blocked');
select extensions.throws_ok(
 $$update auth.users set deleted_at=pg_catalog.clock_timestamp() where id='aa100000-0000-4000-8000-000000000001'$$,'42501',
 'Luminar: Auth soft deletion is blocked until all retention controls and evidence preservation are operationally verified',
 'Auth soft deletion is blocked');
select extensions.is((select count(*)::integer from auth.users where id='aa100000-0000-4000-8000-000000000001'),1,
 'blocked Auth deletion leaves the user row intact');
select extensions.ok(
 not has_table_privilege('service_role','public.legal_acceptance_evidence_archive','UPDATE')
 and not has_table_privilege('service_role','public.legal_acceptance_evidence_archive','DELETE')
 and not has_table_privilege('service_role','public.legal_acceptance_evidence_archive','TRUNCATE'),
 'service_role cannot mutate or truncate archive evidence');

select * from extensions.finish();
rollback;
