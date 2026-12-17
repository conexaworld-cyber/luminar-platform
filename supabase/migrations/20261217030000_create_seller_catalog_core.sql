-- Canonical Seller catalog and marketplace listing foundation.
-- This migration is branch-only until explicitly reviewed and applied.
-- Database CI validates it on an isolated local PostgreSQL 17 stack.

create table public.marketplace_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  marketplace_key text not null
    check (marketplace_key in ('shopee', 'mercado-livre', 'amazon', 'shein', 'aliexpress')),
  external_account_ref text,
  display_label text,
  status text not null default 'pending_authorization'
    check (status in (
      'pending_authorization',
      'active',
      'expired',
      'needs_reauth',
      'revocation_pending',
      'disconnected',
      'error'
    )),
  connected_by_user_id uuid not null references auth.users (id) on delete restrict,
  connected_at timestamptz,
  last_validated_at timestamptz,
  disconnected_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint marketplace_connections_external_ref_length check (
    external_account_ref is null
    or pg_catalog.char_length(pg_catalog.btrim(external_account_ref)) between 1 and 200
  ),
  constraint marketplace_connections_display_label_length check (
    display_label is null
    or pg_catalog.char_length(pg_catalog.btrim(display_label)) between 1 and 120
  ),
  constraint marketplace_connections_workspace_id_id_unique unique (workspace_id, id)
);

create unique index marketplace_connections_external_account_unique
  on public.marketplace_connections (workspace_id, marketplace_key, external_account_ref)
  where external_account_ref is not null;

create index marketplace_connections_workspace_status_idx
  on public.marketplace_connections (workspace_id, status, created_at desc);

create trigger marketplace_connections_set_updated_at
before update on public.marketplace_connections
for each row execute function public.set_updated_at();


create table public.seller_products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  title text not null,
  description text,
  sku text,
  brand text,
  gtin text,
  category_name text,
  item_condition text not null default 'new'
    check (item_condition in ('new', 'used', 'refurbished')),
  status text not null default 'draft'
    check (status in ('draft', 'active', 'archived')),
  weight_grams integer,
  length_mm integer,
  width_mm integer,
  height_mm integer,
  created_by_user_id uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint seller_products_title_length check (
    pg_catalog.char_length(pg_catalog.btrim(title)) between 2 and 200
  ),
  constraint seller_products_description_length check (
    description is null or pg_catalog.char_length(description) <= 10000
  ),
  constraint seller_products_sku_length check (
    sku is null or pg_catalog.char_length(pg_catalog.btrim(sku)) between 1 and 100
  ),
  constraint seller_products_brand_length check (
    brand is null or pg_catalog.char_length(pg_catalog.btrim(brand)) between 1 and 120
  ),
  constraint seller_products_gtin_format check (
    gtin is null or gtin ~ '^([0-9]{8}|[0-9]{12,14})$'
  ),
  constraint seller_products_category_length check (
    category_name is null
    or pg_catalog.char_length(pg_catalog.btrim(category_name)) between 1 and 120
  ),
  constraint seller_products_dimensions_nonnegative check (
    (weight_grams is null or weight_grams >= 0)
    and (length_mm is null or length_mm >= 0)
    and (width_mm is null or width_mm >= 0)
    and (height_mm is null or height_mm >= 0)
  ),
  constraint seller_products_workspace_id_id_unique unique (workspace_id, id)
);

create unique index seller_products_workspace_sku_unique
  on public.seller_products (workspace_id, sku)
  where sku is not null;

create index seller_products_workspace_status_updated_idx
  on public.seller_products (workspace_id, status, updated_at desc);

create trigger seller_products_set_updated_at
before update on public.seller_products
for each row execute function public.set_updated_at();


create table public.seller_marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  seller_product_id uuid not null,
  connection_id uuid not null,
  external_product_id text,
  external_listing_id text,
  listing_title_override text,
  listing_description_override text,
  listing_status text not null default 'draft'
    check (listing_status in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')),
  price_amount numeric(14, 2),
  currency_code text,
  available_quantity integer,
  last_synced_at timestamptz,
  last_sync_status text not null default 'not_synced'
    check (last_sync_status in ('not_synced', 'queued', 'succeeded', 'failed')),
  last_sync_error_code text,
  created_by_user_id uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint seller_marketplace_listings_workspace_product_fk
    foreign key (workspace_id, seller_product_id)
    references public.seller_products (workspace_id, id)
    on delete restrict,
  constraint seller_marketplace_listings_workspace_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict,
  constraint seller_marketplace_listings_external_product_id_length check (
    external_product_id is null
    or pg_catalog.char_length(pg_catalog.btrim(external_product_id)) between 1 and 200
  ),
  constraint seller_marketplace_listings_external_listing_id_length check (
    external_listing_id is null
    or pg_catalog.char_length(pg_catalog.btrim(external_listing_id)) between 1 and 200
  ),
  constraint seller_marketplace_listings_title_override_length check (
    listing_title_override is null
    or pg_catalog.char_length(pg_catalog.btrim(listing_title_override)) between 2 and 200
  ),
  constraint seller_marketplace_listings_description_override_length check (
    listing_description_override is null
    or pg_catalog.char_length(listing_description_override) <= 10000
  ),
  constraint seller_marketplace_listings_price_currency_pair check (
    (price_amount is null and currency_code is null)
    or (
      price_amount is not null
      and price_amount >= 0
      and currency_code is not null
      and currency_code ~ '^[A-Z]{3}$'
    )
  ),
  constraint seller_marketplace_listings_quantity_nonnegative check (
    available_quantity is null or available_quantity >= 0
  ),
  constraint seller_marketplace_listings_error_code_length check (
    last_sync_error_code is null
    or pg_catalog.char_length(pg_catalog.btrim(last_sync_error_code)) between 1 and 100
  ),
  constraint seller_marketplace_listings_workspace_id_id_unique unique (workspace_id, id)
);

create unique index seller_marketplace_listings_external_id_unique
  on public.seller_marketplace_listings (connection_id, external_listing_id)
  where external_listing_id is not null;

create index seller_marketplace_listings_workspace_status_updated_idx
  on public.seller_marketplace_listings (workspace_id, listing_status, updated_at desc);

create index seller_marketplace_listings_product_idx
  on public.seller_marketplace_listings (workspace_id, seller_product_id);

create index seller_marketplace_listings_connection_idx
  on public.seller_marketplace_listings (workspace_id, connection_id);

create trigger seller_marketplace_listings_set_updated_at
before update on public.seller_marketplace_listings
for each row execute function public.set_updated_at();


