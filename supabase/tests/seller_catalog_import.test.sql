begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(24);

select extensions.ok(
  has_function_privilege('authenticated', 'public.import_seller_products(uuid,text,text,jsonb)', 'EXECUTE'),
  'authenticated can invoke the import RPC'
);
select extensions.ok(
  not has_function_privilege('anon', 'public.import_seller_products(uuid,text,text,jsonb)', 'EXECUTE')
  and not has_function_privilege('public', 'public.import_seller_products(uuid,text,text,jsonb)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.import_seller_products(uuid,text,text,jsonb)', 'EXECUTE'),
  'import RPC is not executable by anon, PUBLIC or service_role'
);
select extensions.ok(
  (select c.relrowsecurity
   from pg_catalog.pg_class as c
   join pg_catalog.pg_namespace as n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'seller_catalog_import_batches'),
  'import receipts have row-level security enabled'
);
select extensions.ok(
  has_table_privilege('authenticated', 'public.seller_catalog_import_batches', 'SELECT')
  and not has_table_privilege('authenticated', 'public.seller_catalog_import_batches', 'INSERT')
  and not has_table_privilege('authenticated', 'public.seller_catalog_import_batches', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.seller_catalog_import_batches', 'DELETE'),
  'authenticated can only read import receipt metadata'
);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
) values
('a1000000-0000-4000-8000-000000000041', 'authenticated', 'authenticated', 'import-a@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false),
('b2000000-0000-4000-8000-000000000042', 'authenticated', 'authenticated', 'import-b@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false),
('c3000000-0000-4000-8000-000000000043', 'authenticated', 'authenticated', 'import-c@example.invalid', '', null, '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false),
('d4000000-0000-4000-8000-000000000044', 'authenticated', 'authenticated', 'import-d@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false);

update public.legal_document_versions
set status = 'published', is_current = true, published_at = pg_catalog.now()
where document_type in ('terms_of_use', 'privacy_notice');

insert into public.user_legal_acceptances (user_id, document_version_id, action_type, locale)
select u.user_id, d.id,
  case when d.document_type = 'terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,
  'pt-BR'
from (values
  ('a1000000-0000-4000-8000-000000000041'::uuid),
  ('b2000000-0000-4000-8000-000000000042'::uuid),
  ('c3000000-0000-4000-8000-000000000043'::uuid)
) as u(user_id)
cross join public.legal_document_versions as d
where d.status = 'published' and d.is_current = true;

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000041', true);
select pg_catalog.set_config('luminar.test.import_workspace_a', public.provision_personal_workspace('seller', 'Import A')::text, true);
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000042', true);
select pg_catalog.set_config('luminar.test.import_workspace_b', public.provision_personal_workspace('seller', 'Import B')::text, true);
select pg_catalog.set_config('request.jwt.claim.sub', 'c3000000-0000-4000-8000-000000000043', true);
select pg_catalog.set_config('luminar.test.import_workspace_c', public.provision_personal_workspace('seller', 'Import C')::text, true);
select pg_catalog.set_config('request.jwt.claim.sub', 'd4000000-0000-4000-8000-000000000044', true);
select pg_catalog.set_config('luminar.test.import_workspace_d', public.provision_personal_workspace('seller', 'Import D')::text, true);
reset role;

-- Seed the canonical access projection for every fixture workspace so each
-- negative case reaches its intended auth, role or legal-consent guard.
insert into public.workspace_hub_entitlements (workspace_id, hub_key, plan_code, status)
values
  (current_setting('luminar.test.import_workspace_a')::uuid, 'seller', 'seller_test', 'active'),
  (current_setting('luminar.test.import_workspace_b')::uuid, 'seller', 'seller_test', 'active'),
  (current_setting('luminar.test.import_workspace_c')::uuid, 'seller', 'seller_test', 'active'),
  (current_setting('luminar.test.import_workspace_d')::uuid, 'seller', 'seller_test', 'active');

update public.workspace_members
set role = 'analyst'
where user_id = 'b2000000-0000-4000-8000-000000000042';

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000041', true);
select pg_catalog.set_config(
  'luminar.test.import_result',
  public.import_seller_products(
    current_setting('luminar.test.import_workspace_a')::uuid,
    'import-idempotency-key-0001',
    pg_catalog.repeat('a', 64),
    '[
      {"title":"Produto de importação A","sku":"IMPORT-A","itemCondition":"new","status":"draft"},
      {"title":"Produto de importação B","sku":"IMPORT-B","itemCondition":"used","status":"draft"},
      {"title":"SKU repetido no lote","sku":"IMPORT-A","itemCondition":"new","status":"draft"}
    ]'::jsonb
  )::text,
  true
);
select extensions.is(
  (current_setting('luminar.test.import_result')::jsonb->>'importedCount')::integer,
  2,
  'import inserts the products with new SKUs'
);
select extensions.is(
  (current_setting('luminar.test.import_result')::jsonb->>'skippedCount')::integer,
  1,
  'import skips a duplicate SKU in the same batch'
);
select extensions.is(
  current_setting('luminar.test.import_result')::jsonb->>'replayed',
  'false',
  'first import is recorded as a new batch'
);
select extensions.is(
  (select count(*)::integer from public.seller_products
   where workspace_id = current_setting('luminar.test.import_workspace_a')::uuid),
  2,
  'only unique products are persisted'
);
select extensions.is(
  (select count(*)::integer from public.seller_catalog_import_batches
   where workspace_id = current_setting('luminar.test.import_workspace_a')::uuid),
  1,
  'one minimal idempotency receipt is stored for the batch'
);

select extensions.is(
  (select count(*)::integer from public.seller_catalog_import_batches
   where workspace_id = current_setting('luminar.test.import_workspace_a')::uuid),
  1,
  'active workspace member can read the import receipt metadata'
);

select pg_catalog.set_config(
  'luminar.test.import_replay',
  public.import_seller_products(
    current_setting('luminar.test.import_workspace_a')::uuid,
    'import-idempotency-key-0001',
    pg_catalog.repeat('a', 64),
    '[
      {"title":"Produto de importação A","sku":"IMPORT-A","itemCondition":"new","status":"draft"},
      {"title":"Produto de importação B","sku":"IMPORT-B","itemCondition":"used","status":"draft"},
      {"title":"SKU repetido no lote","sku":"IMPORT-A","itemCondition":"new","status":"draft"}
    ]'::jsonb
  )::text,
  true
);
select extensions.is(
  current_setting('luminar.test.import_replay')::jsonb->>'replayed',
  'true',
  'retrying the same idempotency key and source returns the prior receipt'
);

select pg_catalog.set_config(
  'luminar.test.import_hash_replay',
  public.import_seller_products(
    current_setting('luminar.test.import_workspace_a')::uuid,
    'import-idempotency-key-0002',
    pg_catalog.repeat('a', 64),
    '[
      {"title":"Produto de importação A","sku":"IMPORT-A","itemCondition":"new","status":"draft"},
      {"title":"Produto de importação B","sku":"IMPORT-B","itemCondition":"used","status":"draft"},
      {"title":"SKU repetido no lote","sku":"IMPORT-A","itemCondition":"new","status":"draft"}
    ]'::jsonb
  )::text,
  true
);
select extensions.is(
  current_setting('luminar.test.import_hash_replay')::jsonb->>'replayed',
  'true',
  'the same source fingerprint cannot be imported again with a new request key'
);
select extensions.is(
  (select count(*)::integer from public.seller_products
   where workspace_id = current_setting('luminar.test.import_workspace_a')::uuid),
  2,
  'idempotent replay does not create duplicate products'
);

select extensions.ok(
  (select count(*) = 1 from public.seller_catalog_import_batches
   where workspace_id = current_setting('luminar.test.import_workspace_a')::uuid)
  and
  (select count(*) = 2 from public.seller_products
   where workspace_id = current_setting('luminar.test.import_workspace_a')::uuid),
  'same-content retry does not create another receipt or product rows'
);

select extensions.throws_ok(
  $$select public.import_seller_products(
    current_setting('luminar.test.import_workspace_a')::uuid,
    'import-idempotency-key-0001',
    pg_catalog.repeat('b', 64),
    '[{"title":"Outro arquivo","sku":"IMPORT-OTHER"}]'::jsonb
  );$$,
  '22023',
  'Import idempotency key was already used for another file',
  'same idempotency key cannot be reused with a different source file'
);

select extensions.throws_ok(
  $$select public.import_seller_products(
    current_setting('luminar.test.import_workspace_a')::uuid,
    'import-invalid-batch-key-01',
    pg_catalog.repeat('c', 64),
    '[{"title":"Válido antes do erro","sku":"IMPORT-ROLLBACK"},{"title":"x","sku":"IMPORT-INVALID"}]'::jsonb
  );$$,
  '23514',
  'new row for relation "seller_products" violates check constraint "seller_products_title_length"',
  'a validation failure rolls back the complete import transaction'
);
select extensions.is(
  (select count(*)::integer from public.seller_products
   where workspace_id = current_setting('luminar.test.import_workspace_a')::uuid
     and sku = 'IMPORT-ROLLBACK'),
  0,
  'no earlier row survives when a later import row fails'
);

select extensions.throws_ok(
  $$select public.import_seller_products(
    current_setting('luminar.test.import_workspace_b')::uuid,
    'import-cross-workspace-key-01',
    pg_catalog.repeat('d', 64),
    '[{"title":"Cross workspace import","sku":"IMPORT-CROSS"}]'::jsonb
  );$$,
  '42501',
  'Active membership in the selected workspace is required',
  'user cannot import into a workspace without active membership'
);

reset role;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000042', true);
select extensions.throws_ok(
  $$select public.import_seller_products(
    current_setting('luminar.test.import_workspace_b')::uuid,
    'import-analyst-key-000001',
    pg_catalog.repeat('e', 64),
    '[{"title":"Analyst import","sku":"IMPORT-ANALYST"}]'::jsonb
  );$$,
  '42501',
  'Read-only workspace role cannot write catalog products',
  'analyst cannot import products'
);
select extensions.is(
  (select count(*)::integer from public.seller_catalog_import_batches
   where workspace_id = current_setting('luminar.test.import_workspace_a')::uuid),
  0,
  'analyst cannot read import receipts from another workspace'
);

select pg_catalog.set_config('request.jwt.claim.sub', 'c3000000-0000-4000-8000-000000000043', true);
select extensions.throws_ok(
  $$select public.import_seller_products(
    current_setting('luminar.test.import_workspace_c')::uuid,
    'import-unconfirmed-key-001',
    pg_catalog.repeat('f', 64),
    '[{"title":"Unconfirmed import","sku":"IMPORT-UNCONFIRMED"}]'::jsonb
  );$$,
  '42501',
  'A confirmed account is required',
  'unconfirmed account cannot import products'
);

select pg_catalog.set_config('request.jwt.claim.sub', 'd4000000-0000-4000-8000-000000000044', true);
select extensions.throws_ok(
  $$select public.import_seller_products(
    current_setting('luminar.test.import_workspace_d')::uuid,
    'import-no-legal-key-0001',
    pg_catalog.repeat('1', 64),
    '[{"title":"No legal acceptance","sku":"IMPORT-NO-LEGAL"}]'::jsonb
  );$$,
  '42501',
  'Current legal documents must be published and accepted',
  'missing current legal acceptance blocks import'
);

select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000041', true);
select extensions.throws_ok(
  $$select public.import_seller_products(
    current_setting('luminar.test.import_workspace_a')::uuid,
    'import-too-many-rows-0001',
    pg_catalog.repeat('2', 64),
    (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('title', 'Produto de teste', 'sku', 'BULK-' || n::text))
     from pg_catalog.generate_series(1, 251) as gs(n))
  );$$,
  '22023',
  'An import batch must contain between 1 and 250 products',
  'import enforces the maximum batch size of 250 products'
);

select extensions.throws_ok(
  $$insert into public.seller_catalog_import_batches (
    workspace_id,idempotency_key,source_sha256,imported_count,skipped_count,created_by_user_id
  ) values (
    current_setting('luminar.test.import_workspace_a')::uuid,
    'direct-client-write-key',
    pg_catalog.repeat('3',64),
    1,0,auth.uid()
  );$$,
  '42501',
  'permission denied for table seller_catalog_import_batches',
  'authenticated browser cannot insert import receipts directly'
);

reset role;
select * from extensions.finish();
rollback;
