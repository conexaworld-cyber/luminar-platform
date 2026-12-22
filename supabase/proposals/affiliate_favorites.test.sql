-- Appended after the proposal in a single rollback-only pgTAP transaction.
create extension if not exists pgtap with schema extensions;
select extensions.no_plan();
select extensions.ok((select relrowsecurity from pg_class where oid='public.affiliate_favorites'::regclass), 'favorites have RLS');
select extensions.ok(has_table_privilege('authenticated','public.affiliate_favorites','SELECT')
 and not has_table_privilege('authenticated','public.affiliate_favorites','INSERT')
 and not has_table_privilege('authenticated','public.affiliate_favorites','DELETE')
 and not has_table_privilege('authenticated','public.affiliate_favorites','UPDATE')
 and not has_table_privilege('anon','public.affiliate_favorites','SELECT')
 and not has_table_privilege('service_role','public.affiliate_favorites','INSERT'), 'least privilege grants');
select extensions.ok(has_function_privilege('authenticated','public.set_shopee_affiliate_favorite(uuid,text,text,boolean)','EXECUTE')
 and not has_function_privilege('anon','public.set_shopee_affiliate_favorite(uuid,text,text,boolean)','EXECUTE')
 and not has_function_privilege('service_role','public.set_shopee_affiliate_favorite(uuid,text,text,boolean)','EXECUTE')
 and not (select prosecdef from pg_proc where oid='public.set_shopee_affiliate_favorite(uuid,text,text,boolean)'::regprocedure),
 'only authenticated can invoke the public invoker wrapper');

insert into auth.users (id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_sso_user,is_anonymous)
values
 ('f1000000-0000-4000-8000-000000000001','authenticated','authenticated','favorites-a@example.invalid','',now(),'{}','{}',now(),now(),false,false),
 ('f1000000-0000-4000-8000-000000000002','authenticated','authenticated','favorites-b@example.invalid','',now(),'{}','{}',now(),now(),false,false),
 ('f1000000-0000-4000-8000-000000000003','authenticated','authenticated','favorites-c@example.invalid','',null,'{}','{}',now(),now(),false,false);
insert into public.workspaces(id,created_by,name) values
 ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','Favorites A'), ('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','Favorites B');
insert into public.workspace_members(workspace_id,user_id,role,status) values
 ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','owner','active'), ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002','member','active'),
 ('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','owner','active'), ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000003','member','active');
update public.legal_document_versions set status='published',is_current=true,published_at=now()
where document_type in ('terms_of_use','privacy_notice');
insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
select u.id,d.id,case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
from auth.users u cross join public.legal_document_versions d
where u.id in ('f1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000003') and d.status='published' and d.is_current;
insert into public.workspace_hub_entitlements(workspace_id,hub_key,status,plan_code)
values ('f2000000-0000-4000-8000-000000000001','affiliate','active','test-plan'), ('f2000000-0000-4000-8000-000000000002','seller','active','test-plan');