create table public.seller_catalog_sync_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  connection_id uuid not null,
  listing_id uuid,
  event_type text not null
    check (event_type in (
      'listing_imported',
      'listing_updated',
      'listing_status_changed',
      'sync_succeeded',
      'sync_failed'
    )),
  source text not null
    check (source in ('connector_poll', 'webhook', 'manual')),
  idempotency_key text not null,
  provider_event_ref text,
  changed_fields text[] not null default '{}'::text[],
  status_before text,
  status_after text,
  summary text,
  occurred_at timestamptz not null default pg_catalog.now(),
  created_at timestamptz not null default pg_catalog.now(),
  constraint seller_catalog_sync_events_workspace_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_workspace_listing_fk
    foreign key (workspace_id, listing_id)
    references public.seller_marketplace_listings (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_idempotency_key_length check (
    pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 8 and 200
  ),
  constraint seller_catalog_sync_events_provider_ref_length check (
    provider_event_ref is null
    or pg_catalog.char_length(pg_catalog.btrim(provider_event_ref)) between 1 and 200
  ),
  constraint seller_catalog_sync_events_changed_fields_count check (
    pg_catalog.cardinality(changed_fields) <= 50
    and pg_catalog.array_position(changed_fields, null) is null
  ),
  constraint seller_catalog_sync_events_status_before_valid check (
    status_before is null
    or status_before in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_status_after_valid check (
    status_after is null
    or status_after in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_summary_length check (
    summary is null or pg_catalog.char_length(summary) <= 1000
  )
);

create unique index seller_catalog_sync_events_idempotency_unique
  on public.seller_catalog_sync_events (connection_id, idempotency_key);

create index seller_catalog_sync_events_workspace_created_idx
  on public.seller_catalog_sync_events (workspace_id, created_at desc);

create index seller_catalog_sync_events_listing_created_idx
  on public.seller_catalog_sync_events (workspace_id, listing_id, created_at desc);


create or replace function public.reject_seller_catalog_sync_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'seller_catalog_sync_events is append-only';
end;
$$;

create trigger seller_catalog_sync_events_reject_row_mutations
before update or delete on public.seller_catalog_sync_events
for each row execute function public.reject_seller_catalog_sync_event_mutation();

create trigger seller_catalog_sync_events_reject_truncate
before truncate on public.seller_catalog_sync_events
for each statement execute function public.reject_seller_catalog_sync_event_mutation();


alter table public.marketplace_connections enable row level security;
alter table public.seller_products enable row level security;
alter table public.seller_marketplace_listings enable row level security;
alter table public.seller_catalog_sync_events enable row level security;

create policy marketplace_connections_select_active_workspace_member
  on public.marketplace_connections
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = marketplace_connections.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_products_select_active_workspace_member
  on public.seller_products
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_products.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_marketplace_listings_select_active_workspace_member
  on public.seller_marketplace_listings
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_marketplace_listings.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_catalog_sync_events_select_active_workspace_member
  on public.seller_catalog_sync_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_catalog_sync_events.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );


revoke all on table public.marketplace_connections from anon, authenticated, public, service_role;
revoke all on table public.seller_products from anon, authenticated, public, service_role;
revoke all on table public.seller_marketplace_listings from anon, authenticated, public, service_role;
revoke all on table public.seller_catalog_sync_events from anon, authenticated, public, service_role;

grant usage on schema public to authenticated, service_role;

-- Browser access is read-only. All writes must pass through server-side
-- authorization and a narrowly scoped privileged backend operation.
grant select on table public.marketplace_connections to authenticated;
grant select on table public.seller_products to authenticated;
grant select on table public.seller_marketplace_listings to authenticated;
grant select on table public.seller_catalog_sync_events to authenticated;

grant select, insert, update on table public.marketplace_connections to service_role;
grant select, insert, update on table public.seller_products to service_role;
grant select, insert, update on table public.seller_marketplace_listings to service_role;
grant select, insert on table public.seller_catalog_sync_events to service_role;

revoke all on function public.reject_seller_catalog_sync_event_mutation() from public, anon, authenticated, service_role;

comment on table public.marketplace_connections is
  'Safe metadata for a marketplace account connection. OAuth credentials and tokens are deliberately stored elsewhere and are not part of this table.';
comment on table public.seller_products is
  'Workspace-owned canonical Seller product data. Price and available stock are marketplace-listing attributes, not canonical product fields.';
comment on table public.seller_marketplace_listings is
  'A marketplace-specific offer/listing linked by composite workspace foreign keys to one canonical Seller product and one connection.';
comment on table public.seller_catalog_sync_events is
  'Append-only application history for connector imports and listing synchronization. Raw provider payloads and credentials must never be stored here.';
comment on function public.reject_seller_catalog_sync_event_mutation() is
  'Rejects UPDATE, DELETE and TRUNCATE for Seller catalog synchronization history.';

    )
  ),
  constraint seller_marketplace_listings_quantity_nonnegative check (
    available_quantity is null or available_quantity >= 0
  ),
  constraint seller_marketplace_listings_error_code_length check (
    last_sync_error_code is null
    or pg_catalog.char_length(pg_catalog.btrim(last_sync_error_code)) between 1 and 100
  ),
  constraint seller_marketplace_listings_workspace_id_id_unique unique (workspace_id, id)
);

create unique index seller_marketplace_listings_external_id_unique
  on public.seller_marketplace_listings (connection_id, external_listing_id)
  where external_listing_id is not null;

create index seller_marketplace_listings_workspace_status_updated_idx
  on public.seller_marketplace_listings (workspace_id, listing_status, updated_at desc);

create index seller_marketplace_listings_product_idx
  on public.seller_marketplace_listings (workspace_id, seller_product_id);

create index seller_marketplace_listings_connection_idx
  on public.seller_marketplace_listings (workspace_id, connection_id);

create trigger seller_marketplace_listings_set_updated_at
before update on public.seller_marketplace_listings
for each row execute function public.set_updated_at();


