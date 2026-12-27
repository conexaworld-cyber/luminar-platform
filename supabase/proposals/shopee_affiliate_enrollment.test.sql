-- Appended to the proposed schema in a rollback-only pgTAP transaction.
create extension if not exists pgtap with schema extensions;
select extensions.no_plan();
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_shopee_internal.affiliate_bindings'::regclass),'private binding RLS enabled');
select extensions.ok(not has_schema_privilege('authenticated','luminar_shopee_internal','USAGE')
 and not has_schema_privilege('anon','luminar_shopee_internal','USAGE')
 and not has_table_privilege('service_role','luminar_shopee_internal.affiliate_bindings','SELECT'),'binding metadata is not directly available');
select extensions.ok(has_function_privilege('service_role','public.enroll_verified_shopee_affiliate(uuid,uuid,uuid,text,text,text,timestamptz)','EXECUTE')
 and not has_function_privilege('authenticated','public.enroll_verified_shopee_affiliate(uuid,uuid,uuid,text,text,text,timestamptz)','EXECUTE')
 and not has_function_privilege('anon','public.enroll_verified_shopee_affiliate(uuid,uuid,uuid,text,text,text,timestamptz)','EXECUTE'),'only trusted role can enroll');
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_sso_user,is_anonymous)
values ('e1000000-0000-4000-8000-000000000001','authenticated','authenticated','enroll-1@example.invalid','',now(),'{}','{}',now(),now(),false,false),
('e1000000-0000-4000-8000-000000000002','authenticated','authenticated','enroll-2@example.invalid','',now(),'{}','{}',now(),now(),false,false),
('e1000000-0000-4000-8000-000000000003','authenticated','authenticated','enroll-3@example.invalid','',null,'{}','{}',now(),now(),false,false);
insert into auth.sessions(id,user_id,created_at,updated_at)
values ('e3000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001',now(),now()),
('e3000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002',now(),now()),
('e3000000-0000-4000-8000-000000000003','e1000000-0000-4000-8000-000000000003',now(),now());
insert into public.workspaces(id,created_by,name)
values ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','Enroll 1'),
('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','Enroll 2'),
('e2000000-0000-4000-8000-000000000003','e1000000-0000-4000-8000-000000000003','Enroll 3');
insert into public.workspace_members(workspace_id,user_id,role,status)
values ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','owner','active'),
('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','owner','active'),
('e2000000-0000-4000-8000-000000000003','e1000000-0000-4000-8000-000000000003','owner','active'),('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000002','member','active');
insert into public.workspace_hub_entitlements(workspace_id,hub_key,status,plan_code)
values ('e2000000-0000-4000-8000-000000000001','affiliate','active','test-plan'),('e2000000-0000-4000-8000-000000000002','affiliate','active','test-plan'),('e2000000-0000-4000-8000-000000000003','affiliate','active','test-plan');
update public.legal_document_versions set status='published',is_current=true,published_at=now()
where document_type in ('terms_of_use','privacy_notice');
insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
select 'e1000000-0000-4000-8000-000000000001',d.id,case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
from public.legal_document_versions d where d.status='published' and d.is_current;
-- Existing Seller connection with identical numeric external ID remains untouched.
insert into public.marketplace_connections(workspace_id,marketplace_key,external_account_ref,status,connected_by_user_id)
values ('e2000000-0000-4000-8000-000000000001','shopee','123','active','e1000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000001',true);
select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','123','app-a','synthetic-test-only-password',now())$$,'42501',null,'browser cannot self-declare verification');

reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','e3000000-0000-4000-8000-000000000002','456','app-b','synthetic-test-only-password',now())$$,'42501','Enrollment access denied','missing current legal acceptance denied');

select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000002','123','app-a','synthetic-test-only-password',now())$$,'42501','Enrollment access denied','foreign session denied');

select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000002','e3000000-0000-4000-8000-000000000002','123','app-a','synthetic-test-only-password',now())$$,'42501','Enrollment access denied','workspace collaborator cannot enroll');

