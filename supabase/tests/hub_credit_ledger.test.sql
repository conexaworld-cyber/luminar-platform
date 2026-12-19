begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(50);

select extensions.ok(to_regclass('public.hub_credit_wallets') is not null, 'hub_credit_wallets table exists');
select extensions.ok(to_regclass('public.hub_operation_credit_costs') is not null, 'hub_operation_credit_costs table exists');
select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class as c where c.oid = 'public.hub_operation_credit_costs'::regclass), 'hub_operation_credit_costs has RLS enabled');
select extensions.ok(
  not has_table_privilege('anon', 'public.hub_operation_credit_costs', 'SELECT')
  and not has_table_privilege('authenticated', 'public.hub_operation_credit_costs', 'SELECT')
  and not has_table_privilege('authenticated', 'public.hub_operation_credit_costs', 'INSERT')
  and not has_table_privilege('authenticated', 'public.hub_operation_credit_costs', 'UPDATE')
  and has_table_privilege('service_role', 'public.hub_operation_credit_costs', 'SELECT')
  and has_table_privilege('service_role', 'public.hub_operation_credit_costs', 'INSERT')
  and has_table_privilege('service_role', 'public.hub_operation_credit_costs', 'UPDATE')
  and not has_table_privilege('service_role', 'public.hub_operation_credit_costs', 'DELETE')
  and not has_table_privilege('service_role', 'public.hub_operation_credit_costs', 'TRUNCATE'),
  'operation cost catalog is backend-managed and not exposed to browser roles'
);
select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class as c where c.oid = 'public.hub_credit_wallets'::regclass), 'hub_credit_wallets has RLS enabled');
select extensions.ok(
  not has_table_privilege('anon', 'public.hub_credit_wallets', 'SELECT')
  and not has_table_privilege('authenticated', 'public.hub_credit_wallets', 'SELECT')
  and not has_table_privilege('authenticated', 'public.hub_credit_wallets', 'INSERT')
  and not has_table_privilege('authenticated', 'public.hub_credit_wallets', 'UPDATE')
  and has_table_privilege('service_role', 'public.hub_credit_wallets', 'SELECT')
  and not has_table_privilege('service_role', 'public.hub_credit_wallets', 'INSERT')
  and not has_table_privilege('service_role', 'public.hub_credit_wallets', 'UPDATE')
  and not has_table_privilege('service_role', 'public.hub_credit_wallets', 'DELETE')
  and not has_table_privilege('service_role', 'public.hub_credit_wallets', 'TRUNCATE'),
  'wallet has no browser grants and service_role can inspect only'
);

select extensions.ok(to_regclass('public.credit_reservations') is not null, 'credit_reservations table exists');
select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class as c where c.oid = 'public.credit_reservations'::regclass), 'credit_reservations has RLS enabled');
select extensions.ok(
  not has_table_privilege('anon', 'public.credit_reservations', 'SELECT')
  and not has_table_privilege('authenticated', 'public.credit_reservations', 'SELECT')
  and not has_table_privilege('authenticated', 'public.credit_reservations', 'INSERT')
  and not has_table_privilege('authenticated', 'public.credit_reservations', 'UPDATE')
  and has_table_privilege('service_role', 'public.credit_reservations', 'SELECT')
  and not has_table_privilege('service_role', 'public.credit_reservations', 'INSERT')
  and not has_table_privilege('service_role', 'public.credit_reservations', 'UPDATE')
  and not has_table_privilege('service_role', 'public.credit_reservations', 'DELETE')
  and not has_table_privilege('service_role', 'public.credit_reservations', 'TRUNCATE'),
  'reservation lifecycle is accessible only through transactional functions'
);