create table public.seller_catalog_sync_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  connection_id uuid not null,
  listing_id uuid,
  event_type text not null
    check (event_type in (
      'listing_imported',
      'listing_updated',
      'listing_status_changed',
      'sync_succeeded',
      'sync_failed'
    )),
  source text not null
    check (source in ('connector_poll', 'webhook', 'manual')),
  idempotency_key text not null,
  provider_event_ref text,
  changed_fields text[] not null default '{}'::text[],
  status_before text,
  status_after text,
  summary text,
  occurred_at timestamptz not null default pg_catalog.now(),
  created_at timestamptz not null default pg_catalog.now(),
  constraint seller_catalog_sync_events_workspace_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_workspace_listing_fk
    foreign key (workspace_id, listing_id)
    references public.seller_marketplace_listings (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_idempotency_key_length check (
    pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 8 and 200
  ),
  constraint seller_catalog_sync_events_provider_ref_length check (
    provider_event_ref is null
    or pg_catalog.char_length(pg_catalog.btrim(provider_event_ref)) between 1 and 200
  ),
  constraint seller_catalog_sync_events_changed_fields_count check (
    pg_catalog.cardinality(changed_fields) <= 50
    and pg_catalog.array_position(changed_fields, null) is null
  ),
  constraint seller_catalog_sync_events_status_before_valid check (
    status_before is null
    or status_before in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_status_after_valid check (
    status_after is null
    or status_after in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_summary_length check (
    summary is null or pg_catalog.char_length(summary) <= 1000
  )
);

create unique index seller_catalog_sync_events_idempotency_unique
  on public.seller_catalog_sync_events (connection_id, idempotency_key);

create index seller_catalog_sync_events_workspace_created_idx
  on public.seller_catalog_sync_events (workspace_id, created_at desc);

create index seller_catalog_sync_events_listing_created_idx
  on public.seller_catalog_sync_events (workspace_id, listing_id, created_at desc);


create or replace function public.reject_seller_catalog_sync_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'seller_catalog_sync_events is append-only';
end;
$$;

create trigger seller_catalog_sync_events_reject_row_mutations
before update or delete on public.seller_catalog_sync_events
for each row execute function public.reject_seller_catalog_sync_event_mutation();

create trigger seller_catalog_sync_events_reject_truncate
before truncate on public.seller_catalog_sync_events
for each statement execute function public.reject_seller_catalog_sync_event_mutation();


alter table public.marketplace_connections enable row level security;
alter table public.seller_products enable row level security;
alter table public.seller_marketplace_listings enable row level security;
alter table public.seller_catalog_sync_events enable row level security;

create policy marketplace_connections_select_active_workspace_member
  on public.marketplace_connections
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = marketplace_connections.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_products_select_active_workspace_member
  on public.seller_products
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_products.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_marketplace_listings_select_active_workspace_member
  on public.seller_marketplace_listings
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_marketplace_listings.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_catalog_sync_events_select_active_workspace_member
  on public.seller_catalog_sync_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_catalog_sync_events.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );


revoke all on table public.marketplace_connections from anon, authenticated, public, service_role;
revoke all on table public.seller_products from anon, authenticated, public, service_role;
revoke all on table public.seller_marketplace_listings from anon, authenticated, public, service_role;
revoke all on table public.seller_catalog_sync_events from anon, authenticated, public, service_role;

grant usage on schema public to authenticated, service_role;

-- Browser access is read-only. All writes must pass through server-side
-- authorization and a narrowly scoped privileged backend operation.
grant select on table public.marketplace_connections to authenticated;
grant select on table public.seller_products to authenticated;
grant select on table public.seller_marketplace_listings to authenticated;
grant select on table public.seller_catalog_sync_events to authenticated;

grant select, insert, update on table public.marketplace_connections to service_role;
grant select, insert, update on table public.seller_products to service_role;
grant select, insert, update on table public.seller_marketplace_listings to service_role;
grant select, insert on table public.seller_catalog_sync_events to service_role;

revoke all on function public.reject_seller_catalog_sync_event_mutation() from public, anon, authenticated, service_role;

comment on table public.marketplace_connections is
  'Safe metadata for a marketplace account connection. OAuth credentials and tokens are deliberately stored elsewhere and are not part of this table.';
comment on table public.seller_products is
  'Workspace-owned canonical Seller product data. Price and available stock are marketplace-listing attributes, not canonical product fields.';
comment on table public.seller_marketplace_listings is
  'A marketplace-specific offer/listing linked by composite workspace foreign keys to one canonical Seller product and one connection.';
comment on table public.seller_catalog_sync_events is
  'Append-only application history for connector imports and listing synchronization. Raw provider payloads and credentials must never be stored here.';
comment on function public.reject_seller_catalog_sync_event_mutation() is
  'Rejects UPDATE, DELETE and TRUNCATE for Seller catalog synchronization history.';

    )
  ),
  constraint seller_marketplace_listings_quantity_nonnegative check (
    available_quantity is null or available_quantity >= 0
  ),
  constraint seller_marketplace_listings_error_code_length check (
    last_sync_error_code is null
    or pg_catalog.char_length(pg_catalog.btrim(last_sync_error_code)) between 1 and 100
  ),
  constraint seller_marketplace_listings_workspace_id_id_unique unique (workspace_id, id)
);

create unique index seller_marketplace_listings_external_id_unique
  on public.seller_marketplace_listings (connection_id, external_listing_id)
  where external_listing_id is not null;

create index seller_marketplace_listings_workspace_status_updated_idx
  on public.seller_marketplace_listings (workspace_id, listing_status, updated_at desc);

create index seller_marketplace_listings_product_idx
  on public.seller_marketplace_listings (workspace_id, seller_product_id);

create index seller_marketplace_listings_connection_idx
  on public.seller_marketplace_listings (workspace_id, connection_id);

create trigger seller_marketplace_listings_set_updated_at
before update on public.seller_marketplace_listings
for each row execute function public.set_updated_at();


