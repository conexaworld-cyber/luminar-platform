begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(17);

select extensions.ok(to_regclass('public.privacy_requests') is not null, 'privacy request workflow table exists');
select extensions.ok(to_regclass('public.data_retention_policy_registry') is not null, 'retention policy registry exists');

select extensions.ok(
  to_regclass('public.privacy_requests_one_active_per_type_idx') is not null,
  'only one active request of each type can exist per account'
);

select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'public.privacy_requests'::regclass),
  'privacy requests have RLS enabled'
);
select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'public.data_retention_policy_registry'::regclass),
  'retention registry has RLS enabled'
);

select extensions.ok(
  has_table_privilege('authenticated', 'public.privacy_requests', 'SELECT')
  and not has_table_privilege('authenticated', 'public.privacy_requests', 'INSERT')
  and not has_table_privilege('authenticated', 'public.privacy_requests', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.privacy_requests', 'DELETE'),
  'authenticated users can only select their own privacy requests'
);
select extensions.ok(
  has_table_privilege('service_role', 'public.privacy_requests', 'SELECT')
  and has_table_privilege('service_role', 'public.privacy_requests', 'INSERT')
  and has_table_privilege('service_role', 'public.privacy_requests', 'UPDATE')
  and not has_table_privilege('service_role', 'public.privacy_requests', 'DELETE'),
  'server can manage workflow but cannot delete request evidence'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.privacy_requests', 'SELECT')
  and not has_table_privilege('anon', 'public.privacy_requests', 'INSERT'),
  'anonymous users have no access to privacy requests'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.data_retention_policy_registry', 'SELECT')
  and not has_table_privilege('authenticated', 'public.data_retention_policy_registry', 'SELECT')
  and not has_table_privilege('service_role', 'public.data_retention_policy_registry', 'SELECT'),
  'retention registry is not exposed to client or application roles'
);

select extensions.is(
  (select count(*)::integer from public.data_retention_policy_registry),
  10,
  'ten initial data categories are registered'
);
select extensions.is(
  (select count(*)::integer from public.data_retention_policy_registry where approval_status = 'pending_legal_review'),
  10,
  'all initial retention policies await legal review'
);
select extensions.is(
  (select count(*)::integer from public.data_retention_policy_registry where retention_period_days is not null),
  0,
  'no unapproved retention periods are invented'
);
select extensions.is(
  (select count(*)::integer from public.data_retention_policy_registry where disposition <> 'manual_review'),
  0,
  'no automated deletion or anonymization is configured'
);
select extensions.ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.privacy_requests'::regclass
      and conname = 'privacy_requests_subject_user_id_fkey'
      and pg_get_constraintdef(oid) ilike '%ON DELETE SET NULL%'
  ),
  'privacy request evidence survives account deletion without a direct user reference'
);
select extensions.ok(
  exists (
    select 1 from pg_policy
    where polrelid = 'public.privacy_requests'::regclass
      and polname = 'privacy_requests_select_own'
      and pg_get_expr(polqual, polrelid) ilike '%auth.uid%'
  ),
  'privacy request read policy is scoped to the current user'
);
select extensions.ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.privacy_requests'::regclass
      and conname = 'privacy_requests_completion_consistency'
  ),
  'request completion state is constrained'
);
select extensions.ok(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'privacy_requests'
      and column_name in ('email','phone','free_text','attachment_url','document_payload')
  ),
  'request workflow avoids free-form personal data fields'
);

select * from extensions.finish();
rollback;
