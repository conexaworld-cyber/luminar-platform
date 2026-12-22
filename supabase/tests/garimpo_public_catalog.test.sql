-- Prove the existing quota primitive can support ordinary registered users
-- without creating or granting a broad commercial entitlement. Test-only data.
begin;
create extension if not exists pgtap with schema extensions;
select extensions.no_plan();
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_sso_user,is_anonymous)
values
('bc100000-0000-4000-8000-000000000001','authenticated','authenticated','garimpo-public-1@example.invalid','',now(),'{}','{}',now(),now(),false,false),
('bc100000-0000-4000-8000-000000000002','authenticated','authenticated','garimpo-public-2@example.invalid','',now(),'{}','{}',now(),now(),false,false),
('bc100000-0000-4000-8000-000000000003','authenticated','authenticated','garimpo-public-3@example.invalid','',null,'{}','{}',now(),now(),false,false);
insert into public.workspaces(id,created_by,name) values
('bc200000-0000-4000-8000-000000000001','bc100000-0000-4000-8000-000000000001','Garimpo fixture 1'),
('bc200000-0000-4000-8000-000000000002','bc100000-0000-4000-8000-000000000002','Garimpo fixture 2'),
('bc200000-0000-4000-8000-000000000003','bc100000-0000-4000-8000-000000000003','Garimpo fixture 3');
insert into public.workspace_members(workspace_id,user_id,role,status) values
('bc200000-0000-4000-8000-000000000001','bc100000-0000-4000-8000-000000000001','owner','active'),
('bc200000-0000-4000-8000-000000000002','bc100000-0000-4000-8000-000000000002','owner','active'),
('bc200000-0000-4000-8000-000000000003','bc100000-0000-4000-8000-000000000003','owner','active');
select extensions.ok(not has_function_privilege('anon','public.consume_hub_action_rate_limit(uuid,text,text,uuid)','EXECUTE'),'anonymous denied at RPC');
set local role authenticated;
select set_config('request.jwt.claim.sub','bc100000-0000-4000-8000-000000000001',true);
select extensions.throws_ok($q$select public.consume_hub_action_rate_limit('bc200000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.garimpo.public_search','bc300000-0000-4000-8000-000000000001')$q$,'42501',null,'missing policy fails closed');
reset role;
insert into public.workspace_hub_action_rate_policies(hub_key,action_key,version,max_requests,window_seconds,is_active)
values ('affiliate','affiliate.shopee.garimpo.public_search',1,1,60,true);
set local role authenticated;
select extensions.is(public.consume_hub_action_rate_limit('bc200000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.garimpo.public_search','bc300000-0000-4000-8000-000000000001'),true,'ordinary owner admitted without subscription');
select extensions.is(public.consume_hub_action_rate_limit('bc200000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.garimpo.public_search','bc300000-0000-4000-8000-000000000002'),false,'same account cannot exceed its allowance');
select extensions.throws_ok($q$select public.consume_hub_action_rate_limit('bc200000-0000-4000-8000-000000000002','affiliate','affiliate.shopee.garimpo.public_search','bc300000-0000-4000-8000-000000000002')$q$,'42501',null,'foreign workspace denied');
select extensions.throws_ok($q$select public.consume_hub_action_rate_limit('bc200000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.garimpo.search','bc300000-0000-4000-8000-000000000003')$q$,'42501',null,'normal entitlement-only action remains closed');
select set_config('request.jwt.claim.sub','bc100000-0000-4000-8000-000000000002',true);
select extensions.is(public.consume_hub_action_rate_limit('bc200000-0000-4000-8000-000000000002','affiliate','affiliate.shopee.garimpo.public_search','bc300000-0000-4000-8000-000000000002'),true,'second account independent despite first account limit');
select set_config('request.jwt.claim.sub','bc100000-0000-4000-8000-000000000003',true);
select extensions.throws_ok($q$select public.consume_hub_action_rate_limit('bc200000-0000-4000-8000-000000000003','affiliate','affiliate.shopee.garimpo.public_search','bc300000-0000-4000-8000-000000000003')$q$,'42501',null,'unconfirmed account denied');
reset role;
select extensions.is((select count(*) from public.workspace_hub_entitlements where workspace_id in ('bc200000-0000-4000-8000-000000000001','bc200000-0000-4000-8000-000000000002','bc200000-0000-4000-8000-000000000003')),0::bigint,'no entitlement created');
select extensions.is((select count(*) from public.workspace_hub_credit_accounts where workspace_id in ('bc200000-0000-4000-8000-000000000001','bc200000-0000-4000-8000-000000000002','bc200000-0000-4000-8000-000000000003')),0::bigint,'no wallet created');
select extensions.is((select count(*) from public.workspace_hub_credit_ledger where workspace_id in ('bc200000-0000-4000-8000-000000000001','bc200000-0000-4000-8000-000000000002','bc200000-0000-4000-8000-000000000003')),0::bigint,'no ledger mutation');
select * from extensions.finish();
rollback;