create table public.seller_catalog_sync_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  connection_id uuid not null,
  listing_id uuid,
  event_type text not null
    check (event_type in (
      'listing_imported',
      'listing_updated',
      'listing_status_changed',
      'sync_succeeded',
      'sync_failed'
    )),
  source text not null
    check (source in ('connector_poll', 'webhook', 'manual')),
  idempotency_key text not null,
  provider_event_ref text,
  changed_fields text[] not null default '{}'::text[],
  status_before text,
  status_after text,
  summary text,
  occurred_at timestamptz not null default pg_catalog.now(),
  created_at timestamptz not null default pg_catalog.now(),
  constraint seller_catalog_sync_events_workspace_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_workspace_listing_fk
    foreign key (workspace_id, listing_id)
    references public.seller_marketplace_listings (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_idempotency_key_length check (
    pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 8 and 200
  ),
  constraint seller_catalog_sync_events_provider_ref_length check (
    provider_event_ref is null
    or pg_catalog.char_length(pg_catalog.btrim(provider_event_ref)) between 1 and 200
  ),
  constraint seller_catalog_sync_events_changed_fields_count check (
    pg_catalog.cardinality(changed_fields) <= 50
    and pg_catalog.array_position(changed_fields, null) is null
  ),
  constraint seller_catalog_sync_events_status_before_valid check (
    status_before is null
    or status_before in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_status_after_valid check (
    status_after is null
    or status_after in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_summary_length check (
    summary is null or pg_catalog.char_length(summary) <= 1000
  )
);

create unique index seller_catalog_sync_events_idempotency_unique
  on public.seller_catalog_sync_events (connection_id, idempotency_key);

create index seller_catalog_sync_events_workspace_created_idx
  on public.seller_catalog_sync_events (workspace_id, created_at desc);

create index seller_catalog_sync_events_listing_created_idx
  on public.seller_catalog_sync_events (workspace_id, listing_id, created_at desc);


create or replace function public.reject_seller_catalog_sync_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'seller_catalog_sync_events is append-only';
end;
$$;

create trigger seller_catalog_sync_events_reject_row_mutations
before update or delete on public.seller_catalog_sync_events
for each row execute function public.reject_seller_catalog_sync_event_mutation();

create trigger seller_catalog_sync_events_reject_truncate
before truncate on public.seller_catalog_sync_events
for each statement execute function public.reject_seller_catalog_sync_event_mutation();


alter table public.marketplace_connections enable row level security;
alter table public.seller_products enable row level security;
alter table public.seller_marketplace_listings enable row level security;
alter table public.seller_catalog_sync_events enable row level security;

create policy marketplace_connections_select_active_workspace_member
  on public.marketplace_connections
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = marketplace_connections.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_products_select_active_workspace_member
  on public.seller_products
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_products.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_marketplace_listings_select_active_workspace_member
  on public.seller_marketplace_listings
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_marketplace_listings.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_catalog_sync_events_select_active_workspace_member
  on public.seller_catalog_sync_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_catalog_sync_events.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );


revoke all on table public.marketplace_connections from anon, authenticated, public, service_role;
revoke all on table public.seller_products from anon, authenticated, public, service_role;
revoke all on table public.seller_marketplace_listings from anon, authenticated, public, service_role;
revoke all on table public.seller_catalog_sync_events from anon, authenticated, public, service_role;

grant usage on schema public to authenticated, service_role;

-- Browser access is read-only. All writes must pass through server-side
-- authorization and a narrowly scoped privileged backend operation.
grant select on table public.marketplace_connections to authenticated;
grant select on table public.seller_products to authenticated;
grant select on table public.seller_marketplace_listings to authenticated;
grant select on table public.seller_catalog_sync_events to authenticated;

grant select, insert, update on table public.marketplace_connections to service_role;
grant select, insert, update on table public.seller_products to service_role;
grant select, insert, update on table public.seller_marketplace_listings to service_role;
grant select, insert on table public.seller_catalog_sync_events to service_role;

revoke all on function public.reject_seller_catalog_sync_event_mutation() from public, anon, authenticated, service_role;

comment on table public.marketplace_connections is
  'Safe metadata for a marketplace account connection. OAuth credentials and tokens are deliberately stored elsewhere and are not part of this table.';
comment on table public.seller_products is
  'Workspace-owned canonical Seller product data. Price and available stock are marketplace-listing attributes, not canonical product fields.';
comment on table public.seller_marketplace_listings is
  'A marketplace-specific offer/listing linked by composite workspace foreign keys to one canonical Seller product and one connection.';
comment on table public.seller_catalog_sync_events is
  'Append-only application history for connector imports and listing synchronization. Raw provider payloads and credentials must never be stored here.';
comment on function public.reject_seller_catalog_sync_event_mutation() is
  'Rejects UPDATE, DELETE and TRUNCATE for Seller catalog synchronization history.';

    )
  ),
  constraint seller_marketplace_listings_quantity_nonnegative check (
    available_quantity is null or available_quantity >= 0
  ),
  constraint seller_marketplace_listings_error_code_length check (
    last_sync_error_code is null
    or pg_catalog.char_length(pg_catalog.btrim(last_sync_error_code)) between 1 and 100
  ),
  constraint seller_marketplace_listings_workspace_id_id_unique unique (workspace_id, id)
);

create unique index seller_marketplace_listings_external_id_unique
  on public.seller_marketplace_listings (connection_id, external_listing_id)
  where external_listing_id is not null;

create index seller_marketplace_listings_workspace_status_updated_idx
  on public.seller_marketplace_listings (workspace_id, listing_status, updated_at desc);

create index seller_marketplace_listings_product_idx
  on public.seller_marketplace_listings (workspace_id, seller_product_id);

create index seller_marketplace_listings_connection_idx
  on public.seller_marketplace_listings (workspace_id, connection_id);

create trigger seller_marketplace_listings_set_updated_at
before update on public.seller_marketplace_listings
for each row execute function public.set_updated_at();


