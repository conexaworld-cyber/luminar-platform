begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(32);

select extensions.ok(to_regclass('private.hub_subscriptions') is not null, 'private hub_subscriptions table exists');
select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class as c where c.oid = 'private.hub_subscriptions'::regclass), 'private hub_subscriptions has RLS enabled');
select extensions.ok(
  not has_schema_privilege('anon', 'private', 'USAGE')
  and not has_schema_privilege('authenticated', 'private', 'USAGE')
  and not has_table_privilege('anon', 'private.hub_subscriptions', 'SELECT')
  and not has_table_privilege('authenticated', 'private.hub_subscriptions', 'SELECT'),
  'private subscription schema is unavailable to browser roles'
);
select extensions.ok(
  not has_schema_privilege('service_role', 'private', 'USAGE')
  and not has_table_privilege('service_role', 'private.hub_subscriptions', 'SELECT')
  and not has_table_privilege('service_role', 'private.hub_subscriptions', 'INSERT')
  and not has_table_privilege('service_role', 'private.hub_subscriptions', 'UPDATE')
  and not has_table_privilege('service_role', 'private.hub_subscriptions', 'DELETE')
  and not has_table_privilege('service_role', 'private.hub_subscriptions', 'TRUNCATE'),
  'private subscription references are inaccessible through direct API-role grants'
);