select extensions.ok(to_regclass('public.usage_ledger') is not null, 'usage_ledger table exists');
select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class as c where c.oid = 'public.usage_ledger'::regclass), 'usage_ledger has RLS enabled');
select extensions.ok(
  not has_table_privilege('anon', 'public.usage_ledger', 'SELECT')
  and not has_table_privilege('authenticated', 'public.usage_ledger', 'SELECT')
  and not has_table_privilege('authenticated', 'public.usage_ledger', 'INSERT')
  and not has_table_privilege('authenticated', 'public.usage_ledger', 'UPDATE')
  and has_table_privilege('service_role', 'public.usage_ledger', 'SELECT')
  and not has_table_privilege('service_role', 'public.usage_ledger', 'INSERT')
  and not has_table_privilege('service_role', 'public.usage_ledger', 'UPDATE')
  and not has_table_privilege('service_role', 'public.usage_ledger', 'DELETE')
  and not has_table_privilege('service_role', 'public.usage_ledger', 'TRUNCATE'),
  'append-only ledger has no direct mutation grants'
);
select extensions.is(
  (select count(*)::integer from pg_catalog.pg_trigger
   where tgrelid = 'public.usage_ledger'::regclass and not tgisinternal),
  2,
  'ledger has row-mutation and truncate protection triggers'
);

