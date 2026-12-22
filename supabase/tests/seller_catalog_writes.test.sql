begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(21);

select extensions.ok(
  has_function_privilege('authenticated', 'public.create_seller_product(jsonb)', 'EXECUTE'),
  'authenticated can invoke the narrowly scoped create RPC'
);
select extensions.ok(
  has_function_privilege('authenticated', 'public.update_seller_product(uuid,jsonb)', 'EXECUTE'),
  'authenticated can invoke the narrowly scoped update RPC'
);
select extensions.ok(
  has_function_privilege('authenticated', 'public.create_seller_product(uuid,jsonb)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.update_seller_product(uuid,uuid,jsonb)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.create_seller_product(uuid,jsonb)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.update_seller_product(uuid,uuid,jsonb)', 'EXECUTE')
  and not has_function_privilege('public', 'public.create_seller_product(uuid,jsonb)', 'EXECUTE')
  and not has_function_privilege('public', 'public.update_seller_product(uuid,uuid,jsonb)', 'EXECUTE'),
  'explicit-workspace RPCs are executable only by authenticated sessions'
);
select extensions.ok(
  not has_function_privilege('anon', 'public.create_seller_product(jsonb)', 'EXECUTE')
  and not has_function_privilege('public', 'public.create_seller_product(jsonb)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.create_seller_product(jsonb)', 'EXECUTE'),
  'create RPC is not executable by anon, PUBLIC or service_role'
);
select extensions.ok(
  not has_function_privilege('authenticated', 'public.authorize_seller_catalog_write()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.authorize_seller_catalog_write()', 'EXECUTE'),
  'internal authorization helper is not exposed'
);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
) values
('a1000000-0000-4000-8000-000000000031', 'authenticated', 'authenticated', 'atomic-a@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false),
('b2000000-0000-4000-8000-000000000032', 'authenticated', 'authenticated', 'atomic-b@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false),
('c3000000-0000-4000-8000-000000000033', 'authenticated', 'authenticated', 'atomic-c@example.invalid', '', null, '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false),
('d4000000-0000-4000-8000-000000000034', 'authenticated', 'authenticated', 'atomic-d@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false);

update public.legal_document_versions
set status = 'published', is_current = true, published_at = pg_catalog.now()
where document_type in ('terms_of_use', 'privacy_notice');

insert into public.user_legal_acceptances (user_id, document_version_id, action_type, locale)
select u.user_id, d.id,
  case when d.document_type = 'terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,
  'pt-BR'
from (values
  ('a1000000-0000-4000-8000-000000000031'::uuid),
  ('b2000000-0000-4000-8000-000000000032'::uuid),
  ('c3000000-0000-4000-8000-000000000033'::uuid)
) as u(user_id)
cross join public.legal_document_versions as d
where d.status = 'published' and d.is_current = true;

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000031', true);
select pg_catalog.set_config('luminar.test.atomic_workspace_a', public.provision_personal_workspace('seller', 'Atomic A')::text, true);
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000032', true);
select pg_catalog.set_config('luminar.test.atomic_workspace_b', public.provision_personal_workspace('seller', 'Atomic B')::text, true);
select pg_catalog.set_config('request.jwt.claim.sub', 'c3000000-0000-4000-8000-000000000033', true);
select pg_catalog.set_config('luminar.test.atomic_workspace_c', public.provision_personal_workspace('seller', 'Atomic C')::text, true);
select pg_catalog.set_config('request.jwt.claim.sub', 'd4000000-0000-4000-8000-000000000034', true);
select pg_catalog.set_config('luminar.test.atomic_workspace_d', public.provision_personal_workspace('seller', 'Atomic D')::text, true);
reset role;

insert into public.workspace_hub_entitlements (workspace_id, hub_key, plan_code, status)
values
  (current_setting('luminar.test.atomic_workspace_a')::uuid, 'seller', 'seller_test', 'active'),
  (current_setting('luminar.test.atomic_workspace_b')::uuid, 'seller', 'seller_test', 'active'),
  (current_setting('luminar.test.atomic_workspace_d')::uuid, 'seller', 'seller_test', 'active');

update public.workspace_members
set role = 'analyst'
where user_id = 'b2000000-0000-4000-8000-000000000032';
insert into public.seller_products (id, workspace_id, title, sku, created_by_user_id)
values (
  '20000000-0000-4000-8000-000000000032',
  current_setting('luminar.test.atomic_workspace_b')::uuid,
  'Produto tenant B', 'ATOMIC-B',
  'b2000000-0000-4000-8000-000000000032'
);

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000031', true);
select pg_catalog.set_config(
  'luminar.test.atomic_product_a',
  public.create_seller_product('{"title":"Produto atômico A","sku":"ATOMIC-A","itemCondition":"new","status":"draft"}'::jsonb)::text,
  true
);
select extensions.is(
  (select count(*)::integer from public.seller_products
   where id = current_setting('luminar.test.atomic_product_a')::uuid
     and workspace_id = current_setting('luminar.test.atomic_workspace_a')::uuid
     and created_by_user_id = auth.uid()),
  1,
  'create derives workspace and creator from the authenticated database context'
);
select extensions.is(
  public.update_seller_product(
    current_setting('luminar.test.atomic_product_a')::uuid,
    '{"title":"Produto atualizado atomicamente","weightGrams":250}'::jsonb
  ),
  current_setting('luminar.test.atomic_product_a')::uuid,
  'update returns the ID of the updated product'
);
select extensions.is(
  (select title from public.seller_products where id = current_setting('luminar.test.atomic_product_a')::uuid),
  'Produto atualizado atomicamente',
  'update persists the authorized product patch'
);

select extensions.is(
  public.update_seller_product(
    current_setting('luminar.test.atomic_product_a')::uuid,
    '{"status":"archived"}'::jsonb
  ),
  current_setting('luminar.test.atomic_product_a')::uuid,
  'authenticated user can archive a product through the scoped update RPC'
);
select extensions.is(
  (select count(*)::integer from public.seller_products
   where id = current_setting('luminar.test.atomic_product_a')::uuid
     and status = 'archived'),
  1,
  'archiving preserves the product record instead of hard-deleting catalog history'
);

reset role;
update public.workspace_hub_entitlements
set status = 'suspended'
where workspace_id = current_setting('luminar.test.atomic_workspace_a')::uuid
  and hub_key = 'seller';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000031', true);
select extensions.throws_ok(
  $$select public.create_seller_product(current_setting('luminar.test.atomic_workspace_a')::uuid, '{"title":"Sem entitlement ativo"}'::jsonb);$$,
  '42501', 'Active Seller entitlement is required',
  'suspended Seller entitlement blocks a product write inside the database transaction'
);
reset role;
update public.workspace_hub_entitlements
set status = 'active'
where workspace_id = current_setting('luminar.test.atomic_workspace_a')::uuid
  and hub_key = 'seller';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000031', true);
select extensions.throws_ok(
  $$select public.create_seller_product('{"title":"Tentativa tenant spoof","workspace_id":"00000000-0000-0000-0000-000000000001"}'::jsonb);$$,
  '22023', 'Unsupported product field',
  'client cannot select or override workspace_id'
);
select extensions.throws_ok(
  $$select public.update_seller_product('20000000-0000-4000-8000-000000000032', '{"title":"Alteração cruzada"}'::jsonb);$$,
  'P0002', 'Product not found in active workspace',
  'user cannot update a product belonging to another workspace'
);
reset role;
insert into public.workspace_members (workspace_id, user_id, role, status)
values (current_setting('luminar.test.atomic_workspace_b')::uuid, 'a1000000-0000-4000-8000-000000000031', 'member', 'active');
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000031', true);

select pg_catalog.set_config(
  'luminar.test.atomic_product_b_selected',
  public.create_seller_product(
    current_setting('luminar.test.atomic_workspace_b')::uuid,
    '{"title":"Produto no workspace selecionado","sku":"ATOMIC-SELECTED"}'::jsonb
  )::text,
  true
);
select extensions.is(
  (select workspace_id from public.seller_products
   where id = current_setting('luminar.test.atomic_product_b_selected')::uuid),
  current_setting('luminar.test.atomic_workspace_b')::uuid,
  'user with multiple active memberships creates in the explicitly selected workspace'
);
select extensions.throws_ok(
  $$select public.create_seller_product('c3000000-0000-4000-8000-000000000033'::uuid, '{"title":"Workspace sem membership"}'::jsonb);$$,
  '42501', 'Active membership in the selected workspace is required',
  'user cannot create in a workspace without active membership'
);
select extensions.throws_ok(
  $$select public.update_seller_product(current_setting('luminar.test.atomic_workspace_b')::uuid, current_setting('luminar.test.atomic_product_a')::uuid, '{"title":"Cross selected update"}'::jsonb);$$,
  'P0002', 'Product not found in selected workspace',
  'selected workspace cannot update a product from another workspace'
);
reset role;
update public.workspace_members set status = 'suspended' where workspace_id = current_setting('luminar.test.atomic_workspace_b')::uuid and user_id = 'a1000000-0000-4000-8000-000000000031';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000031', true);
select extensions.throws_ok(
  $$select public.create_seller_product(current_setting('luminar.test.atomic_workspace_b')::uuid, '{"title":"Suspended selected workspace"}'::jsonb);$$,
  '42501', 'Active membership in the selected workspace is required',
  'suspended membership blocks writes to that selected workspace'
);
reset role;
update public.workspace_members set status = 'active' where workspace_id = current_setting('luminar.test.atomic_workspace_b')::uuid and user_id = 'a1000000-0000-4000-8000-000000000031';
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000031', true);

select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000032', true);
select extensions.throws_ok(
  $$select public.create_seller_product('{"title":"Analyst write"}'::jsonb);$$,
  '42501', 'Read-only workspace role cannot write catalog products',
  'analyst membership is read-only at the database boundary'
);
select pg_catalog.set_config('request.jwt.claim.sub', 'c3000000-0000-4000-8000-000000000033', true);
select extensions.throws_ok(
  $$select public.create_seller_product('{"title":"Unconfirmed write"}'::jsonb);$$,
  '42501', 'A confirmed account is required',
  'unconfirmed Auth account cannot write products'
);
select pg_catalog.set_config('request.jwt.claim.sub', 'd4000000-0000-4000-8000-000000000034', true);
select extensions.throws_ok(
  $$select public.create_seller_product('{"title":"No legal acceptance"}'::jsonb);$$,
  '42501', 'Current legal documents must be published and accepted',
  'missing current legal acceptances block product writes'
);
reset role;

update public.workspace_members
set status = 'suspended'
where user_id = 'a1000000-0000-4000-8000-000000000031';

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000031', true);
select extensions.throws_ok(
  $$select public.create_seller_product('{"title":"Suspended write"}'::jsonb);$$,
  '42501', 'Exactly one active workspace membership is required',
  'suspended membership blocks product writes'
);
reset role;

select * from extensions.finish();
rollback;
