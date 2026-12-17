begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(20);

select extensions.ok(
  to_regclass('public.data_retention_operational_evidence_events') is not null,
  'versioned operational evidence event table exists'
);

select extensions.ok(
  (select relrowsecurity from pg_catalog.pg_class
   where oid = 'public.data_retention_operational_evidence_events'::regclass),
  'operational evidence event table has RLS enabled'
);

select extensions.ok(
  has_table_privilege('service_role','public.data_retention_operational_evidence_events','SELECT')
  and has_table_privilege('service_role','public.data_retention_operational_evidence_events','INSERT')
  and not has_table_privilege('service_role','public.data_retention_operational_evidence_events','UPDATE')
  and not has_table_privilege('service_role','public.data_retention_operational_evidence_events','DELETE')
  and not has_table_privilege('service_role','public.data_retention_operational_evidence_events','TRUNCATE')
  and not has_table_privilege('anon','public.data_retention_operational_evidence_events','SELECT')
  and not has_table_privilege('anon','public.data_retention_operational_evidence_events','INSERT')
  and not has_table_privilege('authenticated','public.data_retention_operational_evidence_events','SELECT')
  and not has_table_privilege('authenticated','public.data_retention_operational_evidence_events','INSERT'),
  'only trusted server role can read and append operational evidence'
);

select extensions.ok(
  exists (select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.data_retention_operational_evidence_events'::regclass
      and tgname = 'data_retention_operational_evidence_append_only' and not tgisinternal),
  'operational evidence update and delete guard exists'
);

select extensions.ok(
  exists (select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.data_retention_operational_evidence_events'::regclass
      and tgname = 'data_retention_operational_evidence_no_truncate' and not tgisinternal),
  'operational evidence truncate guard exists'
);

select extensions.ok(
  exists (select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.data_retention_operational_evidence_events'::regclass
      and tgname = 'data_retention_operational_evidence_event_guard' and not tgisinternal),
  'operational evidence event validation trigger exists'
);

select extensions.ok(
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = 'public.data_retention_operational_evidence_current'::regclass
      and c.relkind = 'v'
      and c.reloptions @> array['security_invoker=true']
  )
  and has_table_privilege('service_role','public.data_retention_operational_evidence_current','SELECT')
  and not has_table_privilege('anon','public.data_retention_operational_evidence_current','SELECT')
  and not has_table_privilege('authenticated','public.data_retention_operational_evidence_current','SELECT'),
  'current evidence view is security-invoker and server-only'
);

select extensions.ok(
  not exists (
    select 1 from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid='public.data_retention_operational_evidence_events'::regclass
      and c.confrelid='auth.users'::regclass
      and a.attname in ('actor_user_id','accountable_owner_user_id')
  ),
  'audit actors and accountable owners do not create cascading Auth foreign keys'
);

set local role service_role;

insert into public.data_retention_operational_evidence_events (
  id, policy_key, evidence_key, attestation_revision, event_type,
  actor_user_id, actor_role, accountable_owner_user_id,
  evidence_reference, evidence_sha256, valid_until
)
values (
  'c1000000-0000-4000-8000-000000000001',
  'auth_identity', 'implementation_verified', 1, 'submitted',
  'b1000000-0000-4000-8000-000000000001', 'privacy_operator',
  'b1000000-0000-4000-8000-000000000001',
  'TEST-EVID-001', pg_catalog.repeat('a',64),
  pg_catalog.clock_timestamp() + interval '30 days'
);

reset role;

select extensions.is(
  (select current_status from public.data_retention_operational_evidence_current
   where policy_key='auth_identity' and evidence_key='implementation_verified'),
  'pending_review',
  'new operational evidence starts pending independent validation'
);

set local role service_role;

select extensions.throws_ok($$insert into public.data_retention_operational_evidence_events (
      id, policy_key, evidence_key, attestation_revision, event_type,
      actor_user_id, actor_role, review_of_event_id, decision_reference
    ) values (
      'c1000000-0000-4000-8000-000000000002',
      'auth_identity','implementation_verified',1,'validated',
      'b1000000-0000-4000-8000-000000000001','privacy_evidence_reviewer',
      'c1000000-0000-4000-8000-000000000001','TEST-REVIEW-SELF'
    );$$, '42501', 'the operational evidence owner cannot validate their own submission', 'evidence owner cannot validate their own submission');

insert into public.data_retention_operational_evidence_events (
  id, policy_key, evidence_key, attestation_revision, event_type,
  actor_user_id, actor_role, review_of_event_id, decision_reference
)
values (
  'c1000000-0000-4000-8000-000000000003',
  'auth_identity','implementation_verified',1,'validated',
  'b1000000-0000-4000-8000-000000000002','privacy_evidence_reviewer',
  'c1000000-0000-4000-8000-000000000001','TEST-REVIEW-001'
);

reset role;

select extensions.is(
  (select current_status from public.data_retention_operational_evidence_current
   where policy_key='auth_identity' and evidence_key='implementation_verified'),
  'validated',
  'a different operational reviewer can validate the exact submitted revision'
);

set local role service_role;