select extensions.ok(
  has_function_privilege('authenticated', 'public.get_hub_credit_balance(uuid,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.get_hub_credit_balance(uuid,text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.get_hub_credit_balance(uuid,text)', 'EXECUTE'),
  'balance lookup is callable only by authenticated users'
);
select extensions.ok(
  has_function_privilege('authenticated', 'public.reserve_hub_credits(uuid,text,text,text,integer,uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.reserve_hub_credits(uuid,text,text,text,integer,uuid)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.reserve_hub_credits(uuid,text,text,text,integer,uuid)', 'EXECUTE'),
  'credit reservation is callable only by authenticated users'
);
select extensions.ok(
  not has_function_privilege('authenticated', 'public.settle_hub_credit_reservation(uuid,text,uuid,text,bigint)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.settle_hub_credit_reservation(uuid,text,uuid,text,bigint)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.settle_hub_credit_reservation(uuid,text,uuid,text,bigint)', 'EXECUTE'),
  'settlement is callable only by trusted workers'
);
select extensions.ok(
  has_function_privilege('service_role', 'public.grant_hub_credits(uuid,text,bigint,text,text,integer,uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.grant_hub_credits(uuid,text,bigint,text,text,integer,uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.grant_hub_credits(uuid,text,bigint,text,text,integer,uuid)', 'EXECUTE')
  and not has_function_privilege('public', 'public.grant_hub_credits(uuid,text,bigint,text,text,integer,uuid)', 'EXECUTE'),
  'credit grants are restricted to the trusted service role'
);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
) values
('a1000000-0000-4000-8000-000000000061', 'authenticated', 'authenticated', 'credit-a@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false),
('b2000000-0000-4000-8000-000000000062', 'authenticated', 'authenticated', 'credit-b@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false),
('c3000000-0000-4000-8000-000000000063', 'authenticated', 'authenticated', 'credit-analyst@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false);

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000061', true);
select pg_catalog.set_config('luminar.test.credit_workspace_a', public.provision_personal_workspace('seller', 'Credit A')::text, true);
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000062', true);
select pg_catalog.set_config('luminar.test.credit_workspace_b', public.provision_personal_workspace('affiliate', 'Credit B')::text, true);
reset role;

insert into public.workspace_members (workspace_id, user_id, role, status)
values (
  current_setting('luminar.test.credit_workspace_a')::uuid,
  'c3000000-0000-4000-8000-000000000063',
  'analyst',
  'active'
);

insert into public.hub_entitlements (workspace_id, hub_id, plan_key, source_type, status, effective_from)
values
  (current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', 'seller_credit_test', 'manual', 'active', pg_catalog.now() - interval '1 minute'),
  (current_setting('luminar.test.credit_workspace_b')::uuid, 'affiliate', 'affiliate_credit_test', 'manual', 'active', pg_catalog.now() - interval '1 minute');

set local role service_role;
insert into public.hub_operation_credit_costs (hub_id, operation_key, credits_per_unit, status, effective_from)
values
  ('seller', 'ai.image.generate', 25, 'active', pg_catalog.now() - interval '1 minute'),
  ('affiliate', 'ai.video.generate', 40, 'active', pg_catalog.now() - interval '1 minute');
select pg_catalog.set_config('luminar.test.credit_grant_a', public.grant_hub_credits(
  current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', 120,
  'billing.test.grant', 'credit-grant-a-0001', 1,
  '61000000-0000-4000-8000-000000000061'
)::text, true);
select pg_catalog.set_config('luminar.test.credit_grant_b', public.grant_hub_credits(
  current_setting('luminar.test.credit_workspace_b')::uuid, 'affiliate', 40,
  'billing.test.grant', 'credit-grant-b-0001', 1,
  '61000000-0000-4000-8000-000000000062'
)::text, true);
select extensions.is(
  public.grant_hub_credits(
    current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', 120,
    'billing.test.grant', 'credit-grant-a-0001', 1,
    '61000000-0000-4000-8000-000000000061'
  ),
  current_setting('luminar.test.credit_grant_a')::uuid,
  'retrying a credit grant with the same idempotency key returns the original ledger entry'
);
select extensions.throws_ok(
  $$select public.grant_hub_credits(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', 100, 'billing.test.grant', 'credit-grant-a-0001', 1, '61000000-0000-4000-8000-000000000061');$$,
  '22023', 'Idempotency key was already used with different credit parameters',
  'credit grant cannot reuse an idempotency key with a different amount'
);
select extensions.throws_ok(
  $$select public.grant_hub_credits(current_setting('luminar.test.credit_workspace_a')::uuid, 'affiliate', 10, 'billing.test.grant', 'credit-grant-wrong-hub-01', 1, null);$$,
  '42501', 'Active hub entitlement is required',
  'trusted credit grant still requires an active entitlement for the exact hub'
);
reset role;

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000061', true);
select extensions.is(
  (select available_credits from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller')),
  120::bigint,
  'Seller wallet starts with the trusted 120-credit grant'
);

select pg_catalog.set_config('luminar.test.credit_reservation_1', public.reserve_hub_credits(
  current_setting('luminar.test.credit_workspace_a')::uuid, 'seller',
  'ai.image.generate', 'image-run-a-0001', 1,
  '62000000-0000-4000-8000-000000000061'
)::text, true);
select extensions.ok(current_setting('luminar.test.credit_reservation_1') <> '', 'credit reservation returns a stable reservation ID');
select extensions.is(
  (select available_credits from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller')),
  95::bigint,
  'reserve atomically deducts from available credits'
);
select extensions.is(
  (select reserved_credits from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller')),
  25::bigint,
  'reserve atomically increments reserved credits'
);
select extensions.is(
  public.reserve_hub_credits(
    current_setting('luminar.test.credit_workspace_a')::uuid, 'seller',
    'ai.image.generate', 'image-run-a-0001', 1,
    '62000000-0000-4000-8000-000000000061'
  ),
  current_setting('luminar.test.credit_reservation_1')::uuid,
  'retrying a reservation with the same operation returns the original reservation'
);
select extensions.is(
  (select available_credits from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller')),
  95::bigint,
  'idempotent reservation retry does not debit twice'
);
select extensions.throws_ok(
  $$select public.reserve_hub_credits(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', 'ai.image.generate', 'image-run-a-0001', 2, '62000000-0000-4000-8000-000000000061');$$,
  '22023', 'Idempotency key was already used with different reservation parameters',
  'same reservation idempotency key cannot be reused with a different quantity'
);
select extensions.throws_ok(
  $$select public.reserve_hub_credits(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', 'ai.image.generate', 'image-run-a-0002', 4, '62000000-0000-4000-8000-000000000062');$$,
  'P0001', 'Insufficient credits',
  'reservation is rejected when available balance is insufficient'
);
select extensions.throws_ok(
  $$select public.reserve_hub_credits(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', 'ai.unconfigured.generate', 'image-no-cost-0001', 1, '62000000-0000-4000-8000-000000000069');$$,
  'P0002', 'Operation credit cost is not configured',
  'an operation without a trusted configured cost cannot reserve credits'
);

reset role;
set local role service_role;
select pg_catalog.set_config('request.jwt.claims', '{"role":"service_role","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select extensions.is(
  public.settle_hub_credit_reservation(
    current_setting('luminar.test.credit_workspace_a')::uuid, 'seller',
    current_setting('luminar.test.credit_reservation_1')::uuid, 'capture', 20
  ),
  current_setting('luminar.test.credit_reservation_1')::uuid,
  'capture settles the reservation with actual consumed credits'
);
reset role;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claims', '{"role":"authenticated","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000061', true);
select extensions.is(
  (select available_credits from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller')),
  100::bigint,
  'capture refunds unused reserved credits to available balance'
);
select extensions.is(
  (select reserved_credits from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller')),
  0::bigint,
  'capture clears the reserved balance'
);
reset role;
set local role service_role;
select pg_catalog.set_config('request.jwt.claims', '{"role":"service_role","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select extensions.is(
  public.settle_hub_credit_reservation(
    current_setting('luminar.test.credit_workspace_a')::uuid, 'seller',
    current_setting('luminar.test.credit_reservation_1')::uuid, 'capture', 20
  ),
  current_setting('luminar.test.credit_reservation_1')::uuid,
  'repeating the same capture is idempotent'
);
reset role;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claims', '{"role":"authenticated","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000061', true);
select extensions.throws_ok(
  $$select public.reserve_hub_credits(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', 'ai.image.generate', 'image-run-a-0001', 1, '62000000-0000-4000-8000-000000000061');$$,
  '22023', 'Credit reservation was already settled',
  'a settled reservation idempotency key cannot be reused to start the operation again'
);
reset role;
set local role service_role;
select pg_catalog.set_config('request.jwt.claims', '{"role":"service_role","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select extensions.throws_ok(
  $$select public.settle_hub_credit_reservation(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', current_setting('luminar.test.credit_reservation_1')::uuid, 'capture', 21);$$,
  '22023', 'Credit reservation was already settled differently',
  'settled reservation cannot be captured again with a different amount'
);
reset role;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claims', '{"role":"authenticated","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000061', true);

select pg_catalog.set_config('luminar.test.credit_reservation_2', public.reserve_hub_credits(
  current_setting('luminar.test.credit_workspace_a')::uuid, 'seller',
  'ai.image.generate', 'image-run-a-0003', 2,
  '62000000-0000-4000-8000-000000000063'
)::text, true);
reset role;
set local role service_role;
select pg_catalog.set_config('request.jwt.claims', '{"role":"service_role","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select extensions.is(
  public.settle_hub_credit_reservation(
    current_setting('luminar.test.credit_workspace_a')::uuid, 'seller',
    current_setting('luminar.test.credit_reservation_2')::uuid, 'release', null
  ),
  current_setting('luminar.test.credit_reservation_2')::uuid,
  'release returns the entire unused reservation'
);
reset role;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claims', '{"role":"authenticated","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000061', true);
select extensions.is(
  (select available_credits from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller')),
  100::bigint,
  'release restores the available balance'
);
select extensions.is(
  (select reserved_credits from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller')),
  0::bigint,
  'release clears reserved balance'
);
reset role;
set local role service_role;
select pg_catalog.set_config('request.jwt.claims', '{"role":"service_role","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select extensions.is(
  public.settle_hub_credit_reservation(
    current_setting('luminar.test.credit_workspace_a')::uuid, 'seller',
    current_setting('luminar.test.credit_reservation_2')::uuid, 'release', null
  ),
  current_setting('luminar.test.credit_reservation_2')::uuid,
  'repeating the same release is idempotent'
);
reset role;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claims', '{"role":"authenticated","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000061', true);

select pg_catalog.set_config('luminar.test.credit_reservation_3', public.reserve_hub_credits(
  current_setting('luminar.test.credit_workspace_a')::uuid, 'seller',
  'ai.image.generate', 'image-run-a-0004', 1,
  '62000000-0000-4000-8000-000000000064'
)::text, true);
select extensions.is(
  (select count(*)::integer from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_b')::uuid, 'affiliate')),
  0,
  'member cannot inspect the credit balance of a workspace they do not belong to'
);
select extensions.throws_ok(
  $$select public.reserve_hub_credits(current_setting('luminar.test.credit_workspace_b')::uuid, 'affiliate', 'ai.video.generate', 'image-cross-tenant-01', 1, '62000000-0000-4000-8000-000000000065');$$,
  '42501', 'Active workspace membership is required',
  'credit reservation cannot cross workspace membership boundaries'
);
select extensions.throws_ok(
  $$select public.reserve_hub_credits(current_setting('luminar.test.credit_workspace_a')::uuid, 'affiliate', 'ai.image.generate', 'image-wrong-hub-01', 1, '62000000-0000-4000-8000-000000000066');$$,
  '42501', 'Active hub entitlement is required',
  'Seller balance and entitlement do not authorize Affiliate credit usage'
);
reset role;

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'c3000000-0000-4000-8000-000000000063', true);
select extensions.throws_ok(
  $$select public.reserve_hub_credits(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', 'ai.image.generate', 'image-analyst-0001', 1, '62000000-0000-4000-8000-000000000067');$$,
  '42501', 'Read-only workspace role cannot reserve credits',
  'analyst membership cannot reserve credits'
);
reset role;

update public.hub_entitlements
set status = 'suspended'
where workspace_id = current_setting('luminar.test.credit_workspace_a')::uuid
  and hub_id = 'seller';

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000061', true);
select extensions.throws_ok(
  $$select public.reserve_hub_credits(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller', 'ai.image.generate', 'image-entitlement-0001', 1, '62000000-0000-4000-8000-000000000068');$$,
  '42501', 'Active hub entitlement is required',
  'suspended entitlement prevents new reservations'
);
reset role;
set local role service_role;
select pg_catalog.set_config('request.jwt.claims', '{"role":"service_role","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select extensions.is(
  public.settle_hub_credit_reservation(
    current_setting('luminar.test.credit_workspace_a')::uuid, 'seller',
    current_setting('luminar.test.credit_reservation_3')::uuid, 'capture', 5
  ),
  current_setting('luminar.test.credit_reservation_3')::uuid,
  'existing reservation can be settled after entitlement suspension'
);
reset role;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claims', '{"role":"authenticated","sub":"a1000000-0000-4000-8000-000000000061"}', true);
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000061', true);
select extensions.is(
  (select available_credits from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_a')::uuid, 'seller')),
  95::bigint,
  'settling an existing reservation after suspension preserves the final balance'
);
reset role;

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000062', true);
select extensions.is(
  (select available_credits from public.get_hub_credit_balance(current_setting('luminar.test.credit_workspace_b')::uuid, 'affiliate')),
  40::bigint,
  'Affiliate wallet has an independent balance'
);
reset role;

select extensions.throws_ok(
  $$update public.usage_ledger set credit_delta = credit_delta where id = (select id from public.usage_ledger limit 1);$$,
  '55000', 'usage_ledger is append-only',
  'ledger row updates are rejected by a database trigger'
);
select extensions.throws_ok(
  $$delete from public.usage_ledger where id = (select id from public.usage_ledger limit 1);$$,
  '55000', 'usage_ledger is append-only',
  'ledger row deletes are rejected by a database trigger'
);
select extensions.throws_ok(
  $$truncate public.usage_ledger;$$,
  '55000', 'usage_ledger is append-only',
  'ledger truncation is rejected by a statement trigger'
);

select * from extensions.finish();
rollback;
