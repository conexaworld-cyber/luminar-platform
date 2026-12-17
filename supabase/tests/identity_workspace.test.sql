begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(23);

select extensions.ok(to_regclass('public.profiles') is not null, 'profiles table exists');
select extensions.ok(to_regclass('public.workspaces') is not null, 'workspaces table exists');
select extensions.ok(to_regclass('public.workspace_members') is not null, 'workspace_members table exists');

select extensions.ok((select c.relrowsecurity from pg_class c where c.oid = 'public.profiles'::regclass), 'profiles has RLS enabled');
select extensions.ok((select c.relrowsecurity from pg_class c where c.oid = 'public.workspaces'::regclass), 'workspaces has RLS enabled');
select extensions.ok((select c.relrowsecurity from pg_class c where c.oid = 'public.workspace_members'::regclass), 'workspace_members has RLS enabled');

select extensions.ok(
  has_table_privilege('authenticated', 'public.profiles', 'SELECT')
  and has_table_privilege('authenticated', 'public.profiles', 'INSERT')
  and has_table_privilege('authenticated', 'public.profiles', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.profiles', 'DELETE')
  and not has_table_privilege('authenticated', 'public.profiles', 'TRUNCATE'),
  'authenticated has only profile SELECT/INSERT/UPDATE'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.profiles', 'SELECT')
  and not has_table_privilege('anon', 'public.profiles', 'INSERT'),
  'anon cannot access profiles'
);
select extensions.ok(
  has_table_privilege('authenticated', 'public.workspaces', 'SELECT')
  and has_table_privilege('authenticated', 'public.workspaces', 'INSERT')
  and not has_table_privilege('authenticated', 'public.workspaces', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.workspaces', 'DELETE')
  and not has_table_privilege('authenticated', 'public.workspaces', 'TRUNCATE'),
  'authenticated has only workspace SELECT/INSERT'
);
select extensions.ok(
  has_function_privilege('authenticated', 'public.provision_personal_workspace(text,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.provision_personal_workspace(text,text)', 'EXECUTE'),
  'only authenticated and not anon can execute provisioning'
);
select extensions.ok(
  has_function_privilege('authenticated', 'public.is_current_user_active_workspace_member(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.is_current_user_active_workspace_member(uuid)', 'EXECUTE')
  and not has_function_privilege('public', 'public.is_current_user_active_workspace_member(uuid)', 'EXECUTE'),
  'workspace membership predicate is callable only by authenticated sessions'
);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
) values
(
  'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'luminar-test-a@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb,
  pg_catalog.now(), pg_catalog.now(), false, false
),
(
  'b2000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
  'luminar-test-b@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb,
  pg_catalog.now(), pg_catalog.now(), false, false
);

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select extensions.ok(public.provision_personal_workspace('affiliate', 'Teste A') is not null, 'first onboarding provisions a personal workspace');
select pg_catalog.set_config('luminar.test.workspace_a', public.provision_personal_workspace('affiliate', 'Teste A')::text, true);
select extensions.is(
  public.provision_personal_workspace('affiliate', 'Teste A')::text,
  current_setting('luminar.test.workspace_a'),
  'repeated onboarding returns the same workspace'
);
select extensions.is(
  (select count(*)::integer from public.profiles where id = 'a1000000-0000-4000-8000-000000000001'),
  1,
  'onboarding creates exactly one own profile'
);
select extensions.is(
  (select count(*)::integer from public.workspace_members
   where workspace_id = current_setting('luminar.test.workspace_a')::uuid
     and user_id = 'a1000000-0000-4000-8000-000000000001'
     and role = 'owner' and status = 'active'),
  1,
  'onboarding creates exactly one active owner membership'
);
select extensions.is(
  (select count(*)::integer from public.workspaces where id = current_setting('luminar.test.workspace_a')::uuid),
  1,
  'owner can read their personal workspace'
);

select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000002', true);
select extensions.is(
  (select count(*)::integer from public.workspaces where id = current_setting('luminar.test.workspace_a')::uuid),
  0,
  'user B cannot read user A workspace'
);
select extensions.is(
  (select count(*)::integer from public.profiles where id = 'a1000000-0000-4000-8000-000000000001'),
  0,
  'user B cannot read user A profile'
);
select extensions.ok(public.provision_personal_workspace('seller', 'Teste B') is not null, 'user B can provision their own personal workspace');
select extensions.is((select count(*)::integer from public.workspaces), 1, 'user B sees only one personal workspace');

select extensions.throws_ok($insert$insert into public.workspace_members (workspace_id, user_id, role, status)
    values (
      current_setting('luminar.test.workspace_a')::uuid,
      'b2000000-0000-4000-8000-000000000002',
      'admin',
      'active'
    );
$insert$, '42501', 'new row violates row-level security policy for table "workspace_members"', 'cross-workspace membership insert is rejected');
reset role;
insert into public.workspace_members (workspace_id, user_id, role, status)
values (current_setting('luminar.test.workspace_a')::uuid, 'b2000000-0000-4000-8000-000000000002', 'member', 'active');
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000002', true);
select extensions.is((select count(*)::integer from public.workspaces where id = current_setting('luminar.test.workspace_a')::uuid), 1, 'active member can read the selected workspace metadata');
select extensions.is((select count(*)::integer from public.workspaces), 2, 'member can list only workspaces where they have active membership');

select * from extensions.finish();
rollback;