set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select extensions.is(public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','101',true),true,'confirmed affiliate saves without wallet');
select extensions.is(public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','101',true),true,'save is idempotent');
select extensions.is((select count(*) from public.affiliate_favorites),1::bigint,'duplicate does not create a row');
select extensions.is(public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','11','101',true),true,'same item, different shop is distinct');
select extensions.throws_ok($$select public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','https://bad','1',true)$$,'22023','Invalid favorite identity','malformed ID denied');
select extensions.throws_ok($$select public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000002','10','101',true)$$,'42501','Favorite access denied','workspace spoof blocked');
select extensions.throws_ok($$delete from public.affiliate_favorites$$,'42501',null,'direct delete denied');
select extensions.throws_ok($$insert into public.affiliate_favorites(workspace_id,user_id,shop_id,item_id,slot) values ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','1','2',3)$$,'42501',null,'direct insert denied');

select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select extensions.is((select count(*) from public.affiliate_favorites),0::bigint,'same workspace without legal acceptance cannot read');
select extensions.throws_ok($$select public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','101',true)$$,'42501','Favorite access denied','missing acceptance denied');
reset role;
insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
select 'f1000000-0000-4000-8000-000000000002',id,case when document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
from public.legal_document_versions where status='published' and is_current;
set local role authenticated;
select extensions.is((select count(*) from public.affiliate_favorites),0::bigint,'same workspace and active entitlement still cannot see another member favorites');
select extensions.is(public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','101',false),false,'removing absent own favorite is idempotent');
select extensions.is(public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','101',true),true,'second user may independently save same product');
select extensions.is((select count(*) from public.affiliate_favorites),1::bigint,'second user sees only own item');
select extensions.throws_ok($$select public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000002','10','101',true)$$,'42501','Favorite access denied','Seller-only entitlement denied');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000003',true);
select extensions.throws_ok($$select public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','101',true)$$,'42501','Favorite access denied','unconfirmed account denied');
select extensions.is((select count(*) from public.affiliate_favorites),0::bigint,'unconfirmed user cannot read');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select extensions.is((select count(*) from public.affiliate_favorites),2::bigint,'other member removal did not affect first account');
select extensions.is((select count(*) from generate_series(201,218) as i where public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10',i::text,true)),18::bigint,'fills remaining capacity');
select extensions.is((select count(*) from public.affiliate_favorites),20::bigint,'limit exactly 20');
select extensions.throws_ok($$select public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','999',true)$$,'22023','Favorite limit reached','21st favorite rejected');
select extensions.is(public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','101',true),true,'duplicate at capacity stays idempotent');
select extensions.is(public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','101',false),false,'remove favorite');
select extensions.is(public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','999',true),true,'removed slot can be reused');

reset role;
update public.workspace_members set status='suspended' where workspace_id='f2000000-0000-4000-8000-000000000001' and user_id='f1000000-0000-4000-8000-000000000001';
set local role authenticated;
select extensions.is((select count(*) from public.affiliate_favorites),0::bigint,'suspended member cannot read');
select extensions.throws_ok($$select public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','999',false)$$,'42501','Favorite access denied','suspended member cannot mutate');
reset role;
update public.workspace_members set status='active',role='analyst' where workspace_id='f2000000-0000-4000-8000-000000000001' and user_id='f1000000-0000-4000-8000-000000000001';
set local role authenticated;
select extensions.is((select count(*) from public.affiliate_favorites),0::bigint,'analyst cannot read Garimpo favorites');
select extensions.throws_ok($$select public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','999',false)$$,'42501','Favorite access denied','analyst cannot mutate');
reset role;
update public.workspace_members set role='owner' where workspace_id='f2000000-0000-4000-8000-000000000001' and user_id='f1000000-0000-4000-8000-000000000001';
update public.workspace_hub_entitlements set status='suspended' where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate';
set local role authenticated;
select extensions.is((select count(*) from public.affiliate_favorites),0::bigint,'suspended entitlement cannot read');
select extensions.throws_ok($$select public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','999',true)$$,'42501','Favorite access denied','suspended entitlement cannot mutate');
reset role;
update public.workspace_hub_entitlements set status='active',starts_at=now()-interval '2 days',ends_at=now()-interval '1 day' where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate';
set local role authenticated;
select extensions.is((select count(*) from public.affiliate_favorites),0::bigint,'expired entitlement cannot read');
select extensions.throws_ok($$select public.set_shopee_affiliate_favorite('f2000000-0000-4000-8000-000000000001','10','999',true)$$,'42501','Favorite access denied','expired entitlement cannot mutate');
reset role;
select extensions.is((select count(*) from public.workspace_hub_credit_accounts where workspace_id in ('f2000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000002')),0::bigint,'no wallet created');
select extensions.is((select count(*) from public.workspace_hub_credit_reservations where workspace_id in ('f2000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000002')),0::bigint,'no reservation created');
select extensions.is((select count(*) from public.workspace_hub_credit_ledger where workspace_id in ('f2000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000002')),0::bigint,'no ledger written');
select * from extensions.finish();
rollback;