create table public.seller_catalog_sync_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  connection_id uuid not null,
  listing_id uuid,
  event_type text not null
    check (event_type in (
      'listing_imported',
      'listing_updated',
      'listing_status_changed',
      'sync_succeeded',
      'sync_failed'
    )),
  source text not null
    check (source in ('connector_poll', 'webhook', 'manual')),
  idempotency_key text not null,
  provider_event_ref text,
  changed_fields text[] not null default '{}'::text[],
  status_before text,
  status_after text,
  summary text,
  occurred_at timestamptz not null default pg_catalog.now(),
  created_at timestamptz not null default pg_catalog.now(),
  constraint seller_catalog_sync_events_workspace_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_workspace_listing_fk
    foreign key (workspace_id, listing_id)
    references public.seller_marketplace_listings (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_idempotency_key_length check (
    pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 8 and 200
  ),
  constraint seller_catalog_sync_events_provider_ref_length check (
    provider_event_ref is null
    or pg_catalog.char_length(pg_catalog.btrim(provider_event_ref)) between 1 and 200
  ),
  constraint seller_catalog_sync_events_changed_fields_count check (
    pg_catalog.cardinality(changed_fields) <= 50
    and pg_catalog.array_position(changed_fields, null) is null
  ),
  constraint seller_catalog_sync_events_status_before_valid check (
    status_before is null
    or status_before in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_status_after_valid check (
    status_after is null
    or status_after in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_summary_length check (
    summary is null or pg_catalog.char_length(summary) <= 1000
  )
);

create unique index seller_catalog_sync_events_idempotency_unique
  on public.seller_catalog_sync_events (connection_id, idempotency_key);

create index seller_catalog_sync_events_workspace_created_idx
  on public.seller_catalog_sync_events (workspace_id, created_at desc);

create index seller_catalog_sync_events_listing_created_idx
  on public.seller_catalog_sync_events (workspace_id, listing_id, created_at desc);


create or replace function public.reject_seller_catalog_sync_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'seller_catalog_sync_events is append-only';
end;
$$;

create trigger seller_catalog_sync_events_reject_row_mutations
before update or delete on public.seller_catalog_sync_events
for each row execute function public.reject_seller_catalog_sync_event_mutation();

create trigger seller_catalog_sync_events_reject_truncate
before truncate on public.seller_catalog_sync_events
for each statement execute function public.reject_seller_catalog_sync_event_mutation();


alter table public.marketplace_connections enable row level security;
alter table public.seller_products enable row level security;
alter table public.seller_marketplace_listings enable row level security;
alter table public.seller_catalog_sync_events enable row level security;

create policy marketplace_connections_select_active_workspace_member
  on public.marketplace_connections
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = marketplace_connections.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_products_select_active_workspace_member
  on public.seller_products
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_products.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_marketplace_listings_select_active_workspace_member
  on public.seller_marketplace_listings
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_marketplace_listings.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_catalog_sync_events_select_active_workspace_member
  on public.seller_catalog_sync_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_catalog_sync_events.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );


revoke all on table public.marketplace_connections from anon, authenticated, public, service_role;
revoke all on table public.seller_products from anon, authenticated, public, service_role;
revoke all on table public.seller_marketplace_listings from anon, authenticated, public, service_role;
revoke all on table public.seller_catalog_sync_events from anon, authenticated, public, service_role;

grant usage on schema public to authenticated, service_role;

-- Browser access is read-only. All writes must pass through server-side
-- authorization and a narrowly scoped privileged backend operation.
grant select on table public.marketplace_connections to authenticated;
grant select on table public.seller_products to authenticated;
grant select on table public.seller_marketplace_listings to authenticated;
grant select on table public.seller_catalog_sync_events to authenticated;

grant select, insert, update on table public.marketplace_connections to service_role;
grant select, insert, update on table public.seller_products to service_role;
grant select, insert, update on table public.seller_marketplace_listings to service_role;
grant select, insert on table public.seller_catalog_sync_events to service_role;

revoke all on function public.reject_seller_catalog_sync_event_mutation() from public, anon, authenticated, service_role;

comment on table public.marketplace_connections is
  'Safe metadata for a marketplace account connection. OAuth credentials and tokens are deliberately stored elsewhere and are not part of this table.';
comment on table public.seller_products is
  'Workspace-owned canonical Seller product data. Price and available stock are marketplace-listing attributes, not canonical product fields.';
comment on table public.seller_marketplace_listings is
  'A marketplace-specific offer/listing linked by composite workspace foreign keys to one canonical Seller product and one connection.';
comment on table public.seller_catalog_sync_events is
  'Append-only application history for connector imports and listing synchronization. Raw provider payloads and credentials must never be stored here.';
comment on function public.reject_seller_catalog_sync_event_mutation() is
  'Rejects UPDATE, DELETE and TRUNCATE for Seller catalog synchronization history.';

    )
  ),
  constraint seller_marketplace_listings_quantity_nonnegative check (
    available_quantity is null or available_quantity >= 0
  ),
  constraint seller_marketplace_listings_error_code_length check (
    last_sync_error_code is null
    or pg_catalog.char_length(pg_catalog.btrim(last_sync_error_code)) between 1 and 100
  ),
  constraint seller_marketplace_listings_workspace_id_id_unique unique (workspace_id, id)
);

create unique index seller_marketplace_listings_external_id_unique
  on public.seller_marketplace_listings (connection_id, external_listing_id)
  where external_listing_id is not null;

create index seller_marketplace_listings_workspace_status_updated_idx
  on public.seller_marketplace_listings (workspace_id, listing_status, updated_at desc);

create index seller_marketplace_listings_product_idx
  on public.seller_marketplace_listings (workspace_id, seller_product_id);

create index seller_marketplace_listings_connection_idx
  on public.seller_marketplace_listings (workspace_id, connection_id);

create trigger seller_marketplace_listings_set_updated_at
before update on public.seller_marketplace_listings
for each row execute function public.set_updated_at();


create table public.seller_catalog_sync_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  connection_id uuid not null,
  listing_id uuid,
  event_type text not null
    check (event_type in (
      'listing_imported',
      'listing_updated',
      'listing_status_changed',
      'sync_succeeded',
      'sync_failed'
    )),
  source text not null
    check (source in ('connector_poll', 'webhook', 'manual')),
  idempotency_key text not null,
  provider_event_ref text,
  changed_fields text[] not null default '{}'::text[],
  status_before text,
  status_after text,
  summary text,
  occurred_at timestamptz not null default pg_catalog.now(),
  created_at timestamptz not null default pg_catalog.now(),
  constraint seller_catalog_sync_events_workspace_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_workspace_listing_fk
    foreign key (workspace_id, listing_id)
    references public.seller_marketplace_listings (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_idempotency_key_length check (
    pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 8 and 200
  ),
  constraint seller_catalog_sync_events_provider_ref_length check (
    provider_event_ref is null
    or pg_catalog.char_length(pg_catalog.btrim(provider_event_ref)) between 1 and 200
  ),
  constraint seller_catalog_sync_events_changed_fields_count check (
    pg_catalog.cardinality(changed_fields) <= 50
    and pg_catalog.array_position(changed_fields, null) is null
  ),
  constraint seller_catalog_sync_events_status_before_valid check (
    status_before is null
    or status_before in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_status_after_valid check (
    status_after is null
    or status_after in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_summary_length check (
    summary is null or pg_catalog.char_length(summary) <= 1000
  )
);

create unique index seller_catalog_sync_events_idempotency_unique
  on public.seller_catalog_sync_events (connection_id, idempotency_key);

create index seller_catalog_sync_events_workspace_created_idx
  on public.seller_catalog_sync_events (workspace_id, created_at desc);

create index seller_catalog_sync_events_listing_created_idx
  on public.seller_catalog_sync_events (workspace_id, listing_id, created_at desc);


create or replace function public.reject_seller_catalog_sync_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'seller_catalog_sync_events is append-only';
end;
$$;

create trigger seller_catalog_sync_events_reject_row_mutations
before update or delete on public.seller_catalog_sync_events
for each row execute function public.reject_seller_catalog_sync_event_mutation();

create trigger seller_catalog_sync_events_reject_truncate
before truncate on public.seller_catalog_sync_events
for each statement execute function public.reject_seller_catalog_sync_event_mutation();


alter table public.marketplace_connections enable row level security;
alter table public.seller_products enable row level security;
alter table public.seller_marketplace_listings enable row level security;
alter table public.seller_catalog_sync_events enable row level security;

create policy marketplace_connections_select_active_workspace_member
  on public.marketplace_connections
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = marketplace_connections.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_products_select_active_workspace_member
  on public.seller_products
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_products.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_marketplace_listings_select_active_workspace_member
  on public.seller_marketplace_listings
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_marketplace_listings.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_catalog_sync_events_select_active_workspace_member
  on public.seller_catalog_sync_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_catalog_sync_events.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );


revoke all on table public.marketplace_connections from anon, authenticated, public, service_role;
revoke all on table public.seller_products from anon, authenticated, public, service_role;
revoke all on table public.seller_marketplace_listings from anon, authenticated, public, service_role;
revoke all on table public.seller_catalog_sync_events from anon, authenticated, public, service_role;

grant usage on schema public to authenticated, service_role;

-- Browser access is read-only. All writes must pass through server-side
-- authorization and a narrowly scoped privileged backend operation.
grant select on table public.marketplace_connections to authenticated;
grant select on table public.seller_products to authenticated;
grant select on table public.seller_marketplace_listings to authenticated;
grant select on table public.seller_catalog_sync_events to authenticated;

grant select, insert, update on table public.marketplace_connections to service_role;
grant select, insert, update on table public.seller_products to service_role;
grant select, insert, update on table public.seller_marketplace_listings to service_role;
grant select, insert on table public.seller_catalog_sync_events to service_role;

revoke all on function public.reject_seller_catalog_sync_event_mutation() from public, anon, authenticated, service_role;

comment on table public.marketplace_connections is
  'Safe metadata for a marketplace account connection. OAuth credentials and tokens are deliberately stored elsewhere and are not part of this table.';
comment on table public.seller_products is
  'Workspace-owned canonical Seller product data. Price and available stock are marketplace-listing attributes, not canonical product fields.';
comment on table public.seller_marketplace_listings is
  'A marketplace-specific offer/listing linked by composite workspace foreign keys to one canonical Seller product and one connection.';
comment on table public.seller_catalog_sync_events is
  'Append-only application history for connector imports and listing synchronization. Raw provider payloads and credentials must never be stored here.';
comment on function public.reject_seller_catalog_sync_event_mutation() is
  'Rejects UPDATE, DELETE and TRUNCATE for Seller catalog synchronization history.';

    )
  ),
  constraint seller_marketplace_listings_quantity_nonnegative check (
    available_quantity is null or available_quantity >= 0
  ),
  constraint seller_marketplace_listings_error_code_length check (
    last_sync_error_code is null
    or pg_catalog.char_length(pg_catalog.btrim(last_sync_error_code)) between 1 and 100
  ),
  constraint seller_marketplace_listings_workspace_id_id_unique unique (workspace_id, id)
);

