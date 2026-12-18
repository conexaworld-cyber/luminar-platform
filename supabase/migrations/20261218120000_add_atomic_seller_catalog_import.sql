-- Atomic Seller catalog CSV imports.
-- The browser sends a validated batch; PostgreSQL rechecks authorization,
-- validates every row, inserts the batch in one transaction and records
-- an idempotency receipt. The migration is CI/local first, not remote-applied.

create table public.seller_catalog_import_batches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  idempotency_key text not null,
  source_sha256 text not null,
  imported_count integer not null,
  skipped_count integer not null,
  created_by_user_id uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default pg_catalog.now(),
  constraint seller_catalog_import_batches_idempotency_length
    check (pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 16 and 200),
  constraint seller_catalog_import_batches_source_sha256_format
    check (source_sha256 ~ '^[0-9a-f]{64}$'),
  constraint seller_catalog_import_batches_counts_nonnegative
    check (imported_count >= 0 and skipped_count >= 0 and imported_count + skipped_count between 1 and 250),
  constraint seller_catalog_import_batches_workspace_id_id_unique
    unique (workspace_id, id),
  constraint seller_catalog_import_batches_idempotency_unique
    unique (workspace_id, idempotency_key),
  constraint seller_catalog_import_batches_source_unique
    unique (workspace_id, source_sha256)
);

create index seller_catalog_import_batches_workspace_created_idx
  on public.seller_catalog_import_batches (workspace_id, created_at desc);

alter table public.seller_catalog_import_batches enable row level security;

create policy seller_catalog_import_batches_select_active_workspace_member
  on public.seller_catalog_import_batches
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_catalog_import_batches.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

revoke all on table public.seller_catalog_import_batches from anon, authenticated, public, service_role;
grant select on table public.seller_catalog_import_batches to authenticated;

