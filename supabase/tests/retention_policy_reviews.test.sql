begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(19);

select extensions.ok(
  to_regclass('public.data_retention_policy_review_events') is not null,
  'versioned retention review event table exists'
);
select extensions.ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.data_retention_policy_review_events'::regclass),
  'retention review events have RLS enabled'
);
select extensions.ok(
  not has_table_privilege('anon','public.data_retention_policy_review_events','SELECT')
  and not has_table_privilege('anon','public.data_retention_policy_review_events','INSERT')
  and not has_table_privilege('authenticated','public.data_retention_policy_review_events','SELECT')
  and not has_table_privilege('authenticated','public.data_retention_policy_review_events','INSERT')
  and has_table_privilege('service_role','public.data_retention_policy_review_events','SELECT')
  and has_table_privilege('service_role','public.data_retention_policy_review_events','INSERT')
  and not has_table_privilege('service_role','public.data_retention_policy_review_events','UPDATE')
  and not has_table_privilege('service_role','public.data_retention_policy_review_events','DELETE')
  and not has_table_privilege('service_role','public.data_retention_policy_review_events','TRUNCATE'),
  'only the trusted server can read or append retention review history'
);
select extensions.ok(
  exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.data_retention_policy_review_events'::regclass
      and tgname = 'data_retention_policy_review_append_only'
      and not tgisinternal
  ),
  'retention review history has an append-only guard'
);
select extensions.ok(
  exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.data_retention_policy_review_events'::regclass
      and tgname = 'data_retention_policy_review_revision_guard'
      and not tgisinternal
  ),
  'retention review history enforces sequential policy revisions'
);
select extensions.ok(
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = 'public.data_retention_policy_latest_review'::regclass
      and c.relkind = 'v'
      and c.reloptions @> array['security_invoker=true']
  )
  and has_table_privilege('service_role','public.data_retention_policy_latest_review','SELECT')
  and not has_table_privilege('authenticated','public.data_retention_policy_latest_review','SELECT'),
  'latest-review view is security-invoker and server-only'
);
select extensions.ok(
  not exists (
    select 1
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a
      on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.conrelid = 'public.data_retention_policy_review_events'::regclass
      and c.confrelid = 'auth.users'::regclass
      and c.contype = 'f'
      and a.attname = 'actor_user_id'
  ),
  'reviewer audit identity has no cascading Auth foreign key'
);

set local role service_role;
insert into public.data_retention_policy_review_events (
  policy_key, policy_revision, review_decision,
  actor_user_id, actor_role,
  data_category, system_area, processing_purpose,
  retention_trigger, retention_period_days, disposition,
  legal_basis_reference, approval_reference, approval_document_sha256
)
select
  policy_key, 1, 'approved',
  'b2000000-0000-4000-8000-000000000002', 'privacy_legal_reviewer',
  data_category, system_area, processing_purpose,
  'TEST: approved trigger begins after the documented account closure event',
  365, 'archive',
  'TEST-LAW-REF-001', 'TEST-COUNSEL-REF-001', pg_catalog.repeat('a', 64)
from public.data_retention_policy_registry
where policy_key = 'legal_acceptance_evidence';

reset role;

select extensions.ok(
  exists (
    select 1 from public.data_retention_policy_review_events
    where policy_key = 'legal_acceptance_evidence'
      and policy_revision = 1
      and review_decision = 'approved'
      and actor_role = 'privacy_legal_reviewer'
      and retention_period_days = 365
      and disposition = 'archive'
      and approval_document_sha256 = pg_catalog.repeat('a',64)
      and approved_at is not null
      and reviewed_at is not null
  ),
  'approved review stores immutable policy snapshot, legal references and server timestamps'
);
select extensions.is(
  (select approval_status from public.data_retention_policy_registry where policy_key = 'legal_acceptance_evidence'),
  'pending_legal_review',
  'append-only review history does not silently activate the legacy retention registry'
);
select extensions.is(
  (select review_decision from public.data_retention_policy_latest_review where policy_key = 'legal_acceptance_evidence'),
  'approved',
  'latest-review view resolves the current approved review'
);

set local role service_role;
select extensions.throws_ok($$insert into public.data_retention_policy_review_events (
      policy_key, policy_revision, review_decision, actor_user_id, actor_role,
      data_category, system_area, processing_purpose, retention_trigger,
      retention_period_days, disposition, legal_basis_reference, approval_reference
    )
    select
      policy_key, 3, 'changes_requested', 'b2000000-0000-4000-8000-000000000002',
      'privacy_legal_reviewer', data_category, system_area, processing_purpose,
      'TEST: invalid skipped revision trigger value', null, null,
      'TEST-LAW-REF-001', 'TEST-COUNSEL-REF-002'
    from public.data_retention_policy_registry
    where policy_key = 'legal_acceptance_evidence';$$, '22023', 'policy review revision must be the next sequential revision', 'policy revision cannot skip a revision number');