create unique index seller_marketplace_listings_external_id_unique
  on public.seller_marketplace_listings (connection_id, external_listing_id)
  where external_listing_id is not null;

create index seller_marketplace_listings_workspace_status_updated_idx
  on public.seller_marketplace_listings (workspace_id, listing_status, updated_at desc);

create index seller_marketplace_listings_product_idx
  on public.seller_marketplace_listings (workspace_id, seller_product_id);

create index seller_marketplace_listings_connection_idx
  on public.seller_marketplace_listings (workspace_id, connection_id);

create trigger seller_marketplace_listings_set_updated_at
before update on public.seller_marketplace_listings
for each row execute function public.set_updated_at();


create table public.seller_catalog_sync_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  connection_id uuid not null,
  listing_id uuid,
  event_type text not null
    check (event_type in (
      'listing_imported',
      'listing_updated',
      'listing_status_changed',
      'sync_succeeded',
      'sync_failed'
    )),
  source text not null
    check (source in ('connector_poll', 'webhook', 'manual')),
  idempotency_key text not null,
  provider_event_ref text,
  changed_fields text[] not null default '{}'::text[],
  status_before text,
  status_after text,
  summary text,
  occurred_at timestamptz not null default pg_catalog.now(),
  created_at timestamptz not null default pg_catalog.now(),
  constraint seller_catalog_sync_events_workspace_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_workspace_listing_fk
    foreign key (workspace_id, listing_id)
    references public.seller_marketplace_listings (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_idempotency_key_length check (
    pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 8 and 200
  ),
  constraint seller_catalog_sync_events_provider_ref_length check (
    provider_event_ref is null
    or pg_catalog.char_length(pg_catalog.btrim(provider_event_ref)) between 1 and 200
  ),
  constraint seller_catalog_sync_events_changed_fields_count check (
    pg_catalog.cardinality(changed_fields) <= 50
    and pg_catalog.array_position(changed_fields, null) is null
  ),
  constraint seller_catalog_sync_events_status_before_valid check (
    status_before is null
    or status_before in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_status_after_valid check (
    status_after is null
    or status_after in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_summary_length check (
    summary is null or pg_catalog.char_length(summary) <= 1000
  )
);

create unique index seller_catalog_sync_events_idempotency_unique
  on public.seller_catalog_sync_events (connection_id, idempotency_key);

create index seller_catalog_sync_events_workspace_created_idx
  on public.seller_catalog_sync_events (workspace_id, created_at desc);

create index seller_catalog_sync_events_listing_created_idx
  on public.seller_catalog_sync_events (workspace_id, listing_id, created_at desc);


create or replace function public.reject_seller_catalog_sync_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'seller_catalog_sync_events is append-only';
end;
$$;

create trigger seller_catalog_sync_events_reject_row_mutations
before update or delete on public.seller_catalog_sync_events
for each row execute function public.reject_seller_catalog_sync_event_mutation();

create trigger seller_catalog_sync_events_reject_truncate
before truncate on public.seller_catalog_sync_events
for each statement execute function public.reject_seller_catalog_sync_event_mutation();


alter table public.marketplace_connections enable row level security;
alter table public.seller_products enable row level security;
alter table public.seller_marketplace_listings enable row level security;
alter table public.seller_catalog_sync_events enable row level security;

create policy marketplace_connections_select_active_workspace_member
  on public.marketplace_connections
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = marketplace_connections.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_products_select_active_workspace_member
  on public.seller_products
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_products.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_marketplace_listings_select_active_workspace_member
  on public.seller_marketplace_listings
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_marketplace_listings.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_catalog_sync_events_select_active_workspace_member
  on public.seller_catalog_sync_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_catalog_sync_events.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );


revoke all on table public.marketplace_connections from anon, authenticated, public, service_role;
revoke all on table public.seller_products from anon, authenticated, public, service_role;
revoke all on table public.seller_marketplace_listings from anon, authenticated, public, service_role;
revoke all on table public.seller_catalog_sync_events from anon, authenticated, public, service_role;

grant usage on schema public to authenticated, service_role;

-- Browser access is read-only. All writes must pass through server-side
-- authorization and a narrowly scoped privileged backend operation.
grant select on table public.marketplace_connections to authenticated;
grant select on table public.seller_products to authenticated;
grant select on table public.seller_marketplace_listings to authenticated;
grant select on table public.seller_catalog_sync_events to authenticated;

grant select, insert, update on table public.marketplace_connections to service_role;
grant select, insert, update on table public.seller_products to service_role;
grant select, insert, update on table public.seller_marketplace_listings to service_role;
grant select, insert on table public.seller_catalog_sync_events to service_role;

revoke all on function public.reject_seller_catalog_sync_event_mutation() from public, anon, authenticated, service_role;

comment on table public.marketplace_connections is
  'Safe metadata for a marketplace account connection. OAuth credentials and tokens are deliberately stored elsewhere and are not part of this table.';
comment on table public.seller_products is
  'Workspace-owned canonical Seller product data. Price and available stock are marketplace-listing attributes, not canonical product fields.';
comment on table public.seller_marketplace_listings is
  'A marketplace-specific offer/listing linked by composite workspace foreign keys to one canonical Seller product and one connection.';
comment on table public.seller_catalog_sync_events is
  'Append-only application history for connector imports and listing synchronization. Raw provider payloads and credentials must never be stored here.';
comment on function public.reject_seller_catalog_sync_event_mutation() is
  'Rejects UPDATE, DELETE and TRUNCATE for Seller catalog synchronization history.';

    )
  ),
  constraint seller_marketplace_listings_quantity_nonnegative check (
    available_quantity is null or available_quantity >= 0
  ),
  constraint seller_marketplace_listings_error_code_length check (
    last_sync_error_code is null
    or pg_catalog.char_length(pg_catalog.btrim(last_sync_error_code)) between 1 and 100
  ),
  constraint seller_marketplace_listings_workspace_id_id_unique unique (workspace_id, id)
);

