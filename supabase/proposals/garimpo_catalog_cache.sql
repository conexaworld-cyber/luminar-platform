-- Private, bounded pilot cache. Apply only after isolated security tests.
create schema if not exists luminar_garimpo_internal;
revoke all on schema luminar_garimpo_internal from public, anon, authenticated, service_role;
grant usage on schema luminar_garimpo_internal to service_role;

create table if not exists luminar_garimpo_internal.catalog_pages (
  cache_key text primary key check (cache_key ~ '^[a-f0-9]{64}$'),
  observed_at timestamptz not null,
  page jsonb not null check (octet_length(page::text) <= 524288)
);
alter table luminar_garimpo_internal.catalog_pages enable row level security;
revoke all on luminar_garimpo_internal.catalog_pages from public, anon, authenticated, service_role;
create index if not exists luminar_garimpo_catalog_observed_idx
  on luminar_garimpo_internal.catalog_pages(observed_at);

create or replace function luminar_garimpo_internal.read_page(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select page from luminar_garimpo_internal.catalog_pages
  where cache_key = p_key and observed_at > now() - interval '24 hours'
    and observed_at <= now()
$$;
create or replace function luminar_garimpo_internal.write_page(p_key text,p_observed_at timestamptz,p_page jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' or p_observed_at is null
    or p_observed_at <= now() - interval '24 hours' or p_observed_at > now()
    or p_page is null or jsonb_typeof(p_page) <> 'object'
    or octet_length(p_page::text) > 524288
    or p_page ?| array['linkWorkspaceId','products','keyword','credentials']
    or jsonb_typeof(p_page->'offers') is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(p_page->'offers') not between 1 and 50
    or coalesce(p_page->>'pageSize','') not in ('10','50')
    or p_page->>'observedAt' is null or (p_page->>'observedAt')::timestamptz is distinct from p_observed_at
    or exists (select 1 from jsonb_array_elements(p_page->'offers') as item
      where item->>'marketplaceId' is distinct from 'shopee'
        or item->>'hub' is distinct from 'affiliate'
        or item#>>'{source,channel}' is distinct from 'official_api'
        or item#>'{attribution,affiliateUrl}' is distinct from 'null'::jsonb
        or item->>'fetchedAt' is distinct from p_page->>'observedAt') then
    return false;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(487219641, 113);
  delete from luminar_garimpo_internal.catalog_pages where observed_at <= now() - interval '24 hours';
  insert into luminar_garimpo_internal.catalog_pages as existing(cache_key,observed_at,page)
    values(p_key,p_observed_at,p_page)
    on conflict(cache_key) do update set observed_at=excluded.observed_at,page=excluded.page
    where existing.observed_at <= excluded.observed_at;
  delete from luminar_garimpo_internal.catalog_pages
    where cache_key in (select cache_key from luminar_garimpo_internal.catalog_pages
      order by observed_at desc, cache_key offset 100);
  return true;
exception when invalid_datetime_format or datetime_field_overflow then return false;
end $$;

revoke all on function luminar_garimpo_internal.read_page(text) from public,anon,authenticated,service_role;
revoke all on function luminar_garimpo_internal.write_page(text,timestamptz,jsonb) from public,anon,authenticated,service_role;
grant execute on function luminar_garimpo_internal.read_page(text) to service_role;
grant execute on function luminar_garimpo_internal.write_page(text,timestamptz,jsonb) to service_role;

create or replace function public.luminar_get_garimpo_cache(p_key text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select luminar_garimpo_internal.read_page(p_key)
$$;
create or replace function public.luminar_put_garimpo_cache(p_key text,p_observed_at timestamptz,p_page jsonb)
returns boolean language sql security invoker set search_path = '' as $$
  select luminar_garimpo_internal.write_page(p_key,p_observed_at,p_page)
$$;
revoke all on function public.luminar_get_garimpo_cache(text) from public,anon,authenticated,service_role;
revoke all on function public.luminar_put_garimpo_cache(text,timestamptz,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.luminar_get_garimpo_cache(text) to service_role;
grant execute on function public.luminar_put_garimpo_cache(text,timestamptz,jsonb) to service_role;