select extensions.throws_ok($$insert into public.data_retention_policy_review_events (
      policy_key, policy_revision, review_decision, actor_user_id, actor_role,
      data_category, system_area, processing_purpose, retention_trigger,
      legal_basis_reference, approval_reference
    )
    select
      policy_key, 2, 'changes_requested', 'b2000000-0000-4000-8000-000000000002',
      'privacy_operator', data_category, system_area, processing_purpose,
      'TEST: actor role must remain legal reviewer',
      'TEST-LAW-REF-001', 'TEST-COUNSEL-REF-003'
    from public.data_retention_policy_registry
    where policy_key = 'legal_acceptance_evidence';$$, '23514', 'new row for relation "data_retention_policy_review_events" violates check constraint "data_retention_policy_review_events_actor_role_check"', 'ordinary privacy operator cannot author a retention policy review');

select extensions.throws_ok($$insert into public.data_retention_policy_review_events (
      policy_key, policy_revision, review_decision, actor_user_id, actor_role,
      data_category, system_area, processing_purpose, retention_trigger,
      retention_period_days, disposition, legal_basis_reference,
      approval_reference, approval_document_sha256
    )
    select
      policy_key, 2, 'approved', 'b2000000-0000-4000-8000-000000000002',
      'privacy_legal_reviewer', data_category, system_area, processing_purpose,
      'TEST: digest format is checked before the event can be recorded',
      365, 'archive', 'TEST-LAW-REF-001',
      'TEST-COUNSEL-REF-004', 'not-a-sha256'
    from public.data_retention_policy_registry
    where policy_key = 'legal_acceptance_evidence';$$, '23514', 'new row for relation "data_retention_policy_review_events" violates check constraint "data_retention_policy_review_eve_approval_document_sha256_check"', 'approval document must include a SHA-256 digest');

insert into public.data_retention_policy_review_events (
  policy_key, policy_revision, review_decision,
  actor_user_id, actor_role,
  data_category, system_area, processing_purpose,
  retention_trigger, legal_basis_reference, approval_reference
)
select
  policy_key, 2, 'changes_requested',
  'b2000000-0000-4000-8000-000000000002', 'privacy_legal_reviewer',
  data_category, system_area, processing_purpose,
  'TEST: updated legal review requests a revised trigger definition',
  'TEST-LAW-REF-001', 'TEST-COUNSEL-REF-005'
from public.data_retention_policy_registry
where policy_key = 'legal_acceptance_evidence';

reset role;

select extensions.is(
  (select count(*)::integer from public.data_retention_policy_review_events where policy_key = 'legal_acceptance_evidence'),
  2,
  'earlier decisions remain in append-only history after a new revision'
);
select extensions.is(
  (select policy_revision from public.data_retention_policy_latest_review where policy_key = 'legal_acceptance_evidence'),
  2,
  'latest-review view selects the highest recorded revision'
);
select extensions.is(
  (select review_decision from public.data_retention_policy_latest_review where policy_key = 'legal_acceptance_evidence'),
  'changes_requested',
  'a newer review supersedes the earlier approval for current-policy purposes'
);
select extensions.ok(
  not has_table_privilege('service_role','public.data_retention_policy_review_events','UPDATE')
  and not has_table_privilege('service_role','public.data_retention_policy_review_events','DELETE')
  and not has_table_privilege('service_role','public.data_retention_policy_review_events','TRUNCATE'),
  'review history cannot be mutated or truncated by the service role'
);
select extensions.ok(
  not has_table_privilege('anon','public.data_retention_policy_latest_review','SELECT')
  and not has_table_privilege('authenticated','public.data_retention_policy_latest_review','SELECT'),
  'latest retention decisions are not exposed to client roles'
);
select extensions.ok(
  has_table_privilege('service_role','public.data_retention_policy_registry','SELECT')
  and not has_table_privilege('service_role','public.data_retention_policy_registry','INSERT')
  and not has_table_privilege('service_role','public.data_retention_policy_registry','UPDATE')
  and not has_table_privilege('service_role','public.data_retention_policy_registry','DELETE'),
  'service role receives read-only access to the legacy retention inventory'
);

select * from extensions.finish();
rollback;