create unique index seller_marketplace_listings_external_id_unique
  on public.seller_marketplace_listings (connection_id, external_listing_id)
  where external_listing_id is not null;

create index seller_marketplace_listings_workspace_status_updated_idx
  on public.seller_marketplace_listings (workspace_id, listing_status, updated_at desc);

create index seller_marketplace_listings_product_idx
  on public.seller_marketplace_listings (workspace_id, seller_product_id);

create index seller_marketplace_listings_connection_idx
  on public.seller_marketplace_listings (workspace_id, connection_id);

create trigger seller_marketplace_listings_set_updated_at
before update on public.seller_marketplace_listings
for each row execute function public.set_updated_at();


create table public.seller_catalog_sync_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  connection_id uuid not null,
  listing_id uuid,
  event_type text not null
    check (event_type in (
      'listing_imported',
      'listing_updated',
      'listing_status_changed',
      'sync_succeeded',
      'sync_failed'
    )),
  source text not null
    check (source in ('connector_poll', 'webhook', 'manual')),
  idempotency_key text not null,
  provider_event_ref text,
  changed_fields text[] not null default '{}'::text[],
  status_before text,
  status_after text,
  summary text,
  occurred_at timestamptz not null default pg_catalog.now(),
  created_at timestamptz not null default pg_catalog.now(),
  constraint seller_catalog_sync_events_workspace_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_workspace_listing_fk
    foreign key (workspace_id, listing_id)
    references public.seller_marketplace_listings (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_idempotency_key_length check (
    pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 8 and 200
  ),
  constraint seller_catalog_sync_events_provider_ref_length check (
    provider_event_ref is null
    or pg_catalog.char_length(pg_catalog.btrim(provider_event_ref)) between 1 and 200
  ),
  constraint seller_catalog_sync_events_changed_fields_count check (
    pg_catalog.cardinality(changed_fields) <= 50
    and pg_catalog.array_position(changed_fields, null) is null
  ),
  constraint seller_catalog_sync_events_status_before_valid check (
    status_before is null
    or status_before in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_status_after_valid check (
    status_after is null
    or status_after in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_summary_length check (
    summary is null or pg_catalog.char_length(summary) <= 1000
  )
);

create unique index seller_catalog_sync_events_idempotency_unique
  on public.seller_catalog_sync_events (connection_id, idempotency_key);

create index seller_catalog_sync_events_workspace_created_idx
  on public.seller_catalog_sync_events (workspace_id, created_at desc);

create index seller_catalog_sync_events_listing_created_idx
  on public.seller_catalog_sync_events (workspace_id, listing_id, created_at desc);


create or replace function public.reject_seller_catalog_sync_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'seller_catalog_sync_events is append-only';
end;
$$;

create trigger seller_catalog_sync_events_reject_row_mutations
before update or delete on public.seller_catalog_sync_events
for each row execute function public.reject_seller_catalog_sync_event_mutation();

create trigger seller_catalog_sync_events_reject_truncate
before truncate on public.seller_catalog_sync_events
for each statement execute function public.reject_seller_catalog_sync_event_mutation();


alter table public.marketplace_connections enable row level security;
alter table public.seller_products enable row level security;
alter table public.seller_marketplace_listings enable row level security;
alter table public.seller_catalog_sync_events enable row level security;

create policy marketplace_connections_select_active_workspace_member
  on public.marketplace_connections
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = marketplace_connections.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_products_select_active_workspace_member
  on public.seller_products
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_products.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_marketplace_listings_select_active_workspace_member
  on public.seller_marketplace_listings
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_marketplace_listings.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_catalog_sync_events_select_active_workspace_member
  on public.seller_catalog_sync_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_catalog_sync_events.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );


revoke all on table public.marketplace_connections from anon, authenticated, public, service_role;
revoke all on table public.seller_products from anon, authenticated, public, service_role;
revoke all on table public.seller_marketplace_listings from anon, authenticated, public, service_role;
revoke all on table public.seller_catalog_sync_events from anon, authenticated, public, service_role;

grant usage on schema public to authenticated, service_role;

-- Browser access is read-only. All writes must pass through server-side
-- authorization and a narrowly scoped privileged backend operation.
grant select on table public.marketplace_connections to authenticated;
grant select on table public.seller_products to authenticated;
grant select on table public.seller_marketplace_listings to authenticated;
grant select on table public.seller_catalog_sync_events to authenticated;

grant select, insert, update on table public.marketplace_connections to service_role;
grant select, insert, update on table public.seller_products to service_role;
grant select, insert, update on table public.seller_marketplace_listings to service_role;
grant select, insert on table public.seller_catalog_sync_events to service_role;

revoke all on function public.reject_seller_catalog_sync_event_mutation() from public, anon, authenticated, service_role;

comment on table public.marketplace_connections is
  'Safe metadata for a marketplace account connection. OAuth credentials and tokens are deliberately stored elsewhere and are not part of this table.';
comment on table public.seller_products is
  'Workspace-owned canonical Seller product data. Price and available stock are marketplace-listing attributes, not canonical product fields.';
comment on table public.seller_marketplace_listings is
  'A marketplace-specific offer/listing linked by composite workspace foreign keys to one canonical Seller product and one connection.';
comment on table public.seller_catalog_sync_events is
  'Append-only application history for connector imports and listing synchronization. Raw provider payloads and credentials must never be stored here.';
comment on function public.reject_seller_catalog_sync_event_mutation() is
  'Rejects UPDATE, DELETE and TRUNCATE for Seller catalog synchronization history.';

    )
  ),
  constraint seller_marketplace_listings_quantity_nonnegative check (
    available_quantity is null or available_quantity >= 0
  ),
  constraint seller_marketplace_listings_error_code_length check (
    last_sync_error_code is null
    or pg_catalog.char_length(pg_catalog.btrim(last_sync_error_code)) between 1 and 100
  ),
  constraint seller_marketplace_listings_workspace_id_id_unique unique (workspace_id, id)
);

