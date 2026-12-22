begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(37);
select extensions.ok(to_regclass('public.workspace_hub_entitlements') is not null, 'hub entitlement table exists');
select extensions.ok(to_regclass('public.workspace_hub_credit_accounts') is not null, 'hub credit account table exists');
select extensions.ok(to_regclass('public.workspace_hub_credit_reservations') is not null, 'hub credit reservation table exists');
select extensions.ok(to_regclass('public.workspace_hub_credit_ledger') is not null, 'hub credit ledger table exists');
select extensions.ok(
 (select relrowsecurity from pg_class where oid='public.workspace_hub_entitlements'::regclass)
 and (select relrowsecurity from pg_class where oid='public.workspace_hub_credit_accounts'::regclass)
 and (select relrowsecurity from pg_class where oid='public.workspace_hub_credit_reservations'::regclass)
 and (select relrowsecurity from pg_class where oid='public.workspace_hub_credit_ledger'::regclass),
 'all hub billing tables have RLS enabled');
select extensions.ok(
 has_table_privilege('authenticated','public.workspace_hub_credit_accounts','SELECT')
 and not has_table_privilege('authenticated','public.workspace_hub_credit_accounts','INSERT')
 and not has_table_privilege('authenticated','public.workspace_hub_credit_accounts','UPDATE')
 and not has_table_privilege('authenticated','public.workspace_hub_credit_accounts','DELETE'),
 'authenticated users cannot mutate credit accounts directly');
select extensions.ok(
 not has_table_privilege('anon','public.workspace_hub_entitlements','SELECT')
 and not has_table_privilege('anon','public.workspace_hub_credit_ledger','SELECT'),
 'anonymous users cannot read billing records');
select extensions.ok(
 has_function_privilege('authenticated','public.reserve_hub_action_credits(uuid,text,text,text)','EXECUTE')
 and not has_function_privilege('authenticated','public.reserve_hub_credits(uuid,text,bigint,text)','EXECUTE')
 and not has_function_privilege('authenticated','public.settle_hub_credit_reservation(uuid,text)','EXECUTE')
 and has_function_privilege('service_role','public.settle_hub_action_credit_reservation(uuid,uuid,text,text)','EXECUTE')
 and not has_function_privilege('authenticated','public.settle_hub_action_credit_reservation(uuid,uuid,text,text)','EXECUTE')
 and not has_function_privilege('anon','public.settle_hub_action_credit_reservation(uuid,uuid,text,text)','EXECUTE')
 and not has_function_privilege('anon','public.reserve_hub_action_credits(uuid,text,text,text)','EXECUTE')
 and not has_function_privilege('public','public.reserve_hub_action_credits(uuid,text,text,text)','EXECUTE'),
 'authenticated users can reserve only through server-priced actions');
select extensions.ok(
 has_table_privilege('service_role','public.workspace_hub_credit_ledger','INSERT')
 and not has_table_privilege('service_role','public.workspace_hub_credit_ledger','UPDATE')
 and not has_table_privilege('service_role','public.workspace_hub_credit_ledger','DELETE'),
 'credit ledger is append-only for the service role');

select extensions.ok(
 to_regclass('public.workspace_hub_action_rate_policies') is not null
 and to_regclass('public.workspace_hub_action_rate_buckets') is not null
 and to_regclass('public.workspace_hub_action_rate_attempts') is not null,
 'rate policy, bucket and idempotency tables exist');
select extensions.ok(
 (select relrowsecurity from pg_class where oid='public.workspace_hub_action_rate_policies'::regclass)
 and (select relrowsecurity from pg_class where oid='public.workspace_hub_action_rate_buckets'::regclass)
 and (select relrowsecurity from pg_class where oid='public.workspace_hub_action_rate_attempts'::regclass),
 'all rate-limit tables have RLS enabled');
select extensions.ok(
 not has_table_privilege('authenticated','public.workspace_hub_action_rate_policies','SELECT')
 and not has_table_privilege('authenticated','public.workspace_hub_action_rate_buckets','SELECT')
 and not has_table_privilege('authenticated','public.workspace_hub_action_rate_buckets','INSERT')
 and not has_table_privilege('authenticated','public.workspace_hub_action_rate_attempts','SELECT')
 and has_function_privilege('authenticated','public.consume_hub_action_rate_limit(uuid,text,text,uuid)','EXECUTE')
 and not has_function_privilege('anon','public.consume_hub_action_rate_limit(uuid,text,text,uuid)','EXECUTE'),
 'rate-limit policies and counters are server-only');
