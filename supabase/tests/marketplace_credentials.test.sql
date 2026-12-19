begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(12);

select extensions.ok(to_regnamespace('private') is not null, 'private schema exists');
select extensions.ok(to_regclass('vault.secrets') is not null, 'Supabase Vault secrets table exists');
select extensions.ok(to_regclass('vault.decrypted_secrets') is not null, 'Supabase Vault decrypted view exists');
select extensions.ok(to_regclass('private.integration_credentials') is not null, 'private integration credential metadata table exists');
select extensions.ok(
  (select relrowsecurity from pg_class where oid='private.integration_credentials'::regclass),
  'credential metadata table has RLS enabled');
select extensions.ok(
  not has_schema_privilege('authenticated', 'private', 'USAGE')
  and not has_schema_privilege('anon', 'private', 'USAGE')
  and not has_schema_privilege('service_role', 'private', 'USAGE'),
  'private credential schema is inaccessible to API roles');
select extensions.ok(
  not has_table_privilege('authenticated', 'private.integration_credentials', 'SELECT')
  and not has_table_privilege('authenticated', 'private.integration_credentials', 'INSERT')
  and not has_table_privilege('anon', 'private.integration_credentials', 'SELECT')
  and not has_table_privilege('service_role', 'private.integration_credentials', 'SELECT'),
  'credential metadata has no direct API-role grants');
select extensions.ok(
  not has_schema_privilege('authenticated', 'vault', 'USAGE')
  and not has_schema_privilege('anon', 'vault', 'USAGE')
  and not has_schema_privilege('service_role', 'vault', 'USAGE'),
  'Vault schema is inaccessible to API roles');
select extensions.ok(
  not has_table_privilege('authenticated', 'vault.decrypted_secrets', 'SELECT')
  and not has_table_privilege('anon', 'vault.decrypted_secrets', 'SELECT')
  and not has_table_privilege('service_role', 'vault.decrypted_secrets', 'SELECT'),
  'decrypted Vault view is not directly readable by API roles');
select extensions.ok(
  has_function_privilege('service_role', 'public.store_marketplace_credential(uuid,uuid,text,jsonb)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.store_marketplace_credential(uuid,uuid,text,jsonb)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.store_marketplace_credential(uuid,uuid,text,jsonb)', 'EXECUTE'),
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
