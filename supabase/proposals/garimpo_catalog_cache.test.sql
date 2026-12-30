select plan(26);
select ok(not has_schema_privilege('anon','luminar_garimpo_internal','USAGE'),'anon cannot access private schema');
select ok(not has_schema_privilege('authenticated','luminar_garimpo_internal','USAGE'),'authenticated cannot access private schema');
select ok(not has_table_privilege('service_role','luminar_garimpo_internal.catalog_pages','SELECT'),'service role cannot read table directly');
select ok(not has_function_privilege('anon','public.luminar_get_garimpo_cache(text)','EXECUTE'),'anon cannot read');
select ok(not has_function_privilege('authenticated','public.luminar_put_garimpo_cache(text,timestamptz,jsonb)','EXECUTE'),'authenticated cannot write');
select ok(not has_function_privilege('authenticated','public.luminar_get_garimpo_cache(text)','EXECUTE'),'authenticated cannot read');
select ok(not has_function_privilege('anon','public.luminar_put_garimpo_cache(text,timestamptz,jsonb)','EXECUTE'),'anon cannot write');
select ok(not has_table_privilege('service_role','luminar_garimpo_internal.catalog_pages','INSERT'),'service role cannot write table directly');
select ok((select relrowsecurity from pg_class where oid='luminar_garimpo_internal.catalog_pages'::regclass),'private cache has RLS');
select ok(has_function_privilege('service_role','public.luminar_get_garimpo_cache(text)','EXECUTE'),'service role can read via RPC');
select ok(has_function_privilege('service_role','public.luminar_put_garimpo_cache(text,timestamptz,jsonb)','EXECUTE'),'service role can write via RPC');
set local role service_role;
select is(public.luminar_get_garimpo_cache(repeat('a',64)),null::jsonb,'unknown key misses');
select is(public.luminar_put_garimpo_cache(repeat('a',64),now(),'{}'::jsonb),false,'malformed payload rejected');
select is(public.luminar_put_garimpo_cache(repeat('a',64),now()-interval '24 hours','{}'::jsonb),false,'expired write rejected');
select is(public.luminar_put_garimpo_cache(repeat('d',64),now(),jsonb_build_object('pageSize',50,'observedAt',now()::text,'offers',jsonb_build_array(jsonb_build_object('marketplaceId','shopee','hub','affiliate','source',jsonb_build_object('channel','official_api'),'attribution',jsonb_build_object('affiliateUrl',null),'fetchedAt',now()::text)))),true,'valid service write succeeds');
select ok(public.luminar_get_garimpo_cache(repeat('d',64)) is not null,'written page survives subsequent RPC');
select is(public.luminar_put_garimpo_cache(repeat('d',64),now()-interval '1 minute',jsonb_build_object('pageSize',50,'observedAt',(now()-interval '1 minute')::text,'offers',jsonb_build_array(jsonb_build_object('marketplaceId','shopee','hub','affiliate','source',jsonb_build_object('channel','official_api'),'attribution',jsonb_build_object('affiliateUrl',null),'fetchedAt',(now()-interval '1 minute')::text)))),true,'out-of-order older write is harmless');
select is(public.luminar_get_garimpo_cache(repeat('d',64))->>'observedAt',now()::text,'older write cannot overwrite newer page');
reset role;
insert into luminar_garimpo_internal.catalog_pages values(repeat('b',64),now()-interval '25 hours','{}'::jsonb);
insert into luminar_garimpo_internal.catalog_pages values(repeat('c',64),now()-interval '1 minute','{"fixture":true}'::jsonb);
set local role service_role;
select is(public.luminar_get_garimpo_cache(repeat('b',64)),null::jsonb,'expired data never returned');
select is(public.luminar_get_garimpo_cache(repeat('c',64)),'{"fixture":true}'::jsonb,'unexpired row persists through RPC');
reset role;
insert into luminar_garimpo_internal.catalog_pages
select lpad(to_hex(n),64,'0'),now()-interval '2 minutes','{}'::jsonb from generate_series(1,105) n;
set local role service_role;
select is(public.luminar_put_garimpo_cache(repeat('e',64),now(),jsonb_build_object('pageSize',50,'observedAt',now()::text,'offers',jsonb_build_array(jsonb_build_object('marketplaceId','shopee','hub','affiliate','source',jsonb_build_object('channel','official_api'),'attribution',jsonb_build_object('affiliateUrl',null),'fetchedAt',now()::text)))),true,'write succeeds at capacity');
reset role;
select is((select count(*)::int from luminar_garimpo_internal.catalog_pages),100,'write maintains bounded capacity and deletes expired rows');
select is((select count(*)::int from cron.job where jobname='luminar_garimpo_cache_cleanup' and active and schedule='*/5 * * * *'),1,'cache cleanup is active every five minutes');
insert into luminar_garimpo_internal.catalog_pages values
  (repeat('f',64),now()-interval '23 hours 55 minutes','{}'::jsonb),
  (repeat('9',64),now()-interval '23 hours','{}'::jsonb);
do $test$ begin
  execute (select command from cron.job where jobname='luminar_garimpo_cache_cleanup');
end $test$;
select ok(not exists(select 1 from luminar_garimpo_internal.catalog_pages where cache_key=repeat('f',64)),'scheduled cleanup removes nearly expired data before retention limit');
select ok(exists(select 1 from luminar_garimpo_internal.catalog_pages where cache_key=repeat('9',64)),'scheduled cleanup retains fresh data');
select ok(exists(select 1 from luminar_garimpo_internal.catalog_pages where cache_key=repeat('e',64)),'scheduled cleanup preserves newly fetched data');
select * from finish();
rollback;