create unique index seller_marketplace_listings_external_id_unique
  on public.seller_marketplace_listings (connection_id, external_listing_id)
  where external_listing_id is not null;

create index seller_marketplace_listings_workspace_status_updated_idx
  on public.seller_marketplace_listings (workspace_id, listing_status, updated_at desc);

create index seller_marketplace_listings_product_idx
  on public.seller_marketplace_listings (workspace_id, seller_product_id);

create index seller_marketplace_listings_connection_idx
  on public.seller_marketplace_listings (workspace_id, connection_id);

create trigger seller_marketplace_listings_set_updated_at
before update on public.seller_marketplace_listings
for each row execute function public.set_updated_at();


create table public.seller_catalog_sync_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  connection_id uuid not null,
  listing_id uuid,
  event_type text not null
    check (event_type in (
      'listing_imported',
      'listing_updated',
      'listing_status_changed',
      'sync_succeeded',
      'sync_failed'
    )),
  source text not null
    check (source in ('connector_poll', 'webhook', 'manual')),
  idempotency_key text not null,
  provider_event_ref text,
  changed_fields text[] not null default '{}'::text[],
  status_before text,
  status_after text,
  summary text,
  occurred_at timestamptz not null default pg_catalog.now(),
  created_at timestamptz not null default pg_catalog.now(),
  constraint seller_catalog_sync_events_workspace_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_workspace_listing_fk
    foreign key (workspace_id, listing_id)
    references public.seller_marketplace_listings (workspace_id, id)
    on delete restrict,
  constraint seller_catalog_sync_events_idempotency_key_length check (
    pg_catalog.char_length(pg_catalog.btrim(idempotency_key)) between 8 and 200
  ),
  constraint seller_catalog_sync_events_provider_ref_length check (
    provider_event_ref is null
    or pg_catalog.char_length(pg_catalog.btrim(provider_event_ref)) between 1 and 200
  ),
  constraint seller_catalog_sync_events_changed_fields_count check (
    pg_catalog.cardinality(changed_fields) <= 50
    and pg_catalog.array_position(changed_fields, null) is null
  ),
  constraint seller_catalog_sync_events_status_before_valid check (
    status_before is null
    or status_before in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_status_after_valid check (
    status_after is null
    or status_after in ('draft', 'pending', 'published', 'paused', 'rejected', 'ended', 'error')
  ),
  constraint seller_catalog_sync_events_summary_length check (
    summary is null or pg_catalog.char_length(summary) <= 1000
  )
);

create unique index seller_catalog_sync_events_idempotency_unique
  on public.seller_catalog_sync_events (connection_id, idempotency_key);

create index seller_catalog_sync_events_workspace_created_idx
  on public.seller_catalog_sync_events (workspace_id, created_at desc);

create index seller_catalog_sync_events_listing_created_idx
  on public.seller_catalog_sync_events (workspace_id, listing_id, created_at desc);


create or replace function public.reject_seller_catalog_sync_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'seller_catalog_sync_events is append-only';
end;
$$;

create trigger seller_catalog_sync_events_reject_row_mutations
before update or delete on public.seller_catalog_sync_events
for each row execute function public.reject_seller_catalog_sync_event_mutation();

create trigger seller_catalog_sync_events_reject_truncate
before truncate on public.seller_catalog_sync_events
for each statement execute function public.reject_seller_catalog_sync_event_mutation();


alter table public.marketplace_connections enable row level security;
alter table public.seller_products enable row level security;
alter table public.seller_marketplace_listings enable row level security;
alter table public.seller_catalog_sync_events enable row level security;

create policy marketplace_connections_select_active_workspace_member
  on public.marketplace_connections
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = marketplace_connections.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_products_select_active_workspace_member
  on public.seller_products
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_products.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_marketplace_listings_select_active_workspace_member
  on public.seller_marketplace_listings
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_marketplace_listings.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );

create policy seller_catalog_sync_events_select_active_workspace_member
  on public.seller_catalog_sync_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.workspace_members as wm
      where wm.workspace_id = seller_catalog_sync_events.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );


revoke all on table public.marketplace_connections from anon, authenticated, public, service_role;
revoke all on table public.seller_products from anon, authenticated, public, service_role;
revoke all on table public.seller_marketplace_listings from anon, authenticated, public, service_role;
revoke all on table public.seller_catalog_sync_events from anon, authenticated, public, service_role;

grant usage on schema public to authenticated, service_role;

-- Browser access is read-only. All writes must pass through server-side
-- authorization and a narrowly scoped privileged backend operation.
grant select on table public.marketplace_connections to authenticated;
grant select on table public.seller_products to authenticated;
grant select on table public.seller_marketplace_listings to authenticated;
grant select on table public.seller_catalog_sync_events to authenticated;

grant select, insert, update on table public.marketplace_connections to service_role;
grant select, insert, update on table public.seller_products to service_role;
grant select, insert, update on table public.seller_marketplace_listings to service_role;
grant select, insert on table public.seller_catalog_sync_events to service_role;

revoke all on function public.reject_seller_catalog_sync_event_mutation() from public, anon, authenticated, service_role;

comment on table public.marketplace_connections is
  'Safe metadata for a marketplace account connection. OAuth credentials and tokens are deliberately stored elsewhere and are not part of this table.';
comment on table public.seller_products is
  'Workspace-owned canonical Seller product data. Price and available stock are marketplace-listing attributes, not canonical product fields.';
comment on table public.seller_marketplace_listings is
  'A marketplace-specific offer/listing linked by composite workspace foreign keys to one canonical Seller product and one connection.';
comment on table public.seller_catalog_sync_events is
  'Append-only application history for connector imports and listing synchronization. Raw provider payloads and credentials must never be stored here.';
comment on function public.reject_seller_catalog_sync_event_mutation() is
  'Rejects UPDATE, DELETE and TRUNCATE for Seller catalog synchronization history.';
