begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(48);

select extensions.ok(to_regclass('public.marketplace_connections') is not null, 'marketplace_connections table exists');
select extensions.ok(to_regclass('public.seller_products') is not null, 'seller_products table exists');
select extensions.ok(to_regclass('public.seller_marketplace_listings') is not null, 'seller_marketplace_listings table exists');
select extensions.ok(to_regclass('public.seller_catalog_sync_events') is not null, 'seller_catalog_sync_events table exists');

select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'public.marketplace_connections'::regclass), 'marketplace_connections has RLS enabled');
select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'public.seller_products'::regclass), 'seller_products has RLS enabled');
select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'public.seller_marketplace_listings'::regclass), 'seller_marketplace_listings has RLS enabled');
select extensions.ok((select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'public.seller_catalog_sync_events'::regclass), 'seller_catalog_sync_events has RLS enabled');

select extensions.ok(
  has_table_privilege('authenticated', 'public.marketplace_connections', 'SELECT')
  and not has_table_privilege('authenticated', 'public.marketplace_connections', 'INSERT')
  and not has_table_privilege('authenticated', 'public.marketplace_connections', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.marketplace_connections', 'DELETE')
  and not has_table_privilege('authenticated', 'public.marketplace_connections', 'TRUNCATE'),
  'authenticated has read-only access to marketplace_connections'
);
select extensions.ok(
  has_table_privilege('authenticated', 'public.seller_products', 'SELECT')
  and not has_table_privilege('authenticated', 'public.seller_products', 'INSERT')
  and not has_table_privilege('authenticated', 'public.seller_products', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.seller_products', 'DELETE')
  and not has_table_privilege('authenticated', 'public.seller_products', 'TRUNCATE'),
  'authenticated has read-only access to seller_products'
);
select extensions.ok(
  has_table_privilege('authenticated', 'public.seller_marketplace_listings', 'SELECT')
  and not has_table_privilege('authenticated', 'public.seller_marketplace_listings', 'INSERT')
  and not has_table_privilege('authenticated', 'public.seller_marketplace_listings', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.seller_marketplace_listings', 'DELETE')
  and not has_table_privilege('authenticated', 'public.seller_marketplace_listings', 'TRUNCATE'),
  'authenticated has read-only access to seller_marketplace_listings'
);
select extensions.ok(
  has_table_privilege('authenticated', 'public.seller_catalog_sync_events', 'SELECT')
  and not has_table_privilege('authenticated', 'public.seller_catalog_sync_events', 'INSERT')
  and not has_table_privilege('authenticated', 'public.seller_catalog_sync_events', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.seller_catalog_sync_events', 'DELETE')
  and not has_table_privilege('authenticated', 'public.seller_catalog_sync_events', 'TRUNCATE'),
  'authenticated has read-only access to seller_catalog_sync_events'
);

select extensions.ok(
  not has_table_privilege('anon', 'public.marketplace_connections', 'SELECT')
  and not has_table_privilege('anon', 'public.marketplace_connections', 'INSERT'),
  'anon cannot access marketplace_connections'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.seller_products', 'SELECT')
  and not has_table_privilege('anon', 'public.seller_products', 'INSERT'),
  'anon cannot access seller_products'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.seller_marketplace_listings', 'SELECT')
  and not has_table_privilege('anon', 'public.seller_marketplace_listings', 'INSERT'),
  'anon cannot access seller_marketplace_listings'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.seller_catalog_sync_events', 'SELECT')
  and not has_table_privilege('anon', 'public.seller_catalog_sync_events', 'INSERT'),
  'anon cannot access seller_catalog_sync_events'
);

select extensions.ok(
  has_table_privilege('service_role', 'public.marketplace_connections', 'SELECT')
  and has_table_privilege('service_role', 'public.marketplace_connections', 'INSERT')
  and has_table_privilege('service_role', 'public.marketplace_connections', 'UPDATE')
  and not has_table_privilege('service_role', 'public.marketplace_connections', 'DELETE'),
  'service_role has controlled write access to marketplace_connections'
);
select extensions.ok(
  has_table_privilege('service_role', 'public.seller_products', 'SELECT')
  and has_table_privilege('service_role', 'public.seller_products', 'INSERT')
  and has_table_privilege('service_role', 'public.seller_products', 'UPDATE')
  and not has_table_privilege('service_role', 'public.seller_products', 'DELETE'),
  'service_role has controlled write access to seller_products'
);
select extensions.ok(
  has_table_privilege('service_role', 'public.seller_marketplace_listings', 'SELECT')
  and has_table_privilege('service_role', 'public.seller_marketplace_listings', 'INSERT')
  and has_table_privilege('service_role', 'public.seller_marketplace_listings', 'UPDATE')
  and not has_table_privilege('service_role', 'public.seller_marketplace_listings', 'DELETE'),
  'service_role has controlled write access to seller_marketplace_listings'
);
select extensions.ok(
  has_table_privilege('service_role', 'public.seller_catalog_sync_events', 'SELECT')
  and has_table_privilege('service_role', 'public.seller_catalog_sync_events', 'INSERT')
  and not has_table_privilege('service_role', 'public.seller_catalog_sync_events', 'UPDATE')
  and not has_table_privilege('service_role', 'public.seller_catalog_sync_events', 'DELETE')
  and not has_table_privilege('service_role', 'public.seller_catalog_sync_events', 'TRUNCATE'),
  'service_role can append to but cannot mutate sync history'
);

select extensions.is(
  (select count(*)::integer
   from pg_catalog.pg_trigger
   where tgrelid = 'public.seller_catalog_sync_events'::regclass
     and not tgisinternal
     and tgname in (
       'seller_catalog_sync_events_reject_row_mutations',
       'seller_catalog_sync_events_reject_truncate'
     )),
  2,
  'sync history has UPDATE/DELETE and TRUNCATE guards'
);
select extensions.ok(
  not has_function_privilege('anon', 'public.reject_seller_catalog_sync_event_mutation()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.reject_seller_catalog_sync_event_mutation()', 'EXECUTE'),
  'browser roles cannot execute the sync history trigger function'
);
select extensions.is(
  (select count(*)::integer
   from pg_catalog.pg_constraint
   where contype = 'f'
     and conname in (
       'seller_marketplace_listings_workspace_product_fk',
       'seller_marketplace_listings_workspace_connection_fk',
       'seller_catalog_sync_events_workspace_connection_fk',
       'seller_catalog_sync_events_workspace_listing_fk'
     )),
  4,
  'listing and history relationships use workspace-scoped composite foreign keys'
);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
) values
(
  'a1000000-0000-4000-8000-000000000021', 'authenticated', 'authenticated',
  'seller-catalog-a@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb,
  pg_catalog.now(), pg_catalog.now(), false, false
),
(
  'b2000000-0000-4000-8000-000000000022', 'authenticated', 'authenticated',
  'seller-catalog-b@example.invalid', '', pg_catalog.now(), '{}'::jsonb, '{}'::jsonb,
  pg_catalog.now(), pg_catalog.now(), false, false
);

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000021', true);
select pg_catalog.set_config(
  'luminar.test.workspace_a',
  public.provision_personal_workspace('seller', 'Seller Catalog A')::text,
  true
);
select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000022', true);
select pg_catalog.set_config(
  'luminar.test.workspace_b',
  public.provision_personal_workspace('seller', 'Seller Catalog B')::text,
  true
);
reset role;

set local role service_role;
insert into public.marketplace_connections (
  id, workspace_id, marketplace_key, external_account_ref, display_label,
  status, connected_by_user_id, connected_at
) values
(
  '10000000-0000-4000-8000-000000000021',
  current_setting('luminar.test.workspace_a')::uuid,
  'shopee', 'account-a', 'Shopee A', 'active',
  'a1000000-0000-4000-8000-000000000021', pg_catalog.now()
),
(
  '10000000-0000-4000-8000-000000000022',
  current_setting('luminar.test.workspace_b')::uuid,
  'amazon', 'account-b', 'Amazon B', 'active',
  'b2000000-0000-4000-8000-000000000022', pg_catalog.now()
);

insert into public.seller_products (
  id, workspace_id, title, sku, brand, gtin, item_condition, status, created_by_user_id
) values
(
  '20000000-0000-4000-8000-000000000021',
  current_setting('luminar.test.workspace_a')::uuid,
  'Produto A', 'SKU-A', 'Marca A', '7891234567895', 'new', 'active',
  'a1000000-0000-4000-8000-000000000021'
),
(
  '20000000-0000-4000-8000-000000000022',
  current_setting('luminar.test.workspace_b')::uuid,
  'Produto B', 'SKU-B', 'Marca B', '7891234567802', 'new', 'active',
  'b2000000-0000-4000-8000-000000000022'
);

insert into public.seller_marketplace_listings (
  id, workspace_id, seller_product_id, connection_id, external_listing_id,
  listing_status, price_amount, currency_code, available_quantity, created_by_user_id
) values
(
  '30000000-0000-4000-8000-000000000021',
  current_setting('luminar.test.workspace_a')::uuid,
  '20000000-0000-4000-8000-000000000021',
  '10000000-0000-4000-8000-000000000021',
  'listing-a', 'published', 89.90, 'BRL', 10,
  'a1000000-0000-4000-8000-000000000021'
),
(
  '30000000-0000-4000-8000-000000000022',
  current_setting('luminar.test.workspace_b')::uuid,
  '20000000-0000-4000-8000-000000000022',
  '10000000-0000-4000-8000-000000000022',
  'listing-b', 'published', 129.90, 'BRL', 5,
  'b2000000-0000-4000-8000-000000000022'
);

insert into public.seller_catalog_sync_events (
  id, workspace_id, connection_id, listing_id, event_type, source,
  idempotency_key, provider_event_ref, changed_fields, status_before, status_after, summary
) values
(
  '40000000-0000-4000-8000-000000000021',
  current_setting('luminar.test.workspace_a')::uuid,
  '10000000-0000-4000-8000-000000000021',
  '30000000-0000-4000-8000-000000000021',
  'listing_imported', 'connector_poll', 'catalog-event-a-001', 'provider-event-a',
  array['listing_status', 'price_amount'], 'draft', 'published', 'Importação inicial'
),
(
  '40000000-0000-4000-8000-000000000022',
  current_setting('luminar.test.workspace_b')::uuid,
  '10000000-0000-4000-8000-000000000022',
  '30000000-0000-4000-8000-000000000022',
  'listing_imported', 'connector_poll', 'catalog-event-b-001', 'provider-event-b',
  array['listing_status', 'price_amount'], 'draft', 'published', 'Importação inicial'
);
reset role;

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000021', true);
select extensions.is((select count(*)::integer from public.marketplace_connections where id = '10000000-0000-4000-8000-000000000021'), 1, 'user A reads own marketplace connection');
select extensions.is((select count(*)::integer from public.seller_products where id = '20000000-0000-4000-8000-000000000021'), 1, 'user A reads own canonical product');
select extensions.is((select count(*)::integer from public.seller_marketplace_listings where id = '30000000-0000-4000-8000-000000000021'), 1, 'user A reads own marketplace listing');
select extensions.is((select count(*)::integer from public.seller_catalog_sync_events where id = '40000000-0000-4000-8000-000000000021'), 1, 'user A reads own sync history');

select extensions.is((select count(*)::integer from public.marketplace_connections where id = '10000000-0000-4000-8000-000000000022'), 0, 'user A cannot read user B connection');
select extensions.is((select count(*)::integer from public.seller_products where id = '20000000-0000-4000-8000-000000000022'), 0, 'user A cannot read user B product');
select extensions.is((select count(*)::integer from public.seller_marketplace_listings where id = '30000000-0000-4000-8000-000000000022'), 0, 'user A cannot read user B listing');
select extensions.is((select count(*)::integer from public.seller_catalog_sync_events where id = '40000000-0000-4000-8000-000000000022'), 0, 'user A cannot read user B sync history');

select pg_catalog.set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000022', true);
select extensions.is((select count(*)::integer from public.marketplace_connections where id = '10000000-0000-4000-8000-000000000022'), 1, 'user B reads own marketplace connection');
select extensions.is((select count(*)::integer from public.seller_products where id = '20000000-0000-4000-8000-000000000022'), 1, 'user B reads own canonical product');
select extensions.is((select count(*)::integer from public.seller_marketplace_listings where id = '30000000-0000-4000-8000-000000000022'), 1, 'user B reads own marketplace listing');
select extensions.is((select count(*)::integer from public.seller_catalog_sync_events where id = '40000000-0000-4000-8000-000000000022'), 1, 'user B reads own sync history');

select extensions.is((select count(*)::integer from public.marketplace_connections where id = '10000000-0000-4000-8000-000000000021'), 0, 'user B cannot read user A connection');
select extensions.is((select count(*)::integer from public.seller_products where id = '20000000-0000-4000-8000-000000000021'), 0, 'user B cannot read user A product');
select extensions.is((select count(*)::integer from public.seller_marketplace_listings where id = '30000000-0000-4000-8000-000000000021'), 0, 'user B cannot read user A listing');
select extensions.is((select count(*)::integer from public.seller_catalog_sync_events where id = '40000000-0000-4000-8000-000000000021'), 0, 'user B cannot read user A sync history');
reset role;

do $test$
begin
  begin
    insert into public.seller_marketplace_listings (
      id, workspace_id, seller_product_id, connection_id, listing_status, created_by_user_id
    ) values (
      '30000000-0000-4000-8000-000000000023',
      current_setting('luminar.test.workspace_b')::uuid,
      '20000000-0000-4000-8000-000000000021',
      '10000000-0000-4000-8000-000000000022',
      'draft',
      'b2000000-0000-4000-8000-000000000022'
    );
    perform extensions.ok(false, 'cross-workspace product-to-listing reference is rejected');
  exception when foreign_key_violation then
    perform extensions.ok(true, 'cross-workspace product-to-listing reference is rejected');
  end;
end;
$test$;

do $test$
begin
  begin
    insert into public.seller_products (workspace_id, title, sku, created_by_user_id)
    values (
      current_setting('luminar.test.workspace_a')::uuid,
      'Produto duplicado', 'SKU-A', 'a1000000-0000-4000-8000-000000000021'
    );
    perform extensions.ok(false, 'duplicate SKU in a workspace is rejected');
  exception when unique_violation then
    perform extensions.ok(true, 'duplicate SKU in a workspace is rejected');
  end;
end;
$test$;

do $test$
begin
  begin
    insert into public.seller_marketplace_listings (
      workspace_id, seller_product_id, connection_id, external_listing_id, listing_status, created_by_user_id
    ) values (
      current_setting('luminar.test.workspace_a')::uuid,
      '20000000-0000-4000-8000-000000000021',
      '10000000-0000-4000-8000-000000000021',
      'listing-a', 'published', 'a1000000-0000-4000-8000-000000000021'
    );
    perform extensions.ok(false, 'duplicate external listing ID per connection is rejected');
  exception when unique_violation then
    perform extensions.ok(true, 'duplicate external listing ID per connection is rejected');
  end;
end;
$test$;

do $test$
begin
  begin
    insert into public.seller_catalog_sync_events (
      workspace_id, connection_id, listing_id, event_type, source, idempotency_key
    ) values (
      current_setting('luminar.test.workspace_a')::uuid,
      '10000000-0000-4000-8000-000000000021',
      '30000000-0000-4000-8000-000000000021',
      'listing_updated', 'connector_poll', 'catalog-event-a-001'
    );
    perform extensions.ok(false, 'duplicate sync event idempotency key is rejected');
  exception when unique_violation then
    perform extensions.ok(true, 'duplicate sync event idempotency key is rejected');
  end;
end;
$test$;

do $test$
begin
  begin
    update public.seller_catalog_sync_events
    set summary = 'attempted mutation'
    where id = '40000000-0000-4000-8000-000000000021';
    perform extensions.ok(false, 'sync event UPDATE is rejected');
  exception when sqlstate '55000' then
    perform extensions.ok(true, 'sync event UPDATE is rejected');
  end;
end;
$test$;

do $test$
begin
  begin
    delete from public.seller_catalog_sync_events
    where id = '40000000-0000-4000-8000-000000000021';
    perform extensions.ok(false, 'sync event DELETE is rejected');
  exception when sqlstate '55000' then
    perform extensions.ok(true, 'sync event DELETE is rejected');
  end;
end;
$test$;

do $test$
begin
  begin
    execute 'truncate table public.seller_catalog_sync_events';
    perform extensions.ok(false, 'sync event TRUNCATE is rejected');
  exception when sqlstate '55000' then
    perform extensions.ok(true, 'sync event TRUNCATE is rejected');
  end;
end;
$test$;

do $test$
begin
  begin
    insert into public.seller_marketplace_listings (
      workspace_id, seller_product_id, connection_id, price_amount, currency_code, created_by_user_id
    ) values (
      current_setting('luminar.test.workspace_a')::uuid,
      '20000000-0000-4000-8000-000000000021',
      '10000000-0000-4000-8000-000000000021',
      12.50, null, 'a1000000-0000-4000-8000-000000000021'
    );
    perform extensions.ok(false, 'price cannot be stored without an ISO-style currency code');
  exception when check_violation then
    perform extensions.ok(true, 'price cannot be stored without an ISO-style currency code');
  end;
end;
$test$;

do $test$
begin
  begin
    insert into public.seller_products (
      workspace_id, title, gtin, created_by_user_id
    ) values (
      current_setting('luminar.test.workspace_a')::uuid,
      'Produto GTIN inválido', '12345',
      'a1000000-0000-4000-8000-000000000021'
    );
    perform extensions.ok(false, 'invalid GTIN length is rejected');
  exception when check_violation then
    perform extensions.ok(true, 'invalid GTIN length is rejected');
  end;
end;
$test$;

select * from extensions.finish();
rollback;