select extensions.throws_ok($$insert into public.data_retention_operational_evidence_events (
      id, policy_key, evidence_key, attestation_revision, event_type,
      actor_user_id, actor_role, review_of_event_id, decision_reference
    ) values (
      'c1000000-0000-4000-8000-000000000007',
      'auth_identity','implementation_verified',1,'validated',
      'b1000000-0000-4000-8000-000000000005','privacy_evidence_reviewer',
      'c1000000-0000-4000-8000-000000000001','TEST-REVIEW-DUP'
    );$$, '23505', 'this operational evidence submission already has an administrative decision', 'a submission can receive only one administrative decision');

insert into public.data_retention_operational_evidence_events (
  id, policy_key, evidence_key, attestation_revision, event_type,
  actor_user_id, actor_role, accountable_owner_user_id,
  evidence_reference, evidence_sha256, valid_until
)
values (
  'c1000000-0000-4000-8000-000000000004',
  'auth_identity', 'implementation_verified', 2, 'submitted',
  'b1000000-0000-4000-8000-000000000003', 'privacy_operator',
  'b1000000-0000-4000-8000-000000000003',
  'TEST-EVID-002', pg_catalog.repeat('b',64),
  pg_catalog.clock_timestamp() + interval '30 days'
);

select extensions.is(
  (select current_status from public.data_retention_operational_evidence_current
   where policy_key='auth_identity' and evidence_key='implementation_verified'),
  'pending_review',
  'a newer submission supersedes the prior validated revision until separately reviewed'
);

select extensions.throws_ok($$insert into public.data_retention_operational_evidence_events (
      id, policy_key, evidence_key, attestation_revision, event_type,
      actor_user_id, actor_role, accountable_owner_user_id,
      evidence_reference, evidence_sha256, valid_until
    ) values (
      'c1000000-0000-4000-8000-000000000005',
      'auth_identity','implementation_verified',3,'submitted',
      'b1000000-0000-4000-8000-000000000004','privacy_operator',
      'b1000000-0000-4000-8000-000000000004',
      'TEST-EVID-003',pg_catalog.repeat('c',64),
      pg_catalog.clock_timestamp() + interval '30 days'
    );$$, '55000', 'the previous operational evidence submission must be reviewed before a new revision', 'a pending prior revision blocks another submission');

select extensions.throws_ok($$insert into public.data_retention_operational_evidence_events (
      id, policy_key, evidence_key, attestation_revision, event_type,
      actor_user_id, actor_role, review_of_event_id, decision_reference
    ) values (
      'c1000000-0000-4000-8000-000000000006',
      'auth_identity','implementation_verified',1,'rejected',
      'b1000000-0000-4000-8000-000000000005','privacy_evidence_reviewer',
      'c1000000-0000-4000-8000-000000000001','TEST-REVIEW-OLD'
    );$$, '22023', 'only the latest operational evidence revision can be reviewed', 'a superseded revision cannot receive a late decision');

select extensions.throws_ok($$insert into public.data_retention_operational_evidence_events (
      id, policy_key, evidence_key, attestation_revision, event_type,
      actor_user_id, actor_role, accountable_owner_user_id,
      evidence_reference, evidence_sha256, valid_until
    ) values (
      'c1000000-0000-4000-8000-000000000008',
      'auth_identity','data_inventory_reconciled',1,'submitted',
      'b1000000-0000-4000-8000-000000000009','privacy_evidence_reviewer',
      'b1000000-0000-4000-8000-000000000009',
      'TEST-EVID-WRONG-ROLE',pg_catalog.repeat('d',64),
      pg_catalog.clock_timestamp() + interval '30 days'
    );$$, '42501', 'an authorized privacy operator must own and submit operational evidence', 'only privacy operators can submit evidence');

select extensions.throws_ok($$insert into public.data_retention_operational_evidence_events (
      id, policy_key, evidence_key, attestation_revision, event_type,
      actor_user_id, actor_role, accountable_owner_user_id,
      evidence_reference, evidence_sha256, valid_until
    ) values (
      'c1000000-0000-4000-8000-000000000009',
      'auth_identity','data_inventory_reconciled',1,'submitted',
      'b1000000-0000-4000-8000-000000000010','privacy_operator',
      'b1000000-0000-4000-8000-000000000010',
      'https://example.invalid/evidence',pg_catalog.repeat('e',64),
      pg_catalog.clock_timestamp() + interval '30 days'
    );$$, '23514', 'new row for relation "data_retention_operational_evidence_events" violates check constraint "retention_operational_submission_fields"', 'evidence references must use controlled identifiers rather than URLs');

select extensions.throws_ok($$update public.data_retention_operational_evidence_events
    set evidence_reference='TEST-MUTATED'
    where id='c1000000-0000-4000-8000-000000000001';$$, '42501', 'permission denied for table data_retention_operational_evidence_events', 'service role cannot update append-only operational evidence');

select extensions.throws_ok($$delete from public.data_retention_operational_evidence_events
    where id='c1000000-0000-4000-8000-000000000001';$$, '42501', 'permission denied for table data_retention_operational_evidence_events', 'service role cannot delete append-only operational evidence');

select extensions.is(
  (select count(*)::integer from public.data_retention_operational_evidence_events),
  3,
  'submission and decision versions remain in the event ledger without mutation'
);

reset role;

select * from extensions.finish();
rollback;