select extensions.ok(to_regclass('public.workspace_hub_entitlements') is not null, 'hub_entitlements table exists');
select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class as c where c.oid = 'public.workspace_hub_entitlements'::regclass), 'workspace_hub_entitlements has RLS enabled');
select extensions.ok(
  not has_table_privilege('anon', 'public.workspace_hub_entitlements', 'SELECT')
  and has_table_privilege('authenticated', 'public.workspace_hub_entitlements', 'SELECT')
  and not has_table_privilege('authenticated', 'public.workspace_hub_entitlements', 'INSERT')
  and not has_table_privilege('authenticated', 'public.workspace_hub_entitlements', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.workspace_hub_entitlements', 'DELETE')
  and not has_table_privilege('authenticated', 'public.workspace_hub_entitlements', 'TRUNCATE'),
  'members can read safe entitlement metadata but cannot mutate it; provider references remain private'
);
select extensions.ok(
  has_table_privilege('service_role', 'public.workspace_hub_entitlements', 'SELECT')
  and has_table_privilege('service_role', 'public.workspace_hub_entitlements', 'INSERT')
  and has_table_privilege('service_role', 'public.workspace_hub_entitlements', 'UPDATE')
  and not has_table_privilege('service_role', 'public.workspace_hub_entitlements', 'DELETE')
  and not has_table_privilege('service_role', 'public.workspace_hub_entitlements', 'TRUNCATE'),
  'service_role can maintain effective entitlements without destructive privileges'
);

select extensions.ok(to_regclass('public.marketplace_connection_grants') is not null, 'marketplace_connection_grants table exists');
select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class as c where c.oid = 'public.marketplace_connection_grants'::regclass), 'marketplace_connection_grants has RLS enabled');
select extensions.ok(
  not has_table_privilege('anon', 'public.marketplace_connection_grants', 'SELECT')
  and not has_table_privilege('authenticated', 'public.marketplace_connection_grants', 'SELECT')
  and not has_table_privilege('authenticated', 'public.marketplace_connection_grants', 'INSERT')
  and not has_table_privilege('authenticated', 'public.marketplace_connection_grants', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.marketplace_connection_grants', 'DELETE')
  and not has_table_privilege('authenticated', 'public.marketplace_connection_grants', 'TRUNCATE'),
  'connection grants are not directly exposed to browser roles'
);
select extensions.ok(
  has_table_privilege('service_role', 'public.marketplace_connection_grants', 'SELECT')
  and has_table_privilege('service_role', 'public.marketplace_connection_grants', 'INSERT')
  and has_table_privilege('service_role', 'public.marketplace_connection_grants', 'UPDATE')
  and not has_table_privilege('service_role', 'public.marketplace_connection_grants', 'DELETE')
  and not has_table_privilege('service_role', 'public.marketplace_connection_grants', 'TRUNCATE'),
  'service_role can maintain exact capability grants without destructive privileges'
);

select extensions.ok(
  has_function_privilege('authenticated', 'public.has_active_hub_entitlement(uuid,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.has_active_hub_entitlement(uuid,text)', 'EXECUTE')
  and not has_function_privilege('public', 'public.has_active_hub_entitlement(uuid,text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.has_active_hub_entitlement(uuid,text)', 'EXECUTE'),
  'hub entitlement boolean check is callable only by authenticated'
);
select extensions.ok(
  has_function_privilege('authenticated', 'public.has_marketplace_connection_capability(uuid,uuid,text,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.has_marketplace_connection_capability(uuid,uuid,text,text)', 'EXECUTE')
  and not has_function_privilege('public', 'public.has_marketplace_connection_capability(uuid,uuid,text,text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.has_marketplace_connection_capability(uuid,uuid,text,text)', 'EXECUTE'),
  'marketplace capability boolean check is callable only by authenticated'
);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
) values
('a1000000-0000-4000-8000-000000000051', 'authenticated', 'authenticated', 'entitlement-a@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false),
('b2000000-0000-4000-8000-000000000052', 'authenticated', 'authenticated', 'entitlement-b@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false);

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000051', true);
select pg_catalog.set_config('luminar.test.hub_workspace_a', public.provision_personal_workspace('seller', 'Entitlement A')::text, true);
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000052', true);
select pg_catalog.set_config('luminar.test.hub_workspace_b', public.provision_personal_workspace('affiliate', 'Entitlement B')::text, true);
reset role;

insert into public.workspace_hub_entitlements (
  workspace_id, hub_key, plan_code, status, starts_at
) values
(
  current_setting('luminar.test.hub_workspace_a')::uuid,
  'seller', 'seller_test', 'active', pg_catalog.now() - interval '1 minute'
),
(
  current_setting('luminar.test.hub_workspace_b')::uuid,
  'affiliate', 'affiliate_test', 'active', pg_catalog.now() - interval '1 minute'
);

insert into private.hub_subscriptions (
  id, workspace_id, hub_id, provider, provider_customer_ref, provider_subscription_ref, status
) values
(
  '51000000-0000-4000-8000-000000000051',
  current_setting('luminar.test.hub_workspace_a')::uuid,
  'seller', 'test-billing', 'customer-a', 'subscription-a-seller', 'active'
),
(
  '51000000-0000-4000-8000-000000000052',
  current_setting('luminar.test.hub_workspace_b')::uuid,
  'affiliate', 'test-billing', 'customer-b', 'subscription-b-affiliate', 'trialing'
);

insert into public.marketplace_connections (
  id, workspace_id, marketplace_key, external_account_ref, display_label, status,
  connected_by_user_id, connected_at, last_validated_at
) values
(
  '53000000-0000-4000-8000-000000000051',
  current_setting('luminar.test.hub_workspace_a')::uuid,
  'shopee', 'account-a', 'Conta teste A', 'active',
  'a1000000-0000-4000-8000-000000000051', pg_catalog.now(), pg_catalog.now()
),
(
  '53000000-0000-4000-8000-000000000052',
  current_setting('luminar.test.hub_workspace_b')::uuid,
  'shopee', 'account-b', 'Conta teste B', 'active',
  'b2000000-0000-4000-8000-000000000052', pg_catalog.now(), pg_catalog.now()
);

insert into public.marketplace_connection_grants (
  workspace_id, connection_id, hub_id, capability_key, status
) values
(
  current_setting('luminar.test.hub_workspace_a')::uuid,
  '53000000-0000-4000-8000-000000000051',
  'seller', 'seller.catalog.publish', 'active'
),
(
  current_setting('luminar.test.hub_workspace_b')::uuid,
  '53000000-0000-4000-8000-000000000052',
  'affiliate', 'affiliate.products.discover', 'active'
);

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000051', true);
select extensions.ok(public.has_active_hub_entitlement(current_setting('luminar.test.hub_workspace_a')::uuid, 'seller'), 'user A has active Seller entitlement');
select extensions.ok(not public.has_active_hub_entitlement(current_setting('luminar.test.hub_workspace_a')::uuid, 'affiliate'), 'Seller entitlement does not imply Affiliate entitlement');
select extensions.ok(not public.has_active_hub_entitlement(current_setting('luminar.test.hub_workspace_b')::uuid, 'affiliate'), 'user A cannot inspect another workspace entitlement');
select extensions.ok(public.has_marketplace_connection_capability(current_setting('luminar.test.hub_workspace_a')::uuid, '53000000-0000-4000-8000-000000000051', 'seller', 'seller.catalog.publish'), 'exact active Seller capability is authorized');
select extensions.ok(not public.has_marketplace_connection_capability(current_setting('luminar.test.hub_workspace_a')::uuid, '53000000-0000-4000-8000-000000000051', 'affiliate', 'seller.catalog.publish'), 'Seller grant cannot be reused in Affiliate');
select extensions.ok(not public.has_marketplace_connection_capability(current_setting('luminar.test.hub_workspace_a')::uuid, '53000000-0000-4000-8000-000000000051', 'seller', 'seller.catalog.delete'), 'different capability key is not implicitly authorized');
select extensions.ok(not public.has_marketplace_connection_capability(current_setting('luminar.test.hub_workspace_b')::uuid, '53000000-0000-4000-8000-000000000052', 'affiliate', 'affiliate.products.discover'), 'user A cannot use another workspace connection');

reset role;
update public.workspace_hub_entitlements set status = 'suspended'
where workspace_id = current_setting('luminar.test.hub_workspace_a')::uuid and hub_key = 'seller';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000051', true);
select extensions.ok(not public.has_active_hub_entitlement(current_setting('luminar.test.hub_workspace_a')::uuid, 'seller'), 'suspended entitlement denies hub access');
select extensions.ok(not public.has_marketplace_connection_capability(current_setting('luminar.test.hub_workspace_a')::uuid, '53000000-0000-4000-8000-000000000051', 'seller', 'seller.catalog.publish'), 'connection grant cannot bypass suspended entitlement');
reset role;

update public.workspace_hub_entitlements set status = 'active', ends_at = null, starts_at = pg_catalog.now() - interval '1 minute'
where workspace_id = current_setting('luminar.test.hub_workspace_a')::uuid and hub_key = 'seller';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000051', true);
select extensions.ok(public.has_active_hub_entitlement(current_setting('luminar.test.hub_workspace_a')::uuid, 'seller'), 'active entitlement is effective inside its window');
reset role;

update public.workspace_hub_entitlements set ends_at = pg_catalog.now() - interval '1 second'
where workspace_id = current_setting('luminar.test.hub_workspace_a')::uuid and hub_key = 'seller';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000051', true);
select extensions.ok(not public.has_active_hub_entitlement(current_setting('luminar.test.hub_workspace_a')::uuid, 'seller'), 'expired effective window denies access');
reset role;

update public.workspace_hub_entitlements set starts_at = pg_catalog.now() + interval '1 day', ends_at = null
where workspace_id = current_setting('luminar.test.hub_workspace_a')::uuid and hub_key = 'seller';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000051', true);
select extensions.ok(not public.has_active_hub_entitlement(current_setting('luminar.test.hub_workspace_a')::uuid, 'seller'), 'future effective window does not grant access');
reset role;

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000052', true);
select extensions.ok(public.has_active_hub_entitlement(current_setting('luminar.test.hub_workspace_b')::uuid, 'affiliate'), 'user B receives independent Affiliate trial entitlement');
select extensions.ok(not public.has_active_hub_entitlement(current_setting('luminar.test.hub_workspace_b')::uuid, 'seller'), 'Affiliate entitlement does not imply Seller entitlement');
select extensions.ok(public.has_marketplace_connection_capability(current_setting('luminar.test.hub_workspace_b')::uuid, '53000000-0000-4000-8000-000000000052', 'affiliate', 'affiliate.products.discover'), 'exact active Affiliate grant is authorized');
reset role;

update private.hub_subscriptions set status = 'past_due'
where id = '51000000-0000-4000-8000-000000000052';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000052', true);
select extensions.ok(public.has_active_hub_entitlement(current_setting('luminar.test.hub_workspace_b')::uuid, 'affiliate'), 'effective entitlement remains valid while billing enters its recovery state');
reset role;

update public.marketplace_connections set status = 'expired'
where id = '53000000-0000-4000-8000-000000000052';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000052', true);
select extensions.ok(not public.has_marketplace_connection_capability(current_setting('luminar.test.hub_workspace_b')::uuid, '53000000-0000-4000-8000-000000000052', 'affiliate', 'affiliate.products.discover'), 'inactive connection denies otherwise valid grant');
reset role;

update public.marketplace_connections set status = 'active'
where id = '53000000-0000-4000-8000-000000000052';
update public.marketplace_connection_grants set status = 'revoked', revoked_at = pg_catalog.now()
where connection_id = '53000000-0000-4000-8000-000000000052';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000052', true);
select extensions.ok(not public.has_marketplace_connection_capability(current_setting('luminar.test.hub_workspace_b')::uuid, '53000000-0000-4000-8000-000000000052', 'affiliate', 'affiliate.products.discover'), 'revoked exact capability grant denies access');

select * from extensions.finish();
rollback;