select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000003','e1000000-0000-4000-8000-000000000003','e3000000-0000-4000-8000-000000000003','789','app-c','synthetic-test-only-password',now())$$,'42501','Enrollment access denied','unconfirmed account denied');

select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','bad url','app-a','synthetic-test-only-password',now())$$,'22023','Invalid verified enrollment','malformed provider identity rejected');

select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','123','app-a','synthetic-test-only-password',now()-interval '6 minutes')$$,'22023','Invalid verified enrollment','stale proof rejected');

select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','123','app-a','synthetic-test-only-password',now()+interval '1 second')$$,'22023','Invalid verified enrollment','future proof rejected');

select extensions.lives_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','123','app-a','synthetic-test-only-password',now())$$,'first verified enrollment succeeds');
reset role;
select extensions.is((select count(*) from public.marketplace_connections where workspace_id='e2000000-0000-4000-8000-000000000001'),2::bigint,'seller connection preserved alongside affiliate');
select extensions.is((select count(*) from luminar_shopee_internal.affiliate_bindings where workspace_id='e2000000-0000-4000-8000-000000000001'),1::bigint,'one binding created');
select extensions.is((select count(*) from public.marketplace_connection_grants where workspace_id='e2000000-0000-4000-8000-000000000001' and hub_id='affiliate' and capability_key='affiliate.shopee.link.generate'),1::bigint,'only exact affiliate grant created');
insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
select 'e1000000-0000-4000-8000-000000000002',d.id,case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
from public.legal_document_versions d where d.status='published' and d.is_current;
set local role service_role;
select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','999','app-new','synthetic-test-only-password',now())$$,'23505','Enrollment conflicts with an existing binding','second account in same workspace rejected');

select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','e3000000-0000-4000-8000-000000000002','123','app-other','synthetic-test-only-password',now())$$,'23505','Enrollment conflicts with an existing binding','same Affiliate identity cannot bind to another account');

select extensions.throws_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','e3000000-0000-4000-8000-000000000002','456','app-a','synthetic-test-only-password',now())$$,'23505','Enrollment conflicts with an existing binding','same App ID cannot bind twice');

select extensions.lives_ok($$select public.enroll_verified_shopee_affiliate('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','e3000000-0000-4000-8000-000000000002','456','app-b','synthetic-test-only-password-b',now())$$,'second owner enrolls independently');
select extensions.ok((select (public.get_marketplace_credential('e2000000-0000-4000-8000-000000000001',id)->'credentials'->>'ownerUserId')='e1000000-0000-4000-8000-000000000001'
 and (public.get_marketplace_credential('e2000000-0000-4000-8000-000000000001',id)->'credentials'->>'externalAccountRef')='affiliate:123'
 and (public.get_marketplace_credential('e2000000-0000-4000-8000-000000000001',id)->'credentials'->>'secret')='synthetic-test-only-password'
 from public.marketplace_connections where workspace_id='e2000000-0000-4000-8000-000000000001' and external_account_ref='affiliate:123'),'first Vault payload correctly bound');
select extensions.ok((select (public.get_marketplace_credential('e2000000-0000-4000-8000-000000000002',id)->'credentials'->>'ownerUserId')='e1000000-0000-4000-8000-000000000002'
 and (public.get_marketplace_credential('e2000000-0000-4000-8000-000000000002',id)->'credentials'->>'appId')='app-b'
 from public.marketplace_connections where workspace_id='e2000000-0000-4000-8000-000000000002' and external_account_ref='affiliate:456'),'second Vault payload independently bound');