create or replace function public.import_seller_products(
  p_workspace_id uuid,
  p_idempotency_key text,
  p_source_sha256 text,
  p_products jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_access record;
  v_batch public.seller_catalog_import_batches%rowtype;
  v_product jsonb;
  v_key text;
  v_value jsonb;
  v_product_id uuid;
  v_batch_id uuid;
  v_imported_count integer := 0;
  v_skipped_count integer := 0;
  v_row_count integer;
begin
  select * into v_access
  from public.authorize_seller_catalog_write_for_workspace(p_workspace_id);

  if p_idempotency_key is null
     or pg_catalog.char_length(pg_catalog.btrim(p_idempotency_key)) not between 16 and 200 then
    raise exception using errcode = '22023', message = 'A valid import idempotency key is required';
  end if;

  if p_source_sha256 is null or p_source_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'A valid SHA-256 source fingerprint is required';
  end if;

  if p_products is null or pg_catalog.jsonb_typeof(p_products) <> 'array' then
    raise exception using errcode = '22023', message = 'Import products must be a JSON array';
  end if;

  v_row_count := pg_catalog.jsonb_array_length(p_products);
  if v_row_count < 1 or v_row_count > 250 then
    raise exception using errcode = '22023', message = 'An import batch must contain between 1 and 250 products';
  end if;

  -- Lock the request key and content fingerprint in a consistent order.
  -- This serializes both retry styles while unrelated imports remain concurrent.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_access.workspace_id::text || ':key:' || p_idempotency_key, 0)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_access.workspace_id::text || ':sha:' || p_source_sha256, 0)
  );

  select b.* into v_batch
  from public.seller_catalog_import_batches as b
  where b.workspace_id = v_access.workspace_id
    and (b.idempotency_key = p_idempotency_key or b.source_sha256 = p_source_sha256)
  limit 1
  for update;

  if found then
    if v_batch.idempotency_key = p_idempotency_key
       and v_batch.source_sha256 <> p_source_sha256 then
      raise exception using errcode = '22023', message = 'Import idempotency key was already used for another file';
    end if;
    if v_batch.source_sha256 <> p_source_sha256 then
      raise exception using errcode = '22023', message = 'Import source fingerprint conflicts with an existing batch';
    end if;

    return pg_catalog.jsonb_build_object(
      'batchId', v_batch.id,
      'importedCount', v_batch.imported_count,
      'skippedCount', v_batch.skipped_count,
      'replayed', true
    );
  end if;

  for v_product in
    select item.value
    from pg_catalog.jsonb_array_elements(p_products) as item(value)
  loop
    if pg_catalog.jsonb_typeof(v_product) <> 'object'
       or not (v_product ? 'title') then
      raise exception using errcode = '22023', message = 'Each import row must be a product object with title';
    end if;

    for v_key, v_value in
      select entry.key, entry.value
      from pg_catalog.jsonb_each(v_product) as entry
    loop
      if v_key not in (
        'title', 'description', 'sku', 'brand', 'gtin', 'categoryName',
        'itemCondition', 'status', 'weightGrams', 'lengthMm', 'widthMm',
        'heightMm'
      ) then
        raise exception using errcode = '22023', message = 'Unsupported product field in import row';
      end if;

      if v_key in ('weightGrams', 'lengthMm', 'widthMm', 'heightMm')
         and v_value <> 'null'::jsonb
         and (
           pg_catalog.jsonb_typeof(v_value) <> 'number'
           or (v_value #>> '{}') !~ '^(0|[1-9][0-9]*)$'
           or (v_value #>> '{}')::numeric > 2147483647
         ) then
        raise exception using errcode = '22023', message = 'Product dimensions must be non-negative 32-bit integers';
      end if;

      if v_key in (
        'title', 'description', 'sku', 'brand', 'gtin',
        'categoryName', 'itemCondition', 'status'
      )
         and v_value <> 'null'::jsonb
         and pg_catalog.jsonb_typeof(v_value) <> 'string' then
        raise exception using errcode = '22023', message = 'Product text fields must be strings or null';
      end if;
    end loop;

    v_product_id := null;
    insert into public.seller_products (
      workspace_id,
      title,
      description,
      sku,
      brand,
      gtin,
      category_name,
      item_condition,
      status,
      weight_grams,
      length_mm,
      width_mm,
      height_mm,
      created_by_user_id
    ) values (
      v_access.workspace_id,
      v_product->>'title',
      v_product->>'description',
      v_product->>'sku',
      v_product->>'brand',
      v_product->>'gtin',
      v_product->>'categoryName',
      coalesce(v_product->>'itemCondition', 'new'),
      coalesce(v_product->>'status', 'draft'),
      case when v_product->'weightGrams' is null or v_product->'weightGrams' = 'null'::jsonb then null else (v_product->>'weightGrams')::integer end,
      case when v_product->'lengthMm' is null or v_product->'lengthMm' = 'null'::jsonb then null else (v_product->>'lengthMm')::integer end,
      case when v_product->'widthMm' is null or v_product->'widthMm' = 'null'::jsonb then null else (v_product->>'widthMm')::integer end,
      case when v_product->'heightMm' is null or v_product->'heightMm' = 'null'::jsonb then null else (v_product->>'heightMm')::integer end,
      auth.uid()
    )
    on conflict (workspace_id, sku) where sku is not null do nothing
    returning id into v_product_id;

    if v_product_id is null then
      v_skipped_count := v_skipped_count + 1;
    else
      v_imported_count := v_imported_count + 1;
    end if;
  end loop;

  insert into public.seller_catalog_import_batches (
    workspace_id,
    idempotency_key,
    source_sha256,
    imported_count,
    skipped_count,
    created_by_user_id
  ) values (
    v_access.workspace_id,
    p_idempotency_key,
    p_source_sha256,
    v_imported_count,
    v_skipped_count,
    auth.uid()
  )
  returning id into v_batch_id;

  return pg_catalog.jsonb_build_object(
    'batchId', v_batch_id,
    'importedCount', v_imported_count,
    'skippedCount', v_skipped_count,
    'replayed', false
  );
end;
$$;

revoke all on function public.import_seller_products(uuid, text, text, jsonb) from public, anon, service_role;
grant execute on function public.import_seller_products(uuid, text, text, jsonb) to authenticated;

comment on table public.seller_catalog_import_batches is
  'Minimal idempotency receipts for atomic Seller CSV imports. Stores only a source fingerprint and row counts, never raw files or product payloads.';
comment on function public.import_seller_products(uuid, text, text, jsonb) is
  'Atomically validates and imports up to 250 canonical Seller products in one transaction. Replays the receipt for an identical source SHA-256 within the workspace and skips existing non-null SKUs.';