select extensions.ok(
 not exists (select 1 from public.workspace_hub_action_rate_policies where is_active),
 'migration does not activate any rate-limit policy');

insert into auth.users (id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_sso_user,is_anonymous)
values ('a1000000-0000-4000-8000-000000000071','authenticated','authenticated','credits-owner@example.invalid','',pg_catalog.now(),'{}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now(),false,false);
update public.legal_document_versions set status='published',is_current=true,published_at=pg_catalog.now()
where document_type in ('terms_of_use','privacy_notice');
insert into public.user_legal_acceptances (user_id,document_version_id,action_type,locale)
select 'a1000000-0000-4000-8000-000000000071'::uuid,d.id,
 case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
from public.legal_document_versions d where d.status='published' and d.is_current=true;

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000071',true);
select pg_catalog.set_config('luminar.test.credit_workspace',public.provision_personal_workspace('affiliate','Credit test')::text,true);
reset role;
insert into public.workspace_hub_entitlements(workspace_id,hub_key,status,plan_code)
values(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','active','test-plan');
insert into public.workspace_hub_action_prices(hub_key,action_key,version,credits_per_use,is_active)
values
 ('seller','affiliate.shopee.garimpo.search',1,1,true),
 ('affiliate','affiliate.shopee.garimpo.search',1,30,true),
 ('affiliate','affiliate.amazon.image.generate',1,30,true),
 ('affiliate','affiliate.shopee.video.grok_lite.generate',2,31,true),
 ('affiliate','affiliate.shopee.video.minimax.generate',2,101,true);

set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000071',true);
select extensions.throws_ok(
 $q$select public.reserve_hub_action_credits(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.image.generate','no-price-0001');$q$,
 '42501','Hub action pricing is not active','inactive draft cannot reserve credits');
select extensions.throws_ok(
 $q$select public.reserve_hub_action_credits(current_setting('luminar.test.credit_workspace')::uuid,'seller','affiliate.shopee.garimpo.search','no-entitlement');$q$,
 '42501','Action does not consume credits','seller cannot reserve credits');
select extensions.throws_ok(
 $q$select public.reserve_hub_action_credits(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.garimpo.search','free-search');$q$,
 '42501','Action does not consume credits','Garimpo ignores even an active price');
select extensions.throws_ok(
 $q$select public.reserve_hub_action_credits(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.amazon.image.generate','free-other');$q$,
 '42501','Action does not consume credits','another marketplace cannot reserve credits');

select extensions.throws_ok(
 $q$select public.consume_hub_action_rate_limit(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.garimpo.search','a2000000-0000-4000-8000-000000000001');$q$,
 '42501','Hub action rate policy is not active','action without an active rate policy fails closed');
reset role;
insert into public.workspace_hub_action_rate_policies(hub_key,action_key,version,max_requests,window_seconds,is_active)
values ('affiliate','affiliate.shopee.garimpo.search',1,2,60,true);
set local role authenticated;
select extensions.is(
 public.consume_hub_action_rate_limit(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.garimpo.search','a2000000-0000-4000-8000-000000000001'),
 true,'first request consumes a rate-limit slot');
select extensions.is(
 public.consume_hub_action_rate_limit(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.garimpo.search','a2000000-0000-4000-8000-000000000001'),
 true,'repeated request ID is idempotent');
select extensions.is(
 public.consume_hub_action_rate_limit(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.garimpo.search','a2000000-0000-4000-8000-000000000002'),
 true,'second distinct request is allowed within the window');
select extensions.is(
 public.consume_hub_action_rate_limit(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.garimpo.search','a2000000-0000-4000-8000-000000000003'),
 false,'request above the configured limit is rejected');
reset role;
select extensions.is(
 (select request_count from public.workspace_hub_action_rate_buckets
  where workspace_id=current_setting('luminar.test.credit_workspace')::uuid
    and hub_key='affiliate' and action_key='affiliate.shopee.garimpo.search'
    and user_id='a1000000-0000-4000-8000-000000000071'),
 2,'atomic bucket count never exceeds the configured maximum');
select extensions.is(
 (select count(*)::integer from public.workspace_hub_action_rate_attempts
  where workspace_id=current_setting('luminar.test.credit_workspace')::uuid
    and hub_key='affiliate' and action_key='affiliate.shopee.garimpo.search'
    and user_id='a1000000-0000-4000-8000-000000000071'),
 2,'only allowed requests are retained as idempotency records');
select extensions.ok(not exists (select 1 from public.workspace_hub_credit_accounts where workspace_id=current_setting('luminar.test.credit_workspace')::uuid), 'search rate limits work without a wallet');
insert into public.workspace_hub_credit_accounts(workspace_id,hub_key,balance_credits)
values(current_setting('luminar.test.credit_workspace')::uuid,'affiliate',100);
insert into public.workspace_hub_action_prices(hub_key,action_key,version,credits_per_use,is_active)
values ('affiliate','affiliate.shopee.image.generate',2,30,true);
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000071',true);

select pg_catalog.set_config('luminar.test.credit_reservation',
 public.reserve_hub_action_credits(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.image.generate','media-job-0001')::text,true);
select extensions.is((select reserved_credits from public.workspace_hub_credit_accounts
 where workspace_id=current_setting('luminar.test.credit_workspace')::uuid and hub_key='affiliate'),
 30::bigint,'reservation atomically increases reserved credits');
select extensions.is(
 public.reserve_hub_action_credits(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.image.generate','media-job-0001')::text,
 current_setting('luminar.test.credit_reservation'),'same idempotency key returns original reservation');
select extensions.throws_ok(
 $q$select public.reserve_hub_action_credits(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.video.grok_lite.generate','media-job-0001');$q$,
 '22023','Idempotency key was already used with different input','idempotency key cannot be reused with a differently priced action');
select extensions.throws_ok(
 $q$select public.reserve_hub_action_credits(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.video.minimax.generate','insufficient-credits');$q$,
 'P0001','Insufficient hub credits','reservation cannot exceed available balance');
set local role service_role;
select pg_catalog.set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.is(public.settle_hub_action_credit_reservation(
 current_setting('luminar.test.credit_reservation')::uuid,
 current_setting('luminar.test.credit_workspace')::uuid,'affiliate','capture'),
 'captured','trusted server capture settles reservation');
select extensions.is(public.settle_hub_action_credit_reservation(
 current_setting('luminar.test.credit_reservation')::uuid,
 current_setting('luminar.test.credit_workspace')::uuid,'affiliate','capture'),
 'captured','repeated trusted capture is idempotent');
reset role;
select extensions.is((select balance_credits from public.workspace_hub_credit_accounts
 where workspace_id=current_setting('luminar.test.credit_workspace')::uuid and hub_key='affiliate'),
 70::bigint,'capture deducts reserved amount exactly once');
select extensions.is((select reserved_credits from public.workspace_hub_credit_accounts
 where workspace_id=current_setting('luminar.test.credit_workspace')::uuid and hub_key='affiliate'),
 0::bigint,'capture releases reserved balance');
select pg_catalog.set_config('luminar.test.release_reservation',
 public.reserve_hub_action_credits(current_setting('luminar.test.credit_workspace')::uuid,'affiliate','affiliate.shopee.image.generate','media-job-0002')::text,true);
set local role service_role;
select pg_catalog.set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.is(public.settle_hub_action_credit_reservation(
 current_setting('luminar.test.release_reservation')::uuid,
 current_setting('luminar.test.credit_workspace')::uuid,'affiliate','release'),
 'released','trusted release settles reservation');
reset role;
select extensions.is((select balance_credits from public.workspace_hub_credit_accounts
 where workspace_id=current_setting('luminar.test.credit_workspace')::uuid and hub_key='affiliate'),
 70::bigint,'release does not deduct balance');
select extensions.is((select count(*)::integer from public.workspace_hub_credit_ledger
 where workspace_id=current_setting('luminar.test.credit_workspace')::uuid and hub_key='affiliate'),
 4,'ledger records reserve, capture and release events once');
set local role authenticated;
select pg_catalog.set_config('request.jwt.claims','{"role":"authenticated","sub":"a1000000-0000-4000-8000-000000000071"}',true);
select extensions.throws_ok(
 $q$select public.settle_hub_action_credit_reservation(current_setting('luminar.test.release_reservation')::uuid,current_setting('luminar.test.credit_workspace')::uuid,'affiliate','capture');$q$,
 '42501','permission denied for function settle_hub_action_credit_reservation','authenticated users cannot settle even a known reservation');
reset role;
select * from extensions.finish();
rollback;