select extensions.ok((select public.get_marketplace_credential('e2000000-0000-4000-8000-000000000002',id) is null from public.marketplace_connections where workspace_id='e2000000-0000-4000-8000-000000000001' and external_account_ref='affiliate:123'),'cross-workspace Vault lookup returns nothing');
reset role;
select extensions.is((select count(*) from public.marketplace_connections where workspace_id='e2000000-0000-4000-8000-000000000002'),1::bigint,'failed bindings leave no connection behind');
select extensions.is((select count(*) from private.integration_credentials where workspace_id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002')),2::bigint,'only two Vault records remain');
select extensions.is((select count(*) from public.workspace_hub_credit_accounts where workspace_id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002')),0::bigint,'no credit accounts created');
select extensions.is((select count(*) from public.workspace_hub_credit_reservations where workspace_id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002')),0::bigint,'no credit reservations created');
-- Test-only quota; no active policy is seeded in the proposal.
insert into public.workspace_hub_action_rate_policies(hub_key,action_key,version,max_requests,window_seconds,is_active)
values ('affiliate','affiliate.shopee.link.generate',1,2,60,true);
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000001',true);
select extensions.is((select public.has_marketplace_connection_capability('e2000000-0000-4000-8000-000000000001',id,'affiliate','affiliate.shopee.link.generate') from public.marketplace_connections where external_account_ref='affiliate:123'),true,'own affiliate capability available');
select extensions.is((select public.has_marketplace_connection_capability('e2000000-0000-4000-8000-000000000001',id,'affiliate','affiliate.shopee.link.generate') from public.marketplace_connections where external_account_ref='123'),false,'seller connection has no affiliate link capability');
select extensions.is(public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.link.generate','e4000000-0000-4000-8000-000000000001'),true,'quota request 1');
select extensions.is(public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.link.generate','e4000000-0000-4000-8000-000000000002'),true,'quota request 2');
select extensions.is(public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.link.generate','e4000000-0000-4000-8000-000000000003'),false,'quota request 3');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select extensions.is(public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000002','affiliate','affiliate.shopee.link.generate','e4000000-0000-4000-8000-000000000004'),true,'other user has independent quota');
-- Independent enrollment attempts must fail closed until a server-owned
-- policy exists, never share a link-generation bucket or another account's quota.
select extensions.throws_ok($$select public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000002','affiliate','affiliate.shopee.link.enroll','e4000000-0000-4000-8000-000000000005')$$,
'42501','Hub action rate policy is not active','enrollment denied without active policy');
reset role;
insert into public.workspace_hub_action_rate_policies(hub_key,action_key,version,max_requests,window_seconds,is_active)
values ('affiliate','affiliate.shopee.link.enroll',1,1,60,true);
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000001',true);
select extensions.is(public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.link.enroll','e4000000-0000-4000-8000-000000000006'),true,'enrollment quota independent from exhausted link quota');
select extensions.is(public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.link.enroll','e4000000-0000-4000-8000-000000000007'),false,'second enrollment attempt denied');
select extensions.throws_ok($$select public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000002','affiliate','affiliate.shopee.link.enroll','e4000000-0000-4000-8000-000000000008')$$,
'42501','Active workspace membership is required','other workspace quota cannot be consumed');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select extensions.is(public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000002','affiliate','affiliate.shopee.link.enroll','e4000000-0000-4000-8000-000000000009'),true,'second account enroll quota independent');
reset role;
select extensions.is((select count(*) from public.workspace_hub_credit_accounts where workspace_id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002')),0::bigint,'enrollment rate limit does not create credit accounts');
-- Batch policy is independent of both enrollment and individual generation.
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000001',true);
select extensions.throws_ok($$select public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.link.generate_batch','e4000000-0000-4000-8000-000000000010')$$,
'42501','Hub action rate policy is not active','batch denied without its own active policy');
reset role;
insert into public.workspace_hub_action_rate_policies(hub_key,action_key,version,max_requests,window_seconds,is_active)
values ('affiliate','affiliate.shopee.link.generate_batch',1,1,60,true);
set local role authenticated;
select extensions.is(public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.link.generate_batch','e4000000-0000-4000-8000-000000000011'),true,'batch independent from exhausted single and enrollment quotas');
select extensions.is(public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000001','affiliate','affiliate.shopee.link.generate_batch','e4000000-0000-4000-8000-000000000012'),false,'second batch denied by its own quota');
select extensions.throws_ok($$select public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000002','affiliate','affiliate.shopee.link.generate_batch','e4000000-0000-4000-8000-000000000013')$$,
'42501','Active workspace membership is required','other workspace batch quota cannot be consumed');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select extensions.is(public.consume_hub_action_rate_limit('e2000000-0000-4000-8000-000000000002','affiliate','affiliate.shopee.link.generate_batch','e4000000-0000-4000-8000-000000000014'),true,'other account batch quota independent');
reset role;
select extensions.is((select count(*) from public.workspace_hub_credit_accounts where workspace_id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002')),0::bigint,'batch rate limit does not create credit accounts');
select extensions.is((select count(*) from public.workspace_hub_credit_reservations where workspace_id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002')),0::bigint,'batch rate limit does not create credit reservations');

-- Rollback-only private history tests; reuse the two verified synthetic owners.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_shopee_internal.link_history'::regclass),'history RLS enabled');
select extensions.ok(not has_table_privilege('service_role','luminar_shopee_internal.link_history','SELECT') and not has_table_privilege('authenticated','luminar_shopee_internal.link_history','INSERT'),'no direct history reads or writes');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated"}',true);
select extensions.throws_ok($$select public.list_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',51,null,null)$$,'42501',null,'browser cannot list privileged history');
select extensions.throws_ok($$select public.record_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',(select id from public.marketplace_connections where external_account_ref='affiliate:123'),now(),'e5000000-0000-4000-8000-000000000001','[{"shopId":"10","itemId":"11","url":"https://s.shopee.com.br/fixture-a"},{"shopId":"10","itemId":"12","url":"https://s.shopee.com.br/fixture-b"}]'::jsonb)$$,'42501',null,'browser cannot forge history');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.is(public.record_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',(select id from public.marketplace_connections where external_account_ref='affiliate:123'),now(),'e5000000-0000-4000-8000-000000000001','[{"shopId":"10","itemId":"11","url":"https://s.shopee.com.br/fixture-a"},{"shopId":"10","itemId":"12","url":"https://s.shopee.com.br/fixture-b"}]'::jsonb),2,'owner A records both valid links atomically');
select extensions.is(public.record_shopee_link_history('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','e3000000-0000-4000-8000-000000000002',(select id from public.marketplace_connections where external_account_ref='affiliate:456'),now(),'e5000000-0000-4000-8000-000000000002','[{"shopId":"20","itemId":"21","url":"https://s.shopee.com.br/fixture-c"}]'::jsonb),1,'owner B records independently');
select extensions.is((select count(*) from public.list_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',51,null,null)),2::bigint,'A sees own two links');
select extensions.is((select short_link from public.list_shopee_link_history('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','e3000000-0000-4000-8000-000000000002',51,null,null)),'https://s.shopee.com.br/fixture-c','B sees only own link');
select extensions.throws_ok($$select public.list_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000002',51,null,null)$$,'42501','History access denied','foreign session denied');
select extensions.throws_ok($$select public.record_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',(select id from public.marketplace_connections where external_account_ref='affiliate:456'),now(),'e5000000-0000-4000-8000-000000000002','[{"shopId":"20","itemId":"21","url":"https://s.shopee.com.br/fixture-c"}]'::jsonb)$$,'42501','History access denied','foreign connection denied');
select extensions.throws_ok($$select public.record_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',(select id from public.marketplace_connections where external_account_ref='affiliate:123'),now(),'e5000000-0000-4000-8000-000000000001','[{"shopId":"10","itemId":"11","url":"https://s.shopee.com.br/fixture-a"},{"shopId":"10","itemId":"12","url":"https://s.shopee.com.br/fixture-b"}]'::jsonb)$$,'23505','History operation already recorded','duplicate operation cannot add links');
select extensions.throws_ok($$select public.record_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',(select id from public.marketplace_connections where external_account_ref='affiliate:123'),now(),'e5000000-0000-4000-8000-000000000002','[{"shopId":"10","itemId":"11","url":"https://s.shopee.com.br/fixture-a"},{"shopId":"10","itemId":"12","url":"https://s.shopee.com.br/fixture-b?redirect=x"}]'::jsonb)$$,'22023','Invalid history items','unsafe link rejected atomically');
select extensions.is((select count(*) from public.list_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',1,null,null)),1::bigint,'page limit');
select extensions.is((select count(*) from public.list_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',1,null,null) first_page cross join lateral public.list_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',51,first_page.created_at,first_page.id) next_page),1::bigint,'cursor returns remaining row without overlap');
reset role;
update luminar_shopee_internal.link_history set created_at=now()-interval '25 hours' where short_link='https://s.shopee.com.br/fixture-a';
set local role service_role;
select extensions.is((select count(*) from public.list_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',51,null,null)),1::bigint,'expired links excluded from reads');
select extensions.is(public.record_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',(select id from public.marketplace_connections where external_account_ref='affiliate:123'),now(),'e5000000-0000-4000-8000-000000000002','[{"shopId":"20","itemId":"21","url":"https://s.shopee.com.br/fixture-c"}]'::jsonb),1,'subsequent write removes expired rows');
reset role;
select extensions.is((select count(*) from luminar_shopee_internal.link_history where short_link='https://s.shopee.com.br/fixture-a'),0::bigint,'expired link removed on write');
select extensions.is((select count(*) from public.workspace_hub_credit_accounts where workspace_id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002')),0::bigint,'history creates no credit accounts');

-- Bounded account storage, synthetic fixture only; A's prune cannot touch B.
insert into luminar_shopee_internal.link_history(workspace_id,owner_user_id,connection_id,operation_id,shop_id,item_id,short_link,created_at)
select b.workspace_id,b.owner_user_id,b.connection_id,gen_random_uuid(),'99',i::text,'https://s.shopee.com.br/fixture-old-'||i,now()-interval '1 hour'
from luminar_shopee_internal.affiliate_bindings b cross join generate_series(1,500) as series(i)
where b.external_account_ref='affiliate:123';
set local role service_role;
select extensions.is(public.record_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',(select id from public.marketplace_connections where external_account_ref='affiliate:123'),now(),'e5000000-0000-4000-8000-000000000003','[{"shopId":"30","itemId":"31","url":"https://s.shopee.com.br/fixture-next"}]'::jsonb),1,'bounded history write succeeds');
reset role;
select extensions.is((select count(*) from luminar_shopee_internal.link_history where workspace_id='e2000000-0000-4000-8000-000000000001'),500::bigint,'history bound enforced');
select extensions.is((select count(*) from luminar_shopee_internal.link_history where workspace_id='e2000000-0000-4000-8000-000000000002'),1::bigint,'pruning cannot affect B');
update public.marketplace_connection_grants set status='revoked',revoked_at=now() where workspace_id='e2000000-0000-4000-8000-000000000001';
set local role service_role;
select extensions.throws_ok($$select public.record_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',(select id from public.marketplace_connections where external_account_ref='affiliate:123'),now(),'e5000000-0000-4000-8000-000000000004','[{"shopId":"30","itemId":"32","url":"https://s.shopee.com.br/fixture-revoked"}]'::jsonb)$$,'42501','History access denied','revoked grant prevents new history writes');
reset role;
update auth.sessions set not_after=now()-interval '1 minute' where id='e3000000-0000-4000-8000-000000000001';
set local role service_role;
select extensions.throws_ok($$select public.list_shopee_link_history('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001',10,null,null)$$,'42501','History access denied','expired session cannot list history');
reset role;
select * from extensions.finish();
rollback;
