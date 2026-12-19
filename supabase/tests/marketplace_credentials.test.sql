begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(8);

select extensions.ok(to_regnamespace('private') is not null, 'private schema exists');
select extensions.ok(to_regclass('private.integration_credentials') is not null, 'private integration credential table exists');
select extensions.ok(
  (select relrowsecurity from pg_class where oid='private.integration_credentials'::regclass),
  'integration credential storage has RLS enabled');
select extensions.ok(
  not has_schema_privilege('authenticated', 'private', 'USAGE')
  and not has_schema_privilege('anon', 'private', 'USAGE'),
  'browser roles cannot access the private schema');
select extensions.ok(
  not has_table_privilege('authenticated', 'private.integration_credentials', 'SELECT')
  and not has_table_privilege('authenticated', 'private.integration_credentials', 'INSERT')
  and not has_table_privilege('anon', 'private.integration_credentials', 'SELECT')
  and has_table_privilege('service_role', 'private.integration_credentials', 'SELECT')
  and has_table_privilege('service_role', 'private.integration_credentials', 'INSERT')
  and has_table_privilege('service_role', 'private.integration_credentials', 'UPDATE')
  and has_table_privilege('service_role', 'private.integration_credentials', 'DELETE'),
  'only the trusted server role has direct credential table privileges');
select extensions.ok(
  has_function_privilege('service_role', 'public.store_marketplace_credential(uuid,uuid,text,smallint,text,text,text,text,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.store_marketplace_credential(uuid,uuid,text,smallint,text,text,text,text,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.store_marketplace_credential(uuid,uuid,text,smallint,text,text,text,text,text)', 'EXECUTE'),
  'credential storage RPC is service-role only');
select extensions.ok(
  has_function_privilege('service_role', 'public.get_marketplace_credential(uuid,uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.get_marketplace_credential(uuid,uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.get_marketplace_credential(uuid,uuid)', 'EXECUTE'),
  'credential retrieval RPC is service-role only');
select extensions.ok(
  has_function_privilege('service_role', 'public.delete_marketplace_credential(uuid,uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.delete_marketplace_credential(uuid,uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.delete_marketplace_credential(uuid,uuid)', 'EXECUTE'),
  'credential deletion RPC is service-role only');

select * from extensions.finish();
rollback;
