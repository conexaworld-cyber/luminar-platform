-- Explicit workspace selection for Seller catalog operations.
-- The selected workspace ID is a selector, never an authorization credential:
-- every operation verifies auth.uid() membership inside its own transaction.

create or replace function public.authorize_seller_catalog_write_for_workspace(p_workspace_id uuid)
returns table (workspace_id uuid, member_role text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email_confirmed_at timestamptz;
  v_is_anonymous boolean;
  v_role text;
  v_document record;
  v_document_count integer := 0;
  v_terms_count integer := 0;
  v_privacy_count integer := 0;
  v_terms_accepted boolean := false;
  v_privacy_acknowledged boolean := false;
begin
  if v_user_id is null or p_workspace_id is null then
    raise exception using errcode = '42501', message = 'Authentication and workspace selection are required';
  end if;

  select u.email_confirmed_at, u.is_anonymous
    into v_email_confirmed_at, v_is_anonymous
  from auth.users as u
  where u.id = v_user_id
  for update;

  if not found or v_email_confirmed_at is null or coalesce(v_is_anonymous, true) then
    raise exception using errcode = '42501', message = 'A confirmed account is required';
  end if;

  select wm.role into v_role
  from public.workspace_members as wm
  where wm.user_id = v_user_id
    and wm.workspace_id = p_workspace_id
    and wm.status = 'active'
  for update;

  if not found or v_role not in ('owner', 'admin', 'member', 'analyst') then
    raise exception using errcode = '42501', message = 'Active membership in the selected workspace is required';
  end if;

  if v_role = 'analyst' then
    raise exception using errcode = '42501', message = 'Read-only workspace role cannot write catalog products';
  end if;

  for v_document in
    select d.id, d.document_type
    from public.legal_document_versions as d
    where d.status = 'published' and d.is_current = true
    order by d.document_type
    for share
  loop
    v_document_count := v_document_count + 1;
    if v_document.document_type = 'terms_of_use' then
      v_terms_count := v_terms_count + 1;
      select exists (
        select 1 from public.user_legal_acceptances as a
        where a.user_id = v_user_id
          and a.document_version_id = v_document.id
          and a.action_type = 'accepted_terms'
      ) into v_terms_accepted;
    elsif v_document.document_type = 'privacy_notice' then
      v_privacy_count := v_privacy_count + 1;
      select exists (
        select 1 from public.user_legal_acceptances as a
        where a.user_id = v_user_id
          and a.document_version_id = v_document.id
          and a.action_type = 'acknowledged_privacy'
      ) into v_privacy_acknowledged;
    end if;
  end loop;

  if v_document_count <> 2 or v_terms_count <> 1 or v_privacy_count <> 1
     or not v_terms_accepted or not v_privacy_acknowledged then
    raise exception using errcode = '42501', message = 'Current legal documents must be published and accepted';
  end if;

  return query select p_workspace_id, v_role;
end;
$$;

revoke all on function public.authorize_seller_catalog_write_for_workspace(uuid) from public, anon, authenticated, service_role;

create or replace function public.create_seller_product(p_workspace_id uuid, p_product jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_access record;
  v_product_id uuid;
  v_key text;
  v_value jsonb;
begin
  select * into v_access
  from public.authorize_seller_catalog_write_for_workspace(p_workspace_id);

  if p_product is null or pg_catalog.jsonb_typeof(p_product) <> 'object'
     or not (p_product ? 'title') then
    raise exception using errcode = '22023', message = 'A product object with title is required';
  end if;

  for v_key, v_value in select e.key, e.value from pg_catalog.jsonb_each(p_product) as e
  loop
    if v_key not in ('title','description','sku','brand','gtin','categoryName','itemCondition','status',
                     'weightGrams','lengthMm','widthMm','heightMm') then
      raise exception using errcode = '22023', message = 'Unsupported product field';
    end if;
    if v_key in ('weightGrams','lengthMm','widthMm','heightMm')
       and v_value <> 'null'::jsonb
       and (pg_catalog.jsonb_typeof(v_value) <> 'number'
         or (v_value #>> '{}') !~ '^(0|[1-9][0-9]*)$'
         or (v_value #>> '{}')::numeric > 2147483647) then
      raise exception using errcode = '22023', message = 'Product dimensions must be non-negative 32-bit integers';
    end if;
    if v_key in ('title','description','sku','brand','gtin','categoryName','itemCondition','status')
       and v_value <> 'null'::jsonb and pg_catalog.jsonb_typeof(v_value) <> 'string' then
      raise exception using errcode = '22023', message = 'Product text fields must be strings or null';
    end if;
  end loop;

  insert into public.seller_products (
    workspace_id,title,description,sku,brand,gtin,category_name,item_condition,status,
    weight_grams,length_mm,width_mm,height_mm,created_by_user_id
  ) values (
    v_access.workspace_id,p_product->>'title',p_product->>'description',p_product->>'sku',
    p_product->>'brand',p_product->>'gtin',p_product->>'categoryName',
    coalesce(p_product->>'itemCondition','new'),coalesce(p_product->>'status','draft'),
    case when p_product->'weightGrams' is null or p_product->'weightGrams' = 'null'::jsonb then null else (p_product->>'weightGrams')::integer end,
    case when p_product->'lengthMm' is null or p_product->'lengthMm' = 'null'::jsonb then null else (p_product->>'lengthMm')::integer end,
    case when p_product->'widthMm' is null or p_product->'widthMm' = 'null'::jsonb then null else (p_product->>'widthMm')::integer end,
    case when p_product->'heightMm' is null or p_product->'heightMm' = 'null'::jsonb then null else (p_product->>'heightMm')::integer end,
    auth.uid()
  ) returning id into v_product_id;

  return v_product_id;
end;
$$;

create or replace function public.update_seller_product(p_workspace_id uuid, p_product_id uuid, p_changes jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_access record;
  v_product public.seller_products%rowtype;
  v_key text;
  v_value jsonb;
begin
  select * into v_access
  from public.authorize_seller_catalog_write_for_workspace(p_workspace_id);

  if p_product_id is null or p_changes is null
     or pg_catalog.jsonb_typeof(p_changes) <> 'object' or p_changes = '{}'::jsonb then
    raise exception using errcode = '22023', message = 'A product ID and non-empty changes object are required';
  end if;

  for v_key, v_value in select e.key, e.value from pg_catalog.jsonb_each(p_changes) as e
  loop
    if v_key not in ('title','description','sku','brand','gtin','categoryName','itemCondition','status',
                     'weightGrams','lengthMm','widthMm','heightMm') then
      raise exception using errcode = '22023', message = 'Unsupported product field';
    end if;
    if v_key in ('weightGrams','lengthMm','widthMm','heightMm')
       and v_value <> 'null'::jsonb
       and (pg_catalog.jsonb_typeof(v_value) <> 'number'
         or (v_value #>> '{}') !~ '^(0|[1-9][0-9]*)$'
         or (v_value #>> '{}')::numeric > 2147483647) then
      raise exception using errcode = '22023', message = 'Product dimensions must be non-negative 32-bit integers';
    end if;
    if v_key in ('title','description','sku','brand','gtin','categoryName','itemCondition','status')
       and v_value <> 'null'::jsonb and pg_catalog.jsonb_typeof(v_value) <> 'string' then
      raise exception using errcode = '22023', message = 'Product text fields must be strings or null';
    end if;
  end loop;

  select p.* into v_product
  from public.seller_products as p
  where p.id = p_product_id and p.workspace_id = v_access.workspace_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Product not found in selected workspace';
  end if;

  update public.seller_products as p
  set title = case when p_changes ? 'title' then p_changes->>'title' else p.title end,
      description = case when p_changes ? 'description' then p_changes->>'description' else p.description end,
      sku = case when p_changes ? 'sku' then p_changes->>'sku' else p.sku end,
      brand = case when p_changes ? 'brand' then p_changes->>'brand' else p.brand end,
      gtin = case when p_changes ? 'gtin' then p_changes->>'gtin' else p.gtin end,
      category_name = case when p_changes ? 'categoryName' then p_changes->>'categoryName' else p.category_name end,
      item_condition = case when p_changes ? 'itemCondition' then p_changes->>'itemCondition' else p.item_condition end,
      status = case when p_changes ? 'status' then p_changes->>'status' else p.status end,
      weight_grams = case when p_changes ? 'weightGrams' then (p_changes->>'weightGrams')::integer else p.weight_grams end,
      length_mm = case when p_changes ? 'lengthMm' then (p_changes->>'lengthMm')::integer else p.length_mm end,
      width_mm = case when p_changes ? 'widthMm' then (p_changes->>'widthMm')::integer else p.width_mm end,
      height_mm = case when p_changes ? 'heightMm' then (p_changes->>'heightMm')::integer else p.height_mm end
  where p.id = p_product_id and p.workspace_id = v_access.workspace_id;

  return p_product_id;
end;
$$;

revoke all on function public.create_seller_product(uuid, jsonb) from public, anon, service_role;
revoke all on function public.update_seller_product(uuid, uuid, jsonb) from public, anon, service_role;
grant execute on function public.create_seller_product(uuid, jsonb) to authenticated;
grant execute on function public.update_seller_product(uuid, uuid, jsonb) to authenticated;

comment on function public.authorize_seller_catalog_write_for_workspace(uuid) is
  'Internal authorization primitive for an explicitly selected workspace. Membership and role are verified and locked inside the write transaction.';
comment on function public.create_seller_product(uuid, jsonb) is
  'Creates a Seller product in the explicitly selected workspace only after transactionally verifying the caller membership.';
comment on function public.update_seller_product(uuid, uuid, jsonb) is
  'Updates a Seller product only in the explicitly selected workspace after transactionally verifying the caller membership.';
