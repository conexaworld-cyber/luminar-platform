-- Concatenated only in the CI rollback transaction.
create extension if not exists pgtap with schema extensions;
select extensions.no_plan();
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.fal_video_callback_receipts'::regclass)
 and not has_table_privilege('authenticated','luminar_media_internal.fal_video_callback_receipts','SELECT')
 and not has_table_privilege('service_role','luminar_media_internal.fal_video_callback_receipts','INSERT'),'fal receipt private, no direct writes');
select extensions.ok(not has_function_privilege('anon','public.record_shopee_fal_video_callback(text,text,text)','EXECUTE')
 and not has_function_privilege('authenticated','public.record_shopee_fal_video_callback(text,text,text)','EXECUTE')
 and has_function_privilege('service_role','public.record_shopee_fal_video_callback(text,text,text)','EXECUTE'),'fal callback RPC trusted only');

select extensions.is((select mode from luminar_media_internal.recovery_execution_mode),'disabled','recovery modes disabled by default');
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.recovery_execution_mode'::regclass)
 and not has_table_privilege('service_role','luminar_media_internal.recovery_execution_mode','UPDATE')
 and not has_function_privilege('service_role','luminar_media_internal.set_recovery_execution_mode(text,text)','EXECUTE')
 and not has_function_privilege('authenticated','luminar_media_internal.set_recovery_execution_mode(text,text)','EXECUTE'),'mode control owner only');
select extensions.is(luminar_media_internal.set_recovery_execution_mode('disabled','legacy'),true,'explicit offline legacy mode');
select extensions.is(luminar_media_internal.set_recovery_execution_mode('disabled','account'),false,'stale mode compare-and-set rejected');
select extensions.throws_ok($q$select luminar_media_internal.set_recovery_execution_mode('legacy','account')$q$,'22023',null,'no direct mode switch');
select extensions.ok(exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='luminar_private_media_objects_server_only' and permissive='RESTRICTIVE' and cmd='ALL'),'private media object policy restrictive');
select extensions.ok(exists(select 1 from pg_policies where schemaname='storage' and tablename='buckets' and policyname='luminar_private_media_bucket_server_only' and permissive='RESTRICTIVE' and cmd='ALL'),'private media bucket policy restrictive');
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.jobs'::regclass) and
 (select relrowsecurity from pg_class where oid='luminar_media_internal.release_gates'::regclass),'private records have RLS');
select extensions.ok(not has_schema_privilege('authenticated','luminar_media_internal','USAGE') and not has_schema_privilege('anon','luminar_media_internal','USAGE')
 and not has_table_privilege('service_role','luminar_media_internal.jobs','SELECT')
 and not has_table_privilege('service_role','luminar_media_internal.jobs','INSERT'),'no direct job access');
select extensions.ok(has_function_privilege('service_role','public.create_shopee_affiliate_media_job(uuid,uuid,uuid,text,text,text,text,text,text)','EXECUTE')
 and not has_function_privilege('authenticated','public.create_shopee_affiliate_media_job(uuid,uuid,uuid,text,text,text,text,text,text)','EXECUTE')
 and not has_function_privilege('anon','public.create_shopee_affiliate_media_job(uuid,uuid,uuid,text,text,text,text,text,text)','EXECUTE')
 and not has_function_privilege('authenticated','public.reserve_hub_action_credits(uuid,text,text,text)','EXECUTE'),'only trusted job entry, no naked reservation');
select extensions.ok(not exists(select 1 from luminar_media_internal.release_gates where enabled),'disabled by default');
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_sso_user,is_anonymous)
values ('f1000000-0000-4000-8000-000000000001','authenticated','authenticated','media-a@example.invalid','',now(),'{}','{}',now(),now(),false,false),
 ('f1000000-0000-4000-8000-000000000002','authenticated','authenticated','media-b@example.invalid','',now(),'{}','{}',now(),now(),false,false);
insert into auth.sessions(id,user_id,created_at,updated_at) values ('f3000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001',now(),now()),('f3000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002',now(),now());
insert into public.workspaces(id,created_by,name) values ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','Media A'),('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','Media B');
insert into public.workspace_members(workspace_id,user_id,role,status) values ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','owner','active'),('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','owner','active');
insert into public.workspace_hub_entitlements(workspace_id,hub_key,status,plan_code) values ('f2000000-0000-4000-8000-000000000001','affiliate','active','test-plan'),('f2000000-0000-4000-8000-000000000002','affiliate','active','test-plan');
insert into public.workspace_hub_credit_accounts(workspace_id,hub_key,balance_credits) values ('f2000000-0000-4000-8000-000000000001','affiliate',100),('f2000000-0000-4000-8000-000000000002','affiliate',100);
update public.legal_document_versions set status='published',is_current=true,published_at=now() where document_type in ('terms_of_use','privacy_notice');
insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
select 'f1000000-0000-4000-8000-000000000001',d.id,case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
from public.legal_document_versions d where d.status='published' and d.is_current;

set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'42501',null,'browser cannot create paid job');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'42501','Media generation is disabled','default gate denies');
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000002','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'42501','Media access denied','foreign session denied');
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'42501','Media access denied','cross workspace denied');
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','f3000000-0000-4000-8000-000000000002','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'42501','Media access denied','missing legal consent denied');
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','caption',null)$q$,'22023','Invalid media request','caption cannot be billed');
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','video','unknown')$q$,'22023','Invalid media request','unknown model denied');
reset role;
update luminar_media_internal.release_gates set enabled=true where action_key='affiliate.shopee.image.generate';
set local role service_role;
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'42501','Media price is not active','inactive pricing fails closed');
reset role;
insert into public.workspace_hub_action_prices(hub_key,action_key,version,credits_per_use,is_active)
 values ('affiliate','affiliate.shopee.image.generate',2,30,true);
set local role service_role;
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'42501','Media rate policy is not active','no active quota denies');
reset role;
insert into public.workspace_hub_action_rate_policies(hub_key,action_key,version,max_requests,window_seconds,is_active)
 values ('affiliate','affiliate.shopee.image.generate',1,1,60,true);
set local role service_role;
select extensions.is(public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null),'7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9','same key as TypeScript contract');
select extensions.is(public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null),'7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9','identical retry returns original without reserve or quota');
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Changed','TikTok','image',null)$q$,'22023','Media request conflicts with existing job','changed payload cannot share reservation');
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-002','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'42501','Media rate limit exceeded','quota limits new job');
reset role;
select extensions.is((select fingerprint from luminar_media_internal.jobs where job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),'8b166529d881d39f529e87a4f1219d8873680227f4930ae94d98730637426373','fingerprint agrees with Node-compatible serialization');
select extensions.is((select count(*)::integer from luminar_media_internal.jobs),1,'only original job exists');
select extensions.is((select reserved_credits from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),30::bigint,'reserved exactly once');
select extensions.is((select balance_credits from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),100::bigint,'no capture at creation');
select extensions.is((select request_count from public.workspace_hub_action_rate_buckets where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),1,'one quota slot');
select extensions.ok(exists(select 1 from luminar_media_internal.jobs j join public.workspace_hub_credit_reservations r on r.id=j.reservation_id
 join public.workspace_hub_credit_ledger l on l.reservation_id=r.id
 where j.job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9' and j.status='reserved' and j.revision=1 and j.price_version=2 and j.price_credits=30
 and r.workspace_id=j.workspace_id and r.created_by=j.user_id and r.hub_key='affiliate' and r.amount_credits=j.price_credits
 and r.idempotency_key='media:'||j.job_key and r.status='reserved' and l.entry_type='reserve' and l.amount_credits=30),'job reservation and ledger match');

update public.workspace_hub_action_rate_policies set max_requests=8 where action_key='affiliate.shopee.image.generate';
update public.workspace_hub_action_prices set credits_per_use=90 where action_key='affiliate.shopee.image.generate' and version=2;
set local role service_role;
select extensions.is(public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null),'7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9','same request replays original after price change');
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-003','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'P0001','Insufficient hub credits','insufficient balance rolls back');
reset role;
select extensions.is((select request_count from public.workspace_hub_action_rate_buckets where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),1,'failed credit reservation rolls quota back');
select extensions.is((select count(*)::integer from public.workspace_hub_credit_reservations where workspace_id='f2000000-0000-4000-8000-000000000001'),1,'no orphan reservation after failure');
select extensions.is((select count(*)::integer from luminar_media_internal.jobs),1,'no phantom job after failure');
update public.workspace_hub_action_prices set credits_per_use=30 where action_key='affiliate.shopee.image.generate' and version=2;
insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
select 'f1000000-0000-4000-8000-000000000002',d.id,case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
from public.legal_document_versions d where d.status='published' and d.is_current;
set local role service_role;
select extensions.ok(public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','f3000000-0000-4000-8000-000000000002','media-test-001','Fone Bluetooth','Conexão sem fio','TikTok','image',null)<>'7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9','same request key in other workspace isolated');
reset role;
select extensions.is((select reserved_credits from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000002' and hub_key='affiliate'),30::bigint,'second tenant owns its own reserve');
-- Force a legacy key collision after the wallet/rate writes, then verify rollback.
insert into public.workspace_hub_credit_reservations(workspace_id,hub_key,amount_credits,idempotency_key,created_by)
values('f2000000-0000-4000-8000-000000000001','affiliate',30,'media:'||
 pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.array_to_json(array['luminar-media-v1','f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','affiliate','shopee','media-collision'])::text,'UTF8')),'hex'),
 'f1000000-0000-4000-8000-000000000001');
set local role service_role;
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-collision','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'23505',null,'legacy bare reservation collision aborts');
reset role;
select extensions.is((select reserved_credits from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001'),30::bigint,'wallet update rolled back after collision');
select extensions.is((select request_count from public.workspace_hub_action_rate_buckets where workspace_id='f2000000-0000-4000-8000-000000000001'),1,'rate update rolled back after collision');
select extensions.is((select count(*)::integer from luminar_media_internal.jobs),2,'legacy collision does not create job');
update public.workspace_members set role='analyst' where workspace_id='f2000000-0000-4000-8000-000000000002' and user_id='f1000000-0000-4000-8000-000000000002';
set local role service_role;
select extensions.throws_ok($q$select public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','f3000000-0000-4000-8000-000000000002','media-test-004','Fone Bluetooth','Conexão sem fio','TikTok','image',null)$q$,'42501','Media access denied','analyst cannot create job');
reset role;

-- Queue is the existing reserved row. No direct worker capability for browser.
select extensions.ok(not has_function_privilege('authenticated','public.claim_shopee_media_job(text,integer)','EXECUTE')
 and not has_function_privilege('anon','public.list_ready_shopee_media_jobs(integer)','EXECUTE')
 and not has_function_privilege('authenticated','public.expire_shopee_media_claim(text,integer)','EXECUTE')
 and has_function_privilege('service_role','public.claim_shopee_media_job(text,integer)','EXECUTE'),'queue and expiry trusted only');
select extensions.ok((select session_id='f3000000-0000-4000-8000-000000000001' from luminar_media_internal.jobs where job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),'original session bound to reserved job');
select set_config('luminar.test.other_media_key',(select job_key from luminar_media_internal.jobs where workspace_id='f2000000-0000-4000-8000-000000000002'),true);
set local role service_role;
select extensions.throws_ok($q$select * from public.list_ready_shopee_media_jobs(101)$q$,'22023','Invalid batch size','bounded queue scan');
select extensions.is((select count(*)::integer from public.list_ready_shopee_media_jobs(10)),2,'reserved rows discoverable by worker');
select extensions.ok((public.claim_shopee_media_job('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',1)->>'claimToken') is not null,'first claim issues durable token');
select extensions.ok(public.claim_shopee_media_job('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',1) is null,'same revision cannot claim twice');
select extensions.is(public.expire_shopee_media_claim('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',2),false,'fresh claims cannot expire prematurely');
select extensions.ok(public.claim_shopee_media_job(current_setting('luminar.test.other_media_key'),1) is null,'revoked actor cannot dispatch');
reset role;
select extensions.is((select status from luminar_media_internal.jobs where job_key=current_setting('luminar.test.other_media_key')),'release_pending','revoked role requires job-bound release');
select set_config('luminar.test.media_claim',(select claim_token::text from luminar_media_internal.jobs where job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),true);
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.dispatches'::regclass) and
 (select relrowsecurity from pg_class where oid='luminar_media_internal.assets'::regclass) and
 not has_table_privilege('service_role','luminar_media_internal.assets','INSERT') and
 not has_table_privilege('service_role','luminar_media_internal.dispatches','UPDATE'),'private registry no direct writes');
select extensions.ok(not has_function_privilege('authenticated','public.begin_shopee_media_dispatch(text,uuid,text)','EXECUTE') and
 not has_function_privilege('anon','public.register_shopee_media_asset(text,integer,uuid,uuid,text,text,bigint,text)','EXECUTE') and
 not has_function_privilege('authenticated','public.get_shopee_media_verification_context(text,uuid)','EXECUTE'),'registry RPCs trusted only');
set local role service_role;
select extensions.throws_ok($q$select public.begin_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9','fa300000-0000-4000-8000-000000000001','synthetic')$q$,'42501','Media claim does not match','wrong claim cannot begin dispatch');
select extensions.is(public.begin_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid,'synthetic'),true,'only first dispatch intent permits submit');
select extensions.is(public.begin_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid,'synthetic'),false,'intent replay never resubmits');
select extensions.throws_ok($q$select public.begin_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid,'different')$q$,'22023','Media dispatch conflicts','provider cannot switch after intent');
select extensions.ok(public.get_shopee_media_verification_context('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid) is null,'unbound request has no verifier context');
reset role;
update luminar_media_internal.jobs set claim_expires_at=clock_timestamp()-interval '1 second' where job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9';
set local role service_role;
select extensions.throws_ok($q$select public.bind_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',2,current_setting('luminar.test.media_claim')::uuid,'synthetic','result-one')$q$,'22023','Media dispatch review required','expired lease cannot bypass review before state transition');
select extensions.is(public.expire_shopee_media_claim('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',2),true,'expired lease requires reconciliation');
select extensions.is(public.expire_shopee_media_claim('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',2),false,'expiry is idempotent');
select extensions.ok(public.claim_shopee_media_job('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',1) is null,'expired claim cannot dispatch again');
select extensions.is((select count(*)::integer from public.list_ready_shopee_media_jobs(10)),0,'uncertain and release-pending jobs absent from queue');
reset role;
select extensions.is((select status from luminar_media_internal.jobs where job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),'reconciliation_required','unknown dispatch durable state');
select extensions.is((select reserved_credits from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),30::bigint,'unknown result holds reservation');


-- Synthetic proofs only; actual provider verification/storage integration is pending.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.outcomes'::regclass)
 and not has_table_privilege('service_role','luminar_media_internal.outcomes','SELECT')
 and not has_table_privilege('service_role','luminar_media_internal.outcomes','INSERT'),'private outcome evidence has no direct access');
select extensions.ok(not has_function_privilege('authenticated','public.record_verified_shopee_media_outcome(text,integer,uuid,uuid,text,text,uuid)','EXECUTE')
 and not has_function_privilege('anon','public.settle_shopee_media_job(text,integer)','EXECUTE')
 and not has_function_privilege('authenticated','public.settle_shopee_media_job(text,integer)','EXECUTE')
 and not has_function_privilege('service_role','public.settle_hub_action_credit_reservation(uuid,uuid,text,text)','EXECUTE')
 and has_function_privilege('service_role','public.settle_shopee_media_job(text,integer)','EXECUTE'),'only job-bound trusted settlement');
select set_config('luminar.test.media_claim',(select claim_token::text from luminar_media_internal.jobs where job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),true);
set local role service_role;
select extensions.throws_ok($q$select public.settle_shopee_media_job('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3)$q$,'22023','Media outcome not ready for settlement','unknown outcome cannot settle');
select extensions.is(public.get_shopee_media_recovery_snapshot('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),null::jsonb,'unbound request cannot be recovered automatically');
select extensions.is((select count(*) from public.list_shopee_media_recovery_jobs(100,null) where job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),0::bigint,'unbound job excluded');
select extensions.throws_ok($q$select * from public.list_shopee_media_recovery_jobs(101,null)$q$,'22023','Invalid media recovery page','page bounded');
select extensions.throws_ok($q$select * from public.list_shopee_media_recovery_jobs(1,'invalid')$q$,'22023','Invalid media recovery page','cursor validated');
select extensions.is(public.get_shopee_media_recovery_snapshot(repeat('0',64)),null::jsonb,'unknown key has no snapshot');
select extensions.ok(not has_function_privilege('anon','public.get_shopee_media_recovery_snapshot(text)','EXECUTE') and not has_function_privilege('authenticated','public.get_shopee_media_recovery_snapshot(text)','EXECUTE') and has_function_privilege('service_role','public.get_shopee_media_recovery_snapshot(text)','EXECUTE'),'snapshot trusted only');
select extensions.ok(not has_function_privilege('anon','public.list_shopee_media_recovery_jobs(integer,text)','EXECUTE') and not has_function_privilege('authenticated','public.list_shopee_media_recovery_jobs(integer,text)','EXECUTE') and has_function_privilege('service_role','public.list_shopee_media_recovery_jobs(integer,text)','EXECUTE'),'listing trusted only');
select extensions.throws_ok($q$select public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,'fa300000-0000-4000-8000-000000000001','fa100000-0000-4000-8000-000000000001','verified_output_stored',repeat('a',64),'fa200000-0000-4000-8000-000000000001')$q$,'42501','Media claim does not match','wrong claim cannot record result');
select extensions.throws_ok($q$select public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',2,current_setting('luminar.test.media_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_output_stored',repeat('a',64),'fa200000-0000-4000-8000-000000000001')$q$,'22023','Media outcome revision or state mismatch','outdated dispatch revision rejected');
select extensions.throws_ok($q$select public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_output_stored',repeat('a',64),null)$q$,'22023','Invalid media outcome evidence','success requires private asset reference');
select extensions.throws_ok($q$select public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_no_output',repeat('a',64),'fa200000-0000-4000-8000-000000000001')$q$,'22023','Invalid media outcome evidence','no-output cannot include asset');
select extensions.throws_ok($q$select public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_output_stored',repeat('a',64),'fa200000-0000-4000-8000-000000000001')$q$,'22023','Media request not bound','unbound dispatch cannot settle');
select extensions.throws_ok($q$select public.bind_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',2,current_setting('luminar.test.media_claim')::uuid,'synthetic','result-one')$q$,'22023','Media dispatch revision or state mismatch','stale revision cannot bind');
select extensions.ok(not has_function_privilege('anon','public.reconcile_shopee_media_dispatch(text,uuid,text,text,uuid,text,text)','EXECUTE') and not has_function_privilege('authenticated','public.reconcile_shopee_media_dispatch(text,uuid,text,text,uuid,text,text)','EXECUTE') and has_function_privilege('service_role','public.reconcile_shopee_media_dispatch(text,uuid,text,text,uuid,text,text)','EXECUTE'),'review RPC service only');
select extensions.ok(not has_table_privilege('service_role','luminar_media_internal.dispatch_reconciliations','INSERT') and not has_table_privilege('service_role','luminar_media_internal.dispatch_reconciliations','UPDATE') and not has_table_privilege('authenticated','luminar_media_internal.dispatch_reconciliations','SELECT'),'review evidence private, no direct writes');
select extensions.throws_ok($q$select public.bind_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'synthetic','result-one')$q$,'22023','Media dispatch review required','late binding requires review evidence');
select extensions.throws_ok($q$select public.reconcile_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9','fa300000-0000-4000-8000-000000000001','synthetic','result-one','fa900000-0000-4000-8000-000000000001',repeat('e',64),'provider_support')$q$,'42501','Media claim does not match','review cannot bind wrong claim');
select extensions.throws_ok($q$select public.reconcile_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid,'different','result-one','fa900000-0000-4000-8000-000000000001',repeat('e',64),'provider_support')$q$,'22023','Media dispatch not registered','review cannot switch engine');
select extensions.throws_ok($q$select public.reconcile_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid,'synthetic','result-one','fa900000-0000-4000-8000-000000000001','bad','provider_support')$q$,'22023','Invalid dispatch review evidence','review requires valid evidence digest');
select extensions.throws_ok($q$select public.reconcile_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid,'synthetic','result-one','fa900000-0000-4000-8000-000000000001',repeat('e',64),'timeout')$q$,'22023','Invalid dispatch review evidence','timeout is not evidence');
select extensions.is(public.get_shopee_media_recovery_snapshot('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),null::jsonb,'rejected evidence leaves dispatch unbound');
select extensions.is(public.reconcile_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid,'synthetic','result-one','fa900000-0000-4000-8000-000000000001',repeat('e',64),'provider_support'),true,'review and late request associated atomically');
select extensions.is(public.reconcile_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid,'synthetic','result-one','fa900000-0000-4000-8000-000000000001',repeat('e',64),'provider_support'),false,'exact reviewed evidence replay is idempotent');
select extensions.throws_ok($q$select public.reconcile_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid,'synthetic','result-one','fa900000-0000-4000-8000-000000000001',repeat('f',64),'provider_support')$q$,'22023','Media dispatch review conflicts','review evidence cannot be replaced');
reset role;
select extensions.is((select count(*) from luminar_media_internal.dispatch_reconciliations where job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9' and evidence_sha256=repeat('e',64) and review_id='fa900000-0000-4000-8000-000000000001'::uuid),1::bigint,'one durable review');
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.dispatch_reconciliations'::regclass),'review table uses RLS');
select extensions.is((select reserved_credits from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),30::bigint,'review does not settle reservation');
set local role service_role;
select extensions.is(public.get_shopee_media_recovery_snapshot('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9')->>'kind','verify','bound request snapshot');
select extensions.is(public.get_shopee_media_recovery_snapshot('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9')->'context',public.get_shopee_media_verification_context('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid),'verification binding matches registry');
select extensions.is((select count(*) from public.list_shopee_media_recovery_jobs(100,null) where job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),1::bigint,'bound job selectable');
select extensions.is((select count(*) from public.list_shopee_media_recovery_jobs(100,'7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9') where job_key<='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),0::bigint,'exclusive keyset cursor');
select extensions.is(public.bind_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'synthetic','result-one'),false,'exact binding replay');
select extensions.throws_ok($q$select public.bind_shopee_media_dispatch('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'synthetic','result-two')$q$,'22023','Media request conflicts','request cannot be replaced');
select extensions.is(public.get_shopee_media_verification_context('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid)->>'requestId','result-one','verifier gets durable association');
select extensions.is(public.get_shopee_media_verification_context('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid)->>'revision','3','verifier gets current revision');
select extensions.ok(public.get_shopee_media_verification_context('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9','fa300000-0000-4000-8000-000000000001') is null,'wrong claim cannot read verifier context');
select extensions.throws_ok($q$select public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_output_stored',repeat('a',64),'fa200000-0000-4000-8000-000000000001')$q$,'22023','Media asset not registered for job','unregistered asset cannot capture');
select extensions.throws_ok($q$select public.register_shopee_media_asset('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa200000-0000-4000-8000-000000000001','output-one',repeat('d',64),20,'video/mp4')$q$,'22023','Media asset exceeds job format or size','wrong asset format blocked');
select extensions.throws_ok($q$select public.register_shopee_media_asset('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa200000-0000-4000-8000-000000000001','output-one',repeat('d',64),10485761,'image/png')$q$,'22023','Media asset exceeds job format or size','oversize asset blocked');
select extensions.is(public.register_shopee_media_asset('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa200000-0000-4000-8000-000000000001','output-one',repeat('d',64),20,'image/png'),
'f2000000-0000-4000-8000-000000000001/f1000000-0000-4000-8000-000000000001/'||'7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'||'/'||repeat('d',64)||'.png','asset path derived from tenant and hash');
select extensions.ok(public.register_shopee_media_asset('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa200000-0000-4000-8000-000000000001','output-one',repeat('d',64),20,'image/png') is not null,'identical asset replay');
select extensions.throws_ok($q$select public.register_shopee_media_asset('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa200000-0000-4000-8000-000000000001','output-one',repeat('e',64),20,'image/png')$q$,'22023','Media asset conflicts','immutable registration cannot overwrite');
select extensions.is(public.get_shopee_media_asset_context('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',current_setting('luminar.test.media_claim')::uuid)->>'sha256',repeat('d',64),'recovery reads registered metadata');
select extensions.ok(public.get_shopee_media_asset_context('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9','fa300000-0000-4000-8000-000000000001') is null,'wrong claim cannot read asset metadata');
select extensions.throws_ok($q$select public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_no_output',repeat('a',64),null)$q$,'22023','Media absence conflicts with registered asset','registered asset prevents contradictory release');
select extensions.is(public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_output_stored',repeat('a',64),'fa200000-0000-4000-8000-000000000001'),'capture_pending','verified output moves reconciled job to capture pending');
select extensions.is(public.get_shopee_media_recovery_snapshot('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),jsonb_build_object('kind','settle','job',jsonb_build_object('jobKey','7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9','status','capture_pending','revision',4,'releaseOutcome',null)),'pending snapshot minimizes proof fields');
select extensions.is(public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_output_stored',repeat('a',64),'fa200000-0000-4000-8000-000000000001'),'capture_pending','exact proof replay does not create duplicate');
select extensions.throws_ok($q$select public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_output_stored',repeat('b',64),'fa200000-0000-4000-8000-000000000001')$q$,'22023','Media outcome conflicts with recorded proof','changed proof is rejected');
reset role;
select extensions.is((select balance_credits from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),100::bigint,'recording proof alone does not capture');
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000001","session_id":"f3000000-0000-4000-8000-000000000001"}',true);
select extensions.ok(public.get_shopee_media_library_asset('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001') is null,'library denies registered but unsettled artifact');
select extensions.is((select "creditState" from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "jobKey"='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),'reserved','verified output pending capture still holds credits');
select extensions.is((select count(*) from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',null,null,50)),0::bigint,'library omits pending capture');
reset role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
set local role service_role;
select extensions.is(public.settle_shopee_media_job('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',4),'succeeded','capture settles job and ledger atomically');
select extensions.is(public.get_shopee_media_recovery_snapshot('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),jsonb_build_object('kind','terminal','job',jsonb_build_object('jobKey','7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9','status','succeeded','revision',5)),'terminal snapshot for ledger replay');
select extensions.is((select count(*) from public.list_shopee_media_recovery_jobs(100,null) where job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),0::bigint,'terminal job excluded from list');
select extensions.is(public.settle_shopee_media_job('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',4),'succeeded','same settlement replay is idempotent');
select extensions.is(public.record_verified_shopee_media_outcome('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3,current_setting('luminar.test.media_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_output_stored',repeat('a',64),'fa200000-0000-4000-8000-000000000001'),'succeeded','same proof replay returns terminal state');
select extensions.throws_ok($q$select public.settle_shopee_media_job('7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9',3)$q$,'22023','Media settlement revision mismatch','wrong settlement revision rejected');
select extensions.is(public.settle_shopee_media_job(current_setting('luminar.test.other_media_key'),2),'cancelled','pre-dispatch cancellation releases reservation');
select extensions.is(public.settle_shopee_media_job(current_setting('luminar.test.other_media_key'),2),'cancelled','release retry idempotent');
reset role;
select extensions.is((select balance_credits::text||':'||reserved_credits::text from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),'70:0','capture debits exactly once');
select extensions.is((select balance_credits::text||':'||reserved_credits::text from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000002' and hub_key='affiliate'),'100:0','release restores available amount without debit');
select extensions.is((select count(*)::integer from public.workspace_hub_credit_ledger l join luminar_media_internal.jobs j on j.reservation_id=l.reservation_id where j.job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9' and l.entry_type='capture' and l.amount_credits=-30),1,'one capture ledger receipt');
select extensions.is((select count(*)::integer from public.workspace_hub_credit_ledger l join luminar_media_internal.jobs j on j.reservation_id=l.reservation_id where j.job_key=current_setting('luminar.test.other_media_key') and l.entry_type='release' and l.amount_credits=30),1,'one release ledger receipt');

set local role service_role;
select set_config('luminar.test.failure_key',public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-failure','Fone Bluetooth','Conexão sem fio','TikTok','image',null),true);
select set_config('luminar.test.failure_claim',(public.claim_shopee_media_job(current_setting('luminar.test.failure_key'),1)->>'claimToken'),true);
select extensions.is(public.begin_shopee_media_dispatch(current_setting('luminar.test.failure_key'),current_setting('luminar.test.failure_claim')::uuid,'synthetic'),true,'failure dispatch intent');
select extensions.throws_ok($q$select public.bind_shopee_media_dispatch(current_setting('luminar.test.failure_key'),2,current_setting('luminar.test.failure_claim')::uuid,'synthetic','result-one')$q$,'23505',null,'provider request cannot be reused across jobs');
select extensions.throws_ok($q$select public.register_shopee_media_asset(current_setting('luminar.test.failure_key'),2,current_setting('luminar.test.failure_claim')::uuid,'fa200000-0000-4000-8000-000000000001','output-three',repeat('d',64),20,'image/png')$q$,'22023','Media request not bound','asset requires bound request');
select extensions.is(public.bind_shopee_media_dispatch(current_setting('luminar.test.failure_key'),2,current_setting('luminar.test.failure_claim')::uuid,'synthetic','result-failure'),true,'failure request binding');
select extensions.throws_ok($q$select public.record_verified_shopee_media_outcome(current_setting('luminar.test.failure_key'),2,current_setting('luminar.test.failure_claim')::uuid,'fa100000-0000-4000-8000-000000000001','verified_no_output',repeat('b',64),null)$q$,'23505',null,'duplicate event cannot settle another job');
select extensions.is(public.record_verified_shopee_media_outcome(current_setting('luminar.test.failure_key'),2,current_setting('luminar.test.failure_claim')::uuid,'fa100000-0000-4000-8000-000000000002','verified_no_output',repeat('b',64),null),'release_pending','definitive no output can release');
select extensions.is(public.settle_shopee_media_job(current_setting('luminar.test.failure_key'),3),'failed','verified failure releases only original reservation');
select extensions.is(public.settle_shopee_media_job(current_setting('luminar.test.failure_key'),3),'failed','failure settlement replay idempotent');
select set_config('luminar.test.cancel_key',public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','media-test-cancel','Fone Bluetooth','Conexão sem fio','TikTok','image',null),true);
select set_config('luminar.test.cancel_claim',(public.claim_shopee_media_job(current_setting('luminar.test.cancel_key'),1)->>'claimToken'),true);
select extensions.is(public.begin_shopee_media_dispatch(current_setting('luminar.test.cancel_key'),current_setting('luminar.test.cancel_claim')::uuid,'synthetic'),true,'cancel dispatch intent');
select extensions.is(public.bind_shopee_media_dispatch(current_setting('luminar.test.cancel_key'),2,current_setting('luminar.test.cancel_claim')::uuid,'synthetic','result-cancel'),true,'cancel request binding');
select extensions.is(public.record_verified_shopee_media_outcome(current_setting('luminar.test.cancel_key'),2,current_setting('luminar.test.cancel_claim')::uuid,'fa100000-0000-4000-8000-000000000003','verified_provider_cancelled',repeat('c',64),null),'release_pending','provider cancellation proof recorded');
select extensions.is(public.settle_shopee_media_job(current_setting('luminar.test.cancel_key'),3),'cancelled','verified provider cancellation releases');
reset role;
select extensions.is((select balance_credits::text||':'||reserved_credits::text from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),'70:0','both no-output cases preserve balance and release credit hold');
select extensions.is((select count(*)::integer from luminar_media_internal.outcomes),3,'one proof per claimed completed job');

-- Global recovery admission is trusted-only, disabled and private.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.recovery_admission'::regclass)
 and not has_table_privilege('service_role','luminar_media_internal.recovery_admission','SELECT')
 and not has_table_privilege('service_role','luminar_media_internal.recovery_admission','UPDATE')
 and not has_table_privilege('authenticated','luminar_media_internal.recovery_admission','SELECT'),'admission row private even for service role');
select extensions.ok(not has_function_privilege('anon','public.acquire_shopee_media_recovery_admission()','EXECUTE')
 and not has_function_privilege('authenticated','public.acquire_shopee_media_recovery_admission()','EXECUTE')
 and not has_function_privilege('authenticated','public.complete_shopee_media_recovery_admission(uuid,text,text)','EXECUTE')
 and has_function_privilege('service_role','public.acquire_shopee_media_recovery_admission()','EXECUTE'),'trusted admission RPC grants');
set local role authenticated;
select extensions.throws_ok($q$select public.acquire_shopee_media_recovery_admission()$q$,'42501',null,'browser cannot acquire');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.ok(public.acquire_shopee_media_recovery_admission() is null,'disabled admission denies');
reset role;
update luminar_media_internal.recovery_admission set enabled=true;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('luminar.test.admission_token',public.acquire_shopee_media_recovery_admission()->>'token',true);
select extensions.ok(current_setting('luminar.test.admission_token')::uuid is not null,'first worker admitted');
select extensions.ok(public.acquire_shopee_media_recovery_admission() is null,'second worker excluded');
select extensions.is(public.complete_shopee_media_recovery_admission('f9000000-0000-4000-8000-000000000001','sweep',null),false,'foreign token cannot release');
select extensions.throws_ok($q$select public.complete_shopee_media_recovery_admission(current_setting('luminar.test.admission_token')::uuid,'page',null)$q$,'22023',null,'page must advance cursor');
reset role;
update luminar_media_internal.recovery_admission set acquired_at=clock_timestamp()-interval '2 days';
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.ok(public.acquire_shopee_media_recovery_admission() is null,'elapsed time never authorizes takeover');
select extensions.is(public.complete_shopee_media_recovery_admission(current_setting('luminar.test.admission_token')::uuid,'page',repeat('a',64)),true,'exact token persists page cursor and releases');
select extensions.ok(public.acquire_shopee_media_recovery_admission() is null,'global cooldown blocks acquisition');
reset role;
select extensions.ok((select token is null and after_key=repeat('a',64) and next_eligible_at>clock_timestamp() from luminar_media_internal.recovery_admission),'cursor and cooldown committed together');
update luminar_media_internal.recovery_admission set next_eligible_at=clock_timestamp()-interval '1 second';
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('luminar.test.admission_next',public.acquire_shopee_media_recovery_admission()::text,true);
select extensions.is(current_setting('luminar.test.admission_next')::jsonb->>'after',repeat('a',64),'next worker resumes persisted cursor');
select extensions.ok((current_setting('luminar.test.admission_next')::jsonb->>'token')<>current_setting('luminar.test.admission_token'),'fresh token fences earlier worker');
select extensions.is(public.complete_shopee_media_recovery_admission(current_setting('luminar.test.admission_token')::uuid,'sweep',null),false,'stale worker cannot release current slot');
select extensions.throws_ok($q$select public.complete_shopee_media_recovery_admission((current_setting('luminar.test.admission_next')::jsonb->>'token')::uuid,'page',repeat('a',64))$q$,'22023',null,'cursor cannot regress or repeat');
select extensions.throws_ok($q$select public.complete_shopee_media_recovery_admission((current_setting('luminar.test.admission_next')::jsonb->>'token')::uuid,'unavailable',null)$q$,'22023',null,'unavailability cannot skip cursor');
select extensions.is(public.complete_shopee_media_recovery_admission((current_setting('luminar.test.admission_next')::jsonb->>'token')::uuid,'unavailable',repeat('a',64)),true,'unknown page retains cursor with backoff');
reset role;
select extensions.ok((select failures=1 and after_key=repeat('a',64) and next_eligible_at>clock_timestamp()+interval '20 seconds' from luminar_media_internal.recovery_admission),'first failure backoff persisted');
update luminar_media_internal.recovery_admission set next_eligible_at=clock_timestamp()-interval '1 second',failures=5;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('luminar.test.admission_last',public.acquire_shopee_media_recovery_admission()->>'token',true);
select extensions.is(public.complete_shopee_media_recovery_admission(current_setting('luminar.test.admission_last')::uuid,'unavailable',repeat('a',64)),true,'backoff saturates');
reset role;
select extensions.ok((select failures=5 and next_eligible_at<=clock_timestamp()+interval '300 seconds' and next_eligible_at>clock_timestamp()+interval '290 seconds' from luminar_media_internal.recovery_admission),'backoff capped at five minutes');
update luminar_media_internal.recovery_admission set next_eligible_at=clock_timestamp()-interval '1 second';
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('luminar.test.admission_end',public.acquire_shopee_media_recovery_admission()->>'token',true);
reset role;
update luminar_media_internal.recovery_admission set enabled=false;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.is(public.complete_shopee_media_recovery_admission(current_setting('luminar.test.admission_end')::uuid,'sweep',null),true,'owner can complete after gate closes');
reset role;
select extensions.ok((select token is null and after_key is null and failures=0 and not enabled and next_eligible_at>clock_timestamp()+interval '50 seconds' from luminar_media_internal.recovery_admission),'completed sweep resets cursor and failure count');


-- Incident reset: direct database-owner only, no public or service RPC.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.recovery_admission_incidents'::regclass)
  and not has_table_privilege('service_role','luminar_media_internal.recovery_admission_incidents','SELECT')
  and not has_table_privilege('service_role','luminar_media_internal.recovery_admission_incidents','INSERT')
  and not has_table_privilege('authenticated','luminar_media_internal.recovery_admission_incidents','SELECT'),'incident history private');
select extensions.ok(not has_function_privilege('anon','luminar_media_internal.recover_orphaned_admission(uuid,text,text,text,timestamptz)','EXECUTE')
  and not has_function_privilege('authenticated','luminar_media_internal.recover_orphaned_admission(uuid,text,text,text,timestamptz)','EXECUTE')
  and not has_function_privilege('service_role','luminar_media_internal.recover_orphaned_admission(uuid,text,text,text,timestamptz)','EXECUTE')
  and to_regprocedure('public.recover_orphaned_admission(uuid,text,text,text,timestamptz)') is null,'no API role or public wrapper');
update luminar_media_internal.recovery_admission set enabled=true,after_key=repeat('b',64),failures=2,next_eligible_at=clock_timestamp()-interval '1 second';
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('luminar.test.orphan_token',public.acquire_shopee_media_recovery_admission()->>'token',true);
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',repeat('a',64),repeat('e',64),'worker_terminated',clock_timestamp())$q$,'42501',null,'service worker forbidden from administrative reset');
reset role;
select set_config('luminar.test.orphan_hash',encode(sha256(convert_to(current_setting('luminar.test.orphan_token'),'UTF8')),'hex'),true);
select set_config('luminar.test.orphan_stopped',clock_timestamp()::text,true);
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',current_setting('luminar.test.orphan_hash'),repeat('e',64),'worker_terminated',current_setting('luminar.test.orphan_stopped')::timestamptz)$q$,'55000','Pause recovery admission first','must pause before reset');
update luminar_media_internal.recovery_admission set enabled=false;
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',current_setting('luminar.test.orphan_hash'),'bad','worker_terminated',clock_timestamp())$q$,'22023',null,'evidence digest required');
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',current_setting('luminar.test.orphan_hash'),repeat('e',64),'timeout',clock_timestamp())$q$,'22023',null,'elapsed time not a reason');
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',current_setting('luminar.test.orphan_hash'),repeat('e',64),'worker_terminated',clock_timestamp()-interval '1 day')$q$,'22023',null,'termination before acquisition invalid');
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',current_setting('luminar.test.orphan_hash'),repeat('e',64),'worker_terminated',clock_timestamp()+interval '1 day')$q$,'22023',null,'future termination invalid');
select extensions.is(luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',repeat('a',64),repeat('e',64),'worker_terminated',clock_timestamp()),'stale','wrong slot cannot reset');
select extensions.is((select count(*)::integer from luminar_media_internal.recovery_admission_incidents),0,'rejected requests leave no successful recovery history');
select extensions.is(luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',current_setting('luminar.test.orphan_hash'),repeat('e',64),'worker_terminated',current_setting('luminar.test.orphan_stopped')::timestamptz),'recovered','authorized paused incident recovery');
select extensions.ok((select token is null and acquired_at is null and not enabled and after_key=repeat('b',64) and failures=2 and next_eligible_at>clock_timestamp()+interval '50 seconds' from luminar_media_internal.recovery_admission),'reset leaves gate closed preserves cursor and backoff');
select extensions.ok((select slot_sha256=current_setting('luminar.test.orphan_hash') and evidence_sha256=repeat('e',64) and database_actor='postgres' and preserved_after_key=repeat('b',64) and slot_acquired_at<=stopped_at and stopped_at<=recorded_at from luminar_media_internal.recovery_admission_incidents where incident_id='f9100000-0000-4000-8000-000000000001'),'incident records digest, actor, evidence and timestamps');
select extensions.throws_ok($q$update luminar_media_internal.recovery_admission_incidents set reason='lost_response_worker_terminated'$q$,'55000',null,'incident update blocked');
select extensions.throws_ok($q$delete from luminar_media_internal.recovery_admission_incidents$q$,'55000',null,'incident delete blocked');
select extensions.throws_ok($q$truncate luminar_media_internal.recovery_admission_incidents$q$,'55000',null,'incident truncate blocked');
select extensions.is(luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',current_setting('luminar.test.orphan_hash'),repeat('e',64),'worker_terminated',current_setting('luminar.test.orphan_stopped')::timestamptz),'already_recovered','exact incident replay idempotent');
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',current_setting('luminar.test.orphan_hash'),repeat('f',64),'worker_terminated',current_setting('luminar.test.orphan_stopped')::timestamptz)$q$,'22023',null,'conflicting evidence replay rejected');
update luminar_media_internal.recovery_admission set enabled=true,next_eligible_at=clock_timestamp()-interval '1 second';
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('luminar.test.after_orphan',public.acquire_shopee_media_recovery_admission()->>'token',true);
select extensions.is(public.complete_shopee_media_recovery_admission(current_setting('luminar.test.orphan_token')::uuid,'sweep',null),false,'old worker cannot complete new slot');
reset role;
select extensions.is(luminar_media_internal.recover_orphaned_admission('f9100000-0000-4000-8000-000000000001',current_setting('luminar.test.orphan_hash'),repeat('e',64),'worker_terminated',current_setting('luminar.test.orphan_stopped')::timestamptz),'already_recovered','old incident replay cannot reset new worker');
select extensions.ok((select token=current_setting('luminar.test.after_orphan')::uuid and enabled and after_key=repeat('b',64) from luminar_media_internal.recovery_admission),'new slot intact');
select extensions.is((select count(*)::integer from luminar_media_internal.recovery_admission_incidents),1,'single durable incident');
-- A live global pilot token must drain before account mode can open.
select extensions.is(luminar_media_internal.set_recovery_execution_mode('legacy','disabled'),true,'stop new global admissions');
select extensions.throws_ok($q$select luminar_media_internal.set_recovery_execution_mode('disabled','account')$q$,'55000',null,'live global token prevents activation');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.ok(public.acquire_shopee_media_recovery_admission() is null,'disabled mode denies legacy acquire');
select extensions.is(public.complete_shopee_media_recovery_admission(current_setting('luminar.test.after_orphan')::uuid,'sweep',null),true,'global token drains while disabled');
reset role;
select extensions.is(luminar_media_internal.set_recovery_execution_mode('disabled','account'),true,'open account mode after drain');
update luminar_media_internal.recovery_admission set next_eligible_at=clock_timestamp()-interval '1 second';


select extensions.is((select balance_credits::text||':'||reserved_credits::text from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),'70:0','administrative reset does not alter credits');


-- Independent account controls, not subscription catalog values.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.generation_capacity'::regclass)
  and not has_table_privilege('service_role','luminar_media_internal.generation_capacity','SELECT')
  and not has_table_privilege('service_role','luminar_media_internal.generation_capacity','UPDATE')
  and not has_table_privilege('authenticated','luminar_media_internal.generation_capacity','SELECT')
  and not has_table_privilege('service_role','luminar_media_internal.generation_user_admission','UPDATE'),'capacity policy and account fences are private');
select extensions.ok((select user_limit=3 from luminar_media_internal.generation_capacity),'conservative pilot defaults');
select extensions.ok(not exists(select 1 from information_schema.columns where table_schema='luminar_media_internal' and table_name='generation_capacity' and column_name in ('global_limit','workspace_limit')),'no global or workspace capacity column');
select extensions.ok(not has_function_privilege('authenticated','public.list_ready_shopee_media_jobs_for_user(uuid,integer)','EXECUTE'),'account-specific worker list is not browser accessible');
select extensions.throws_ok($q$update luminar_media_internal.generation_capacity set user_limit=0$q$,'23514',null,'user cap positive');
-- Same actor in two workspaces, two actors in each workspace.
update public.workspace_members set role='owner' where workspace_id='f2000000-0000-4000-8000-000000000002' and user_id='f1000000-0000-4000-8000-000000000002';
insert into public.workspace_members(workspace_id,user_id,role,status) values
 ('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000001','member','active'),
 ('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002','member','active');
update public.workspace_hub_action_rate_policies set max_requests=100 where action_key='affiliate.shopee.image.generate';
update luminar_media_internal.generation_capacity set user_limit=1;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('luminar.test.cap_a1',public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','cap-test-a1','Produto ficticio','Beneficio sintetico','TikTok','image',null),true);
select set_config('luminar.test.cap_a2',public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001','cap-test-a2','Produto ficticio','Beneficio sintetico','TikTok','image',null),true);
select set_config('luminar.test.cap_b1',public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002','f3000000-0000-4000-8000-000000000002','cap-test-b1','Produto ficticio','Beneficio sintetico','TikTok','image',null),true);
select set_config('luminar.test.cap_b2',public.create_shopee_affiliate_media_job('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','f3000000-0000-4000-8000-000000000002','cap-test-b2','Produto ficticio','Beneficio sintetico','TikTok','image',null),true);
reset role;
delete from luminar_media_internal.generation_capacity;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.ok(public.claim_shopee_media_job(current_setting('luminar.test.cap_a1'),1) is null,'missing capacity policy fails closed');
reset role;
insert into luminar_media_internal.generation_capacity(user_limit) values (1);
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('luminar.test.cap_a1_token',public.claim_shopee_media_job(current_setting('luminar.test.cap_a1'),1)->>'claimToken',true);
select extensions.ok(current_setting('luminar.test.cap_a1_token')::uuid is not null,'first actor admitted');
select extensions.ok(public.claim_shopee_media_job(current_setting('luminar.test.cap_a2'),1) is null,'same user capped across workspaces despite free workspace');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.ok((public.claim_shopee_media_job(current_setting('luminar.test.cap_b1'),1)->>'claimToken') is not null,'different account admitted in same workspace');
select extensions.ok(public.claim_shopee_media_job(current_setting('luminar.test.cap_b2'),1) is null,'only the second accounts own allowance is saturated');
select extensions.is((select array_agg(job_key) from public.list_ready_shopee_media_jobs_for_user('f1000000-0000-4000-8000-000000000001',100)),array[current_setting('luminar.test.cap_a2')],'account A list independent of account B');
select extensions.is((select array_agg(job_key) from public.list_ready_shopee_media_jobs_for_user('f1000000-0000-4000-8000-000000000002',100)),array[current_setting('luminar.test.cap_b2')],'account B list independent of account A');
reset role;
select extensions.ok((select count(*)=2 from luminar_media_internal.jobs where job_key in (current_setting('luminar.test.cap_a2'),current_setting('luminar.test.cap_b2')) and status='reserved' and revision=1 and claim_token is null),'saturated jobs remain queued unchanged');
select extensions.is((select balance_credits::text||':'||reserved_credits::text from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),'70:60','admission never debits or releases reserved credits');
select extensions.is((select balance_credits::text||':'||reserved_credits::text from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000002' and hub_key='affiliate'),'100:60','other workspace reservation unchanged');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.is(public.begin_shopee_media_dispatch(current_setting('luminar.test.cap_a1'),current_setting('luminar.test.cap_a1_token')::uuid,'synthetic'),true,'synthetic intent');
select extensions.is(public.bind_shopee_media_dispatch(current_setting('luminar.test.cap_a1'),2,current_setting('luminar.test.cap_a1_token')::uuid,'synthetic','capacity-result'),true,'synthetic receipt bound');
select extensions.ok(exists(select 1 from public.list_shopee_media_account_recovery_jobs('f1000000-0000-4000-8000-000000000001',100,null) where job_key=current_setting('luminar.test.cap_a1')),'bound job listed in own account');
select extensions.ok(not exists(select 1 from public.list_shopee_media_account_recovery_jobs('f1000000-0000-4000-8000-000000000002',100,null) where job_key=current_setting('luminar.test.cap_a1')),'foreign job excluded from account page');
reset role;
update luminar_media_internal.jobs set claim_expires_at=clock_timestamp()-interval '1 second' where job_key=current_setting('luminar.test.cap_a1');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.is(public.expire_shopee_media_claim(current_setting('luminar.test.cap_a1'),2),true,'expired job moves to reconciliation');
select extensions.ok(public.claim_shopee_media_job(current_setting('luminar.test.cap_a2'),1) is null,'expired unresolved claim still consumes capacity');
select extensions.is(public.record_verified_shopee_media_outcome(current_setting('luminar.test.cap_a1'),3,current_setting('luminar.test.cap_a1_token')::uuid,'fa100000-0000-4000-8000-000000000099','verified_no_output',repeat('e',64),null),'release_pending','synthetic no-output proof recorded');
select extensions.ok(public.claim_shopee_media_job(current_setting('luminar.test.cap_a2'),1) is null,'claimed release pending still consumes capacity');
select extensions.is(public.settle_shopee_media_job(current_setting('luminar.test.cap_a1'),4),'failed','terminal settlement frees capacity');
select extensions.ok((public.claim_shopee_media_job(current_setting('luminar.test.cap_a2'),1)->>'claimToken') is not null,'previously blocked user resumes after terminal settlement');
reset role;
select extensions.is((select balance_credits::text||':'||reserved_credits::text from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),'70:30','only verified settlement releases original reservation');
select extensions.ok((select count(*)=2 from luminar_media_internal.jobs where claim_token is not null and status in ('dispatching','reconciliation_required','capture_pending','release_pending')),'capacity occupancy derives from durable states');


-- Account recovery lanes: private provisioning, separate token/cursor/cooldown.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.account_recovery_admission'::regclass)
 and not has_table_privilege('service_role','luminar_media_internal.account_recovery_admission','UPDATE')
 and not has_function_privilege('authenticated','public.acquire_shopee_media_account_recovery_admission(uuid)','EXECUTE')
 and not has_function_privilege('authenticated','public.get_shopee_media_account_recovery_snapshot(uuid,text)','EXECUTE')
 and not has_function_privilege('anon','public.list_shopee_media_account_recovery_jobs(uuid,integer,text)','EXECUTE'),'account recovery is private');
select extensions.is(luminar_media_internal.provision_account_recovery_lane('f1000000-0000-4000-8000-000000000001'),true,'owner provisions account A disabled');
select extensions.is(luminar_media_internal.provision_account_recovery_lane('f1000000-0000-4000-8000-000000000002'),true,'owner provisions account B disabled');
select extensions.is(luminar_media_internal.provision_account_recovery_lane('f1000000-0000-4000-8000-000000000001'),false,'provision idempotent');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.ok(public.acquire_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000001') is null,'account recovery disabled by default');
select extensions.throws_ok($q$select luminar_media_internal.set_recovery_execution_mode('account','disabled')$q$,'42501',null,'worker cannot switch modes');
select extensions.throws_ok($q$select public.list_shopee_media_recovery_jobs(10,null)$q$,'55000',null,'legacy scan blocked in account mode');
select extensions.throws_ok($q$select public.get_shopee_media_recovery_snapshot(repeat('0',64))$q$,'55000',null,'legacy snapshot blocked in account mode');
select extensions.ok(public.acquire_shopee_media_recovery_admission() is null,'legacy admission blocked in account mode');
reset role;
update luminar_media_internal.account_recovery_admission set enabled=true;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('luminar.test.account_a_token',public.acquire_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000001')->>'token',true);
select extensions.ok(current_setting('luminar.test.account_a_token')::uuid is not null,'account A acquires');
select extensions.ok(public.acquire_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000001') is null,'same account cannot acquire twice');
select set_config('luminar.test.account_b_token',public.acquire_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000002')->>'token',true);
select extensions.ok(current_setting('luminar.test.account_b_token')::uuid is not null,'account B acquires independently despite held A');
select extensions.is(public.complete_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000002',current_setting('luminar.test.account_a_token')::uuid,'sweep',null),false,'cross-account token cannot complete');
select extensions.is(public.complete_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000001',current_setting('luminar.test.account_a_token')::uuid,'page',repeat('a',64)),true,'A advances only its cursor');
select extensions.is(public.complete_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000002',current_setting('luminar.test.account_b_token')::uuid,'unavailable',null),true,'B keeps its cursor on unavailable');
select extensions.ok(public.acquire_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000001') is null,'A cooldown durable');
select extensions.is(public.get_shopee_media_account_recovery_snapshot('f1000000-0000-4000-8000-000000000001',current_setting('luminar.test.cap_a1'))->>'kind','terminal','own settled snapshot visible');
select extensions.ok(public.get_shopee_media_account_recovery_snapshot('f1000000-0000-4000-8000-000000000002',current_setting('luminar.test.cap_a1')) is null,'foreign snapshot hidden');
reset role;
select extensions.ok((select after_key=repeat('a',64) and failures=0 and token is null from luminar_media_internal.account_recovery_admission where user_id='f1000000-0000-4000-8000-000000000001'),'A cursor persisted');
select extensions.ok((select after_key is null and failures=1 and token is null and next_eligible_at>clock_timestamp() from luminar_media_internal.account_recovery_admission where user_id='f1000000-0000-4000-8000-000000000002'),'B failure independent');

-- Scoped video RPC access is private and does not claim image jobs.
select extensions.ok(not has_function_privilege('anon','public.claim_shopee_account_video_job(uuid,text,integer)','EXECUTE')
 and not has_function_privilege('authenticated','public.claim_shopee_account_video_job(uuid,text,integer)','EXECUTE')
 and not has_function_privilege('authenticated','public.begin_shopee_account_video_dispatch(uuid,text,uuid,text)','EXECUTE')
 and not has_function_privilege('authenticated','public.bind_shopee_account_video_dispatch(uuid,text,integer,uuid,text,text)','EXECUTE')
 and has_function_privilege('service_role','public.claim_shopee_account_video_job(uuid,text,integer)','EXECUTE'),'only trusted video event coordinator has RPC access');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.ok(public.claim_shopee_account_video_job('f1000000-0000-4000-8000-000000000002',current_setting('luminar.test.cap_b2'),1) is null,'video worker cannot claim reserved image');
select extensions.throws_ok($q$select public.begin_shopee_account_video_dispatch('f1000000-0000-4000-8000-000000000001',current_setting('luminar.test.cap_a1'),current_setting('luminar.test.cap_a1_token')::uuid,'grok-imagine-video-1.5-lite')$q$,'42501',null,'image cannot be assigned video provider');
select extensions.throws_ok($q$select public.bind_shopee_account_video_dispatch('f1000000-0000-4000-8000-000000000002',current_setting('luminar.test.cap_a1'),2,current_setting('luminar.test.cap_a1_token')::uuid,'grok-imagine-video-1.5-lite','wrong')$q$,'42501',null,'foreign binding denied');
reset role;
-- Durable video delivery never selects image or terminal jobs.
select extensions.ok(not has_function_privilege('authenticated','public.take_due_shopee_account_video_events(uuid,integer)','EXECUTE')
 and not has_function_privilege('anon','public.list_due_shopee_video_accounts(uuid,integer)','EXECUTE')
 and has_function_privilege('service_role','public.take_due_shopee_account_video_events(uuid,integer)','EXECUTE'),'only trusted worker can discover/deliver video events');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.is((select count(*)::integer from public.take_due_shopee_account_video_events('f1000000-0000-4000-8000-000000000002',3)),0,'reserved image excluded');
select extensions.is((select count(*)::integer from public.list_due_shopee_video_accounts(null,100)),0,'image-only accounts excluded from repair discovery');
select extensions.throws_ok($q$select * from public.take_due_shopee_account_video_events(null,3)$q$,'22023',null,'missing account rejected');
select extensions.throws_ok($q$select * from public.take_due_shopee_account_video_events('f1000000-0000-4000-8000-000000000002',11)$q$,'22023',null,'oversized due page rejected');
select extensions.throws_ok($q$select * from public.list_due_shopee_video_accounts(null,0)$q$,'22023',null,'invalid discovery page rejected');
reset role;

-- Account-only administrative recovery: never expose the token or reset a
-- different lane. No expiry-based takeover, no paid work, no credit action.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.account_recovery_admission_incidents'::regclass)
 and not has_table_privilege('service_role','luminar_media_internal.account_recovery_admission_incidents','SELECT')
 and not has_function_privilege('service_role','luminar_media_internal.recover_orphaned_account_admission(uuid,uuid,text,text,text,timestamptz)','EXECUTE')
 and not has_function_privilege('service_role','luminar_media_internal.provision_account_recovery_lane(uuid)','EXECUTE'),'incident and provisioning owner-only');
update luminar_media_internal.account_recovery_admission set next_eligible_at=clock_timestamp()-interval '1 second';
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('luminar.test.lane_orphan_token',public.acquire_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000001')->>'token',true);
select set_config('luminar.test.lane_other_token',public.acquire_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000002')->>'token',true);
select extensions.ok(current_setting('luminar.test.lane_orphan_token')::uuid is not null and current_setting('luminar.test.lane_other_token')::uuid is not null,'both accounts hold independent tokens');
reset role;
select set_config('luminar.test.lane_orphan_hash',encode(sha256(convert_to(current_setting('luminar.test.lane_orphan_token')::uuid::text,'UTF8')),'hex'),true);
select set_config('luminar.test.lane_orphan_stopped',clock_timestamp()::text,true);
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_account_admission('f1000000-0000-4000-8000-000000000001','f9100000-0000-4000-8000-000000000002',current_setting('luminar.test.lane_orphan_hash'),repeat('e',64),'worker_terminated',current_setting('luminar.test.lane_orphan_stopped')::timestamptz)$q$,'55000',null,'must pause only target account first');
select extensions.is(luminar_media_internal.recover_orphaned_account_admission('f1000000-0000-4000-8000-000000000002','f9100000-0000-4000-8000-000000000002',current_setting('luminar.test.lane_orphan_hash'),repeat('e',64),'worker_terminated',current_setting('luminar.test.lane_orphan_stopped')::timestamptz),'stale','foreign account token cannot be recovered');
update luminar_media_internal.account_recovery_admission set enabled=false,failures=2,next_eligible_at=clock_timestamp()+interval '5 minutes' where user_id='f1000000-0000-4000-8000-000000000001';
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_account_admission('f1000000-0000-4000-8000-000000000001','f9100000-0000-4000-8000-000000000002',current_setting('luminar.test.lane_orphan_hash'),repeat('e',64),'worker_terminated',clock_timestamp()+interval '1 day')$q$,'22023',null,'future account termination rejected');
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_account_admission('f1000000-0000-4000-8000-000000000001','f9100000-0000-4000-8000-000000000002',current_setting('luminar.test.lane_orphan_hash'),repeat('e',64),'worker_terminated','2000-01-01'::timestamptz)$q$,'22023',null,'pre-acquisition termination rejected');
select extensions.is(luminar_media_internal.recover_orphaned_account_admission('f1000000-0000-4000-8000-000000000001','f9100000-0000-4000-8000-000000000002',repeat('b',64),repeat('e',64),'worker_terminated',current_setting('luminar.test.lane_orphan_stopped')::timestamptz),'stale','incorrect digest does not reset account');
select extensions.is(luminar_media_internal.recover_orphaned_account_admission('f1000000-0000-4000-8000-000000000001','f9100000-0000-4000-8000-000000000002',current_setting('luminar.test.lane_orphan_hash'),repeat('e',64),'worker_terminated',current_setting('luminar.test.lane_orphan_stopped')::timestamptz),'recovered','only paused account recovered');
select extensions.is(luminar_media_internal.recover_orphaned_account_admission('f1000000-0000-4000-8000-000000000001','f9100000-0000-4000-8000-000000000002',current_setting('luminar.test.lane_orphan_hash'),repeat('e',64),'worker_terminated',current_setting('luminar.test.lane_orphan_stopped')::timestamptz),'already_recovered','exact incident replay');
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_account_admission('f1000000-0000-4000-8000-000000000001','f9100000-0000-4000-8000-000000000002',current_setting('luminar.test.lane_orphan_hash'),repeat('f',64),'worker_terminated',current_setting('luminar.test.lane_orphan_stopped')::timestamptz)$q$,'22023',null,'changed evidence rejected');
select extensions.throws_ok($q$select luminar_media_internal.recover_orphaned_account_admission('f1000000-0000-4000-8000-000000000002','f9100000-0000-4000-8000-000000000002',current_setting('luminar.test.lane_orphan_hash'),repeat('e',64),'worker_terminated',current_setting('luminar.test.lane_orphan_stopped')::timestamptz)$q$,'22023',null,'incident ID cannot be replayed against different account');
select extensions.ok((select token is null and acquired_at is null and not enabled and after_key=repeat('a',64) and failures=2 and next_eligible_at>clock_timestamp()+interval '4 minutes' from luminar_media_internal.account_recovery_admission where user_id='f1000000-0000-4000-8000-000000000001'),'A cursor/failure/longer cooldown preserved, remains closed');
select extensions.ok((select token=current_setting('luminar.test.lane_other_token')::uuid and enabled and failures=1 from luminar_media_internal.account_recovery_admission where user_id='f1000000-0000-4000-8000-000000000002'),'B token and state unmodified');
select extensions.ok((select user_id='f1000000-0000-4000-8000-000000000001' and slot_sha256=current_setting('luminar.test.lane_orphan_hash') and evidence_sha256=repeat('e',64) and database_actor='postgres' and preserved_after_key=repeat('a',64) from luminar_media_internal.account_recovery_admission_incidents where incident_id='f9100000-0000-4000-8000-000000000002'),'audit binds exact account and evidence');
select extensions.throws_ok($q$update luminar_media_internal.account_recovery_admission_incidents set reason='lost_response_worker_terminated'$q$,'55000',null,'account incident update blocked');
select extensions.throws_ok($q$delete from luminar_media_internal.account_recovery_admission_incidents$q$,'55000',null,'account incident delete blocked');
select extensions.throws_ok($q$truncate luminar_media_internal.account_recovery_admission_incidents$q$,'55000',null,'account incident truncate blocked');
select extensions.is(luminar_media_internal.set_recovery_execution_mode('account','disabled'),true,'account mode closes with live B');
select extensions.throws_ok($q$select luminar_media_internal.set_recovery_execution_mode('disabled','legacy')$q$,'55000',null,'live individual token prevents legacy activation');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.is(public.complete_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000001',current_setting('luminar.test.lane_orphan_token')::uuid,'sweep',null),false,'old account token cannot complete');
select extensions.is(public.complete_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000002',current_setting('luminar.test.lane_other_token')::uuid,'sweep',null),true,'B completes while A paused');
select extensions.ok(public.acquire_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000001') is null,'A stays closed');
reset role;
select extensions.is(luminar_media_internal.provision_account_recovery_lane('f1000000-0000-4000-8000-000000000001'),false,'provision never reopens existing account');
select extensions.is((select balance_credits::text||':'||reserved_credits::text from public.workspace_hub_credit_accounts where workspace_id='f2000000-0000-4000-8000-000000000001' and hub_key='affiliate'),'70:30','account incident leaves wallet untouched');

select extensions.is(luminar_media_internal.set_recovery_execution_mode('disabled','legacy'),true,'legacy mode opens only after all account tokens drain');
update luminar_media_internal.account_recovery_admission set next_eligible_at=clock_timestamp()-interval '1 second' where user_id='f1000000-0000-4000-8000-000000000002';
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.ok(public.acquire_shopee_media_account_recovery_admission('f1000000-0000-4000-8000-000000000002') is null,'legacy mode denies account acquisition');
select extensions.throws_ok($q$select public.list_shopee_media_account_recovery_jobs('f1000000-0000-4000-8000-000000000002',10,null)$q$,'55000',null,'legacy mode denies account scan');
reset role;
select extensions.is(luminar_media_internal.set_recovery_execution_mode('legacy','disabled'),true,'fixture closes mode');
-- Private library: authenticating as a workspace member never reveals another account's asset.
select extensions.ok(not has_function_privilege('anon','public.list_shopee_media_creation_history(uuid,integer)','EXECUTE')
 and not has_function_privilege('service_role','public.list_shopee_media_creation_history(uuid,integer)','EXECUTE')
 and has_function_privilege('authenticated','public.list_shopee_media_creation_history(uuid,integer)','EXECUTE'),'creation history user JWT only');

select extensions.ok(not has_schema_privilege('authenticated','luminar_media_internal','USAGE')
 and not has_function_privilege('authenticated','luminar_media_library.visible_assets(uuid,uuid,timestamptz,uuid,integer,text)','EXECUTE')
 and not has_function_privilege('anon','public.list_shopee_media_library(uuid,timestamptz,uuid,integer,text)','EXECUTE')
 and not has_function_privilege('service_role','public.get_shopee_media_library_asset(uuid,uuid)','EXECUTE'),'library surface narrowly granted');
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000001","session_id":"f3000000-0000-4000-8000-000000000001"}',true);
select extensions.ok(exists(select 1 from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "jobKey"='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9' and status='succeeded' and format='image'),'own completed job visible');
select extensions.is((select "assetId" from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "jobKey"='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),'fa200000-0000-4000-8000-000000000001'::uuid,'completed history points to exact authorized asset');
select extensions.is((select "creditState" from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "jobKey"='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),'captured','history confirms one captured receipt');
select extensions.is((select "creditState" from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "jobKey"=current_setting('luminar.test.failure_key')),'released','verified failure restores reserved credits');
select extensions.is((select "creditState" from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "jobKey"=current_setting('luminar.test.cancel_key')),'released','verified provider cancellation releases credits');
select extensions.ok(not exists(select 1 from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where status<>'succeeded' and "assetId" is not null),'all non-completed statuses hide asset');
select extensions.ok((select count(*) from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',1))=1,'history bounded to requested count');
select extensions.throws_ok($q$select * from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',21)$q$,'22023',null,'excessive history page denied');
select extensions.throws_ok($q$select * from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000099',20)$q$,'42501',null,'workspace spoof rejected for history');
select extensions.ok(not exists(select 1 from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) h where to_jsonb(h) ?| array['benefit','prompt','provider','claimToken','reservationId','price','objectPath','userId']),'history excludes private worker and billing metadata');
select extensions.is(public.get_shopee_media_library_asset('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001')->>'assetId','fa200000-0000-4000-8000-000000000001','own captured artifact accessible');
select extensions.ok(not (public.get_shopee_media_library_asset('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001') ?| array['objectPath','claimToken','provider','requestId','signedUrl']),'descriptor excludes secrets and paths');
select extensions.ok(exists(select 1 from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',null,null,50) where "assetId"='fa200000-0000-4000-8000-000000000001'),'own settled artifact listed');
select extensions.ok(exists(select 1 from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',null,null,50,'imagens') where "assetId"='fa200000-0000-4000-8000-000000000001'),'image filter includes own captured PNG');
select extensions.ok(not exists(select 1 from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',null,null,50,'videos') where mime<>'video/mp4'),'video filter excludes images before limit');
select extensions.throws_ok($q$select * from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',null,null,1,'other')$q$,'22023',null,'invalid format filter rejected');
select extensions.throws_ok($q$select * from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',null,null,1,null)$q$,'22023',null,'null format filter rejected');
select extensions.ok(public.get_shopee_media_library_asset('f2000000-0000-4000-8000-000000000002','fa200000-0000-4000-8000-000000000001') is null,'workspace spoof denied');
select extensions.throws_ok($q$select * from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',null,null,51)$q$,'22023',null,'library page bounded');
select extensions.throws_ok($q$select * from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',now(),null,1)$q$,'22023',null,'partial cursor rejected');
select extensions.ok(not exists(select 1 from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',(select "registeredAt" from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',null,null,50) where "assetId"='fa200000-0000-4000-8000-000000000001'),'fa200000-0000-4000-8000-000000000001',50) where "assetId"='fa200000-0000-4000-8000-000000000001'),'cursor excludes previously delivered asset');
reset role;
-- Extra receipt must not be presented as a verified charge. Only this
-- rollback-only postgres fixture can introduce and remove the corrupt event.
insert into public.workspace_hub_credit_ledger(workspace_id,hub_key,entry_type,amount_credits,reservation_id,idempotency_key)
select j.workspace_id,'affiliate','capture',-j.price_credits,j.reservation_id,'fixture-duplicate-credit-receipt'
from luminar_media_internal.jobs j where j.job_key='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000001","session_id":"f3000000-0000-4000-8000-000000000001"}',true);
select extensions.ok(exists(select 1 from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "jobKey"='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9' and "creditState"='unverified' and "assetId" is null),'conflicting ledger receipt suppresses confirmed credit state and download');
reset role;
delete from public.workspace_hub_credit_ledger where idempotency_key='fixture-duplicate-credit-receipt';
-- Deliberately corrupt metadata in the disposable fixture. The completed job
-- remains visible, but its file is withheld by the shared library policy.
update luminar_media_internal.assets set object_path='fixture-invalid-history-path'
  where asset_id='fa200000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000001","session_id":"f3000000-0000-4000-8000-000000000001"}',true);
select extensions.ok(exists(select 1 from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "jobKey"='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9' and status='succeeded' and "assetId" is null),'invalid private path hides asset without hiding job');
reset role;
update luminar_media_internal.assets a set object_path=j.workspace_id::text||'/'||j.user_id::text||'/'||j.job_key||'/'||a.sha256||'.png'
  from luminar_media_internal.jobs j where a.job_key=j.job_key and a.asset_id='fa200000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000002","session_id":"f3000000-0000-4000-8000-000000000002"}',true);
select extensions.ok(public.get_shopee_media_library_asset('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001') is null,'same workspace other member cannot read A asset');
select extensions.ok(not exists(select 1 from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "jobKey"='7e937aa4b383a6fe141cc07bc287797846b93bbf82f23c7218fa3003afb64ed9'),'same workspace member cannot see A history');
select extensions.ok(not exists(select 1 from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "assetId"='fa200000-0000-4000-8000-000000000001'),'same workspace member cannot see A asset ID in history');
select extensions.ok(exists(select 1 from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20) where "jobKey"=current_setting('luminar.test.cap_b1')),'member B sees own job in the shared workspace');
select extensions.ok(not exists(select 1 from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000002',20) where "jobKey"=current_setting('luminar.test.cap_a2')),'member B cannot see A in second workspace');


select extensions.ok(not exists(select 1 from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',null,null,50) where "assetId"='fa200000-0000-4000-8000-000000000001'),'same workspace other member cannot list A asset');
select extensions.ok(not exists(select 1 from public.list_shopee_media_library('f2000000-0000-4000-8000-000000000001',null,null,50,'imagens') where "assetId"='fa200000-0000-4000-8000-000000000001'),'filtered history cannot expose another member asset');
reset role;
update auth.sessions set not_after=now()-interval '1 second' where id='f3000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000001","session_id":"f3000000-0000-4000-8000-000000000001"}',true);
select extensions.ok(public.get_shopee_media_library_asset('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001') is null,'expired session denied');
select extensions.throws_ok($q$select * from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20)$q$,'42501',null,'history: expired session denied');
reset role;
update auth.sessions set not_after=null where id='f3000000-0000-4000-8000-000000000001';
update public.workspace_members set role='analyst' where workspace_id='f2000000-0000-4000-8000-000000000001' and user_id='f1000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000001","session_id":"f3000000-0000-4000-8000-000000000001"}',true);
select extensions.ok(public.get_shopee_media_library_asset('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001') is null,'analyst role denied');
select extensions.throws_ok($q$select * from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20)$q$,'42501',null,'history: analyst role denied');
reset role;
update public.workspace_members set role='owner' where workspace_id='f2000000-0000-4000-8000-000000000001' and user_id='f1000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000001","session_id":"f3000000-0000-4000-8000-000000000001"}',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000001","session_id":"invalid"}',true);
select extensions.ok(public.get_shopee_media_library_asset('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001') is null,'malformed session denied without exception');
select extensions.throws_ok($q$select * from public.list_shopee_media_creation_history('f2000000-0000-4000-8000-000000000001',20)$q$,'42501',null,'history: malformed session denied without exception');
reset role;


-- Download budget is a technical guard, not credits or a shared workspace gate.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_library.download_budget'::regclass)
  and not has_table_privilege('authenticated','luminar_media_library.download_budget','SELECT,INSERT,UPDATE,DELETE')
  and not has_table_privilege('service_role','luminar_media_library.download_budget','SELECT,INSERT,UPDATE,DELETE')
  and not has_function_privilege('authenticated','luminar_media_library.consume_download_budget(uuid,bigint)','EXECUTE')
  and not has_function_privilege('service_role','luminar_media_library.consume_download_budget(uuid,bigint)','EXECUTE')
  and not has_function_privilege('anon','public.admit_shopee_media_library_download(uuid,uuid)','EXECUTE')
  and not has_function_privilege('service_role','public.admit_shopee_media_library_download(uuid,uuid)','EXECUTE'),'budget private, RPC authenticated-only');
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000001","session_id":"f3000000-0000-4000-8000-000000000001"}',true);
select extensions.is(public.admit_shopee_media_library_download('f2000000-0000-4000-8000-000000000002','fa200000-0000-4000-8000-000000000001'),'denied','spoof never reserves quota');
select extensions.is(public.admit_shopee_media_library_download('f2000000-0000-4000-8000-000000000001',null),'denied','missing asset never reserves quota');
reset role;
select extensions.is((select count(*) from luminar_media_library.download_budget),0::bigint,'no quota rows for denied requests');
set local role authenticated;
select extensions.is(public.admit_shopee_media_library_download('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001'),'allowed','owned asset admits download');
reset role;
select extensions.is((select admitted_bytes from luminar_media_library.download_budget where user_id='f1000000-0000-4000-8000-000000000001'),
  (select byte_length from luminar_media_internal.assets where asset_id='fa200000-0000-4000-8000-000000000001'),'charges exact registered bytes, no caller size');
update luminar_media_library.download_budget set requests=11,window_started_at=clock_timestamp() where user_id='f1000000-0000-4000-8000-000000000001';
set local role authenticated;
select extensions.is(public.admit_shopee_media_library_download('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001'),'allowed','twelfth download permitted');
select extensions.is(public.admit_shopee_media_library_download('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001'),'limited','thirteenth denied');
select extensions.is(public.admit_shopee_media_library_download('f2000000-0000-4000-8000-000000000002','fa200000-0000-4000-8000-000000000001'),'denied','limited account still cannot inspect foreign asset');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000002","session_id":"f3000000-0000-4000-8000-000000000002"}',true);
select extensions.is(public.admit_shopee_media_library_download('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001'),'denied','same workspace foreign member denied before budget');
reset role;
select extensions.is((select count(*) from luminar_media_library.download_budget),1::bigint,'foreign member uses no quota');
-- Test the owner-only primitive on another fixture account independently.
select extensions.is(luminar_media_library.consume_download_budget('f1000000-0000-4000-8000-000000000002',52428800),true,'different account admitted despite A at count cap');
select extensions.is(luminar_media_library.consume_download_budget('f1000000-0000-4000-8000-000000000002',52428800),true,'second 50 MiB permitted');
select extensions.is(luminar_media_library.consume_download_budget('f1000000-0000-4000-8000-000000000002',1),false,'byte cap independently enforced');
select extensions.is((select requests from luminar_media_library.download_budget where user_id='f1000000-0000-4000-8000-000000000002'),2,'denial does not increase request counter');
select extensions.throws_ok($q$select luminar_media_library.consume_download_budget('f1000000-0000-4000-8000-000000000002',0)$q$,'22023',null,'invalid byte amount denied');
update luminar_media_library.download_budget set window_started_at=clock_timestamp()-interval '61 seconds' where user_id='f1000000-0000-4000-8000-000000000002';
select extensions.is(luminar_media_library.consume_download_budget('f1000000-0000-4000-8000-000000000002',1),true,'new window admits without scheduled cleanup');
select extensions.is((select requests::text||':'||admitted_bytes::text from luminar_media_library.download_budget where user_id='f1000000-0000-4000-8000-000000000002'),'1:1','window resets one account only');
select extensions.is((select requests from luminar_media_library.download_budget where user_id='f1000000-0000-4000-8000-000000000001'),12,'other account budget remains capped');
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"f1000000-0000-4000-8000-000000000001","session_id":"invalid"}',true);
select extensions.is(public.admit_shopee_media_library_download('f2000000-0000-4000-8000-000000000001','fa200000-0000-4000-8000-000000000001'),'denied','malformed session denied even when quota exhausted');
reset role;


-- Application delivery slots: only trusted service can open/close, two per account.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_delivery.account_slots'::regclass)
  and not has_schema_privilege('authenticated','luminar_media_delivery','USAGE')
  and not has_table_privilege('service_role','luminar_media_delivery.account_slots','SELECT,INSERT,UPDATE,DELETE')
  and not has_function_privilege('authenticated','public.acquire_shopee_media_delivery_slot(uuid,uuid)','EXECUTE')
  and not has_function_privilege('authenticated','public.release_shopee_media_delivery_slot(uuid,uuid)','EXECUTE')
  and not has_function_privilege('anon','public.acquire_shopee_media_delivery_slot(uuid,uuid)','EXECUTE')
  and has_function_privilege('service_role','public.acquire_shopee_media_delivery_slot(uuid,uuid)','EXECUTE'),'delivery service-only RPC and protected rows');
set local role authenticated;
select extensions.throws_ok($q$select public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000001')$q$,'42501',null,'authenticated cannot acquire service slot');
select extensions.throws_ok($q$select public.release_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000001')$q$,'42501',null,'authenticated cannot release service slot');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000001'),true,'first delivery slot');
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000001'),false,'duplicate active token rejected');
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000002'),true,'second delivery slot');
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000003'),false,'third delivery denied for A only');
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000002','dc000000-0000-4000-8000-000000000004'),true,'B independent of A capacity');
select extensions.is(public.release_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000002','dc000000-0000-4000-8000-000000000001'),false,'foreign token cannot release B');
reset role;
update luminar_media_delivery.account_slots set acquired_a=clock_timestamp()-interval '1 day',acquired_b=clock_timestamp()-interval '1 day' where user_id='f1000000-0000-4000-8000-000000000001';
set local role service_role;
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000003'),false,'old slots never recycled by time');
select extensions.is(public.release_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000001'),true,'exact token releases slot');
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000003'),true,'replacement admitted');
select extensions.is(public.release_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000001'),false,'stale release does not clear replacement');
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000005'),false,'replacement still occupies slot');
select extensions.is(public.release_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000003'),true,'release replacement');
select extensions.is(public.release_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000002'),true,'release second slot');
select extensions.is(public.release_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000002'),false,'repeat release harmless');
reset role;
select extensions.is((select (token_a is null and token_b is null) from luminar_media_delivery.account_slots where user_id='f1000000-0000-4000-8000-000000000001'),true,'A drained');
select extensions.is((select token_a::text from luminar_media_delivery.account_slots where user_id='f1000000-0000-4000-8000-000000000002'),'dc000000-0000-4000-8000-000000000004','B remains held');
select extensions.is((select requests from luminar_media_library.download_budget where user_id='f1000000-0000-4000-8000-000000000001'),12,'slots do not mutate byte budget');
-- Recovery is direct-owner only, revision fenced and auditable.
select extensions.ok(not has_function_privilege('service_role','luminar_media_delivery.set_account_pause(uuid,bigint,boolean)','EXECUTE') and not has_function_privilege('authenticated','luminar_media_delivery.recover_orphaned_slot(uuid,bigint,uuid,text,text,text,timestamptz)','EXECUTE') and not has_function_privilege('service_role','luminar_media_delivery.recover_orphaned_slot(uuid,bigint,uuid,text,text,text,timestamptz)','EXECUTE') and not has_table_privilege('service_role','luminar_media_delivery.recovery_incidents','SELECT,INSERT,UPDATE,DELETE') and not has_table_privilege('authenticated','luminar_media_delivery.pause_events','SELECT,INSERT,UPDATE,DELETE'),'private recovery controls and evidence');
set local role service_role;
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000010'),true,'recoverable first slot');
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000011'),true,'healthy second slot');
select extensions.throws_ok($q$select luminar_media_delivery.set_account_pause('f1000000-0000-4000-8000-000000000001',0,true)$q$,'42501',null,'service cannot pause');
reset role;
select set_config('luminar.test_delivery_stopped',clock_timestamp()::text,true);
select extensions.throws_ok($q$select luminar_media_delivery.recover_orphaned_slot('f1000000-0000-4000-8000-000000000001',1,'dd000000-0000-4000-8000-000000000001',encode(sha256(convert_to('dc000000-0000-4000-8000-000000000010','UTF8')),'hex'),repeat('a',64),'worker_terminated',current_setting('luminar.test_delivery_stopped')::timestamptz)$q$,'55000',null,'must pause first');
select extensions.is(luminar_media_delivery.set_account_pause('f1000000-0000-4000-8000-000000000001',0,true),true,'pause account revision one');
select extensions.is(luminar_media_delivery.set_account_pause('f1000000-0000-4000-8000-000000000001',0,false),false,'stale resume rejected');
set local role service_role;
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000012'),false,'paused account cannot acquire');
select extensions.throws_ok($q$select luminar_media_delivery.recover_orphaned_slot('f1000000-0000-4000-8000-000000000001',1,'dd000000-0000-4000-8000-000000000001',encode(sha256(convert_to('dc000000-0000-4000-8000-000000000010','UTF8')),'hex'),repeat('a',64),'worker_terminated',current_setting('luminar.test_delivery_stopped')::timestamptz)$q$,'42501',null,'service cannot recover');
reset role;
select extensions.is(luminar_media_delivery.recover_orphaned_slot('f1000000-0000-4000-8000-000000000001',1,'dd000000-0000-4000-8000-000000000001',encode(sha256(convert_to('dc000000-0000-4000-8000-000000000012','UTF8')),'hex'),repeat('a',64),'worker_terminated',current_setting('luminar.test_delivery_stopped')::timestamptz),'stale','unknown slot not released');
select extensions.throws_ok($q$select luminar_media_delivery.recover_orphaned_slot('f1000000-0000-4000-8000-000000000001',2,'dd000000-0000-4000-8000-000000000001',encode(sha256(convert_to('dc000000-0000-4000-8000-000000000010','UTF8')),'hex'),repeat('a',64),'worker_terminated',current_setting('luminar.test_delivery_stopped')::timestamptz)$q$,'55000',null,'wrong pause revision');
select extensions.throws_ok($q$select luminar_media_delivery.recover_orphaned_slot('f1000000-0000-4000-8000-000000000001',1,'dd000000-0000-4000-8000-000000000001',encode(sha256(convert_to('dc000000-0000-4000-8000-000000000010','UTF8')),'hex'),repeat('a',64),'worker_terminated',clock_timestamp()+interval '1 day')$q$,'22023',null,'future termination rejected');
select extensions.throws_ok($q$select luminar_media_delivery.recover_orphaned_slot('f1000000-0000-4000-8000-000000000001',1,'dd000000-0000-4000-8000-000000000001',encode(sha256(convert_to('dc000000-0000-4000-8000-000000000010','UTF8')),'hex'),repeat('a',64),'worker_terminated',clock_timestamp()-interval '1 day')$q$,'22023',null,'termination before acquisition rejected');
select extensions.is(luminar_media_delivery.recover_orphaned_slot('f1000000-0000-4000-8000-000000000001',1,'dd000000-0000-4000-8000-000000000001',encode(sha256(convert_to('dc000000-0000-4000-8000-000000000010','UTF8')),'hex'),repeat('a',64),'worker_terminated',current_setting('luminar.test_delivery_stopped')::timestamptz),'recovered','recover exact attested slot');
select extensions.is(luminar_media_delivery.recover_orphaned_slot('f1000000-0000-4000-8000-000000000001',1,'dd000000-0000-4000-8000-000000000001',encode(sha256(convert_to('dc000000-0000-4000-8000-000000000010','UTF8')),'hex'),repeat('a',64),'worker_terminated',current_setting('luminar.test_delivery_stopped')::timestamptz),'already_recovered','incident retry idempotent');
select extensions.throws_ok($q$select luminar_media_delivery.recover_orphaned_slot('f1000000-0000-4000-8000-000000000001',1,'dd000000-0000-4000-8000-000000000001',encode(sha256(convert_to('dc000000-0000-4000-8000-000000000010','UTF8')),'hex'),repeat('b',64),'worker_terminated',current_setting('luminar.test_delivery_stopped')::timestamptz)$q$,'22023',null,'changed evidence rejected');
select extensions.is((select token_a is null and token_b='dc000000-0000-4000-8000-000000000011' and paused and pause_revision=1 from luminar_media_delivery.account_slots where user_id='f1000000-0000-4000-8000-000000000001'),true,'healthy slot retained and account stays paused');
select extensions.is((select token_a::text from luminar_media_delivery.account_slots where user_id='f1000000-0000-4000-8000-000000000002'),'dc000000-0000-4000-8000-000000000004','other account unaffected');
select extensions.is((select count(*) from luminar_media_delivery.recovery_incidents where incident_id='dd000000-0000-4000-8000-000000000001' and slot_sha256=encode(sha256(convert_to('dc000000-0000-4000-8000-000000000010','UTF8')),'hex') and evidence_sha256=repeat('a',64) and slot_label='a'),1::bigint,'one evidence record');
select extensions.throws_ok($q$update luminar_media_delivery.recovery_incidents set reason='worker_terminated'$q$,'55000',null,'incident audit immutable under DML');
select extensions.throws_ok($q$delete from luminar_media_delivery.pause_events$q$,'55000',null,'pause audit immutable under DML');
set local role service_role;
select extensions.is(public.release_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000011'),true,'normal completion allowed during pause');
reset role;
select extensions.is(luminar_media_delivery.set_account_pause('f1000000-0000-4000-8000-000000000001',1,false),true,'explicit resume revision two');
select extensions.is(luminar_media_delivery.set_account_pause('f1000000-0000-4000-8000-000000000001',1,false),false,'stale resume harmless');
set local role service_role;
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000010'),false,'recovered token cannot be reused');
select extensions.is(public.acquire_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000012'),true,'new token admitted after resume');
select extensions.is(public.release_shopee_media_delivery_slot('f1000000-0000-4000-8000-000000000001','dc000000-0000-4000-8000-000000000010'),false,'old release cannot affect replacement');
reset role;
select extensions.is(luminar_media_delivery.recover_orphaned_slot('f1000000-0000-4000-8000-000000000001',1,'dd000000-0000-4000-8000-000000000001',encode(sha256(convert_to('dc000000-0000-4000-8000-000000000010','UTF8')),'hex'),repeat('a',64),'worker_terminated',current_setting('luminar.test_delivery_stopped')::timestamptz),'already_recovered','retry after resume still idempotent');
select extensions.is((select count(*) from luminar_media_delivery.pause_events where user_id='f1000000-0000-4000-8000-000000000001'),2::bigint,'pause and resume audit events');
select extensions.is((select requests from luminar_media_library.download_budget where user_id='f1000000-0000-4000-8000-000000000001'),12,'recovery does not change quota');
-- Financial review remains a private operator-only, append-only proposal.
select extensions.is(has_table_privilege('authenticated','luminar_media_internal.pilot_cost_reviews','SELECT'),false,'authenticated cannot read reviewed provider costs');
select extensions.is(has_table_privilege('service_role','luminar_media_internal.pilot_cost_review_status','SELECT'),false,'service cannot read private financial report');
select extensions.is(has_function_privilege('service_role','luminar_media_internal.record_pilot_cost_review(text,text,text,uuid,text,text,text,numeric)','EXECUTE'),false,'service cannot attest provider costs');
select extensions.throws_ok($q$update luminar_media_internal.pilot_cost_reviews set reported_micros=0$q$,'55000',null,'financial review update prohibited even by ordinary operator DML');
select extensions.throws_ok($q$delete from luminar_media_internal.pilot_cost_reviews$q$,'55000',null,'financial review deletion prohibited');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_cost_reviews$q$,'0A000',null,'financial review truncation blocked by resolution foreign key');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_cost_reviews,luminar_media_internal.pilot_cost_resolutions$q$,'55000',null,'joint financial history truncation prohibited by append-only trigger');
select extensions.is((select count(*) from luminar_media_internal.pilot_cost_reviews),0::bigint,'no synthetic expense inferred merely from settled customer credits');
select extensions.is(has_table_privilege('authenticated','luminar_media_internal.pilot_cost_resolutions','SELECT'),false,'authenticated cannot read financial resolutions');
select extensions.is(has_function_privilege('service_role','luminar_media_internal.resolve_pilot_cost_overage(text,uuid,uuid,numeric,text,text)','EXECUTE'),false,'service cannot resolve provider cost incidents');
select extensions.throws_ok($q$update luminar_media_internal.pilot_cost_resolutions set excess_micros=1$q$,'55000',null,'financial resolution update prohibited');
select extensions.throws_ok($q$delete from luminar_media_internal.pilot_cost_resolutions$q$,'55000',null,'financial resolution deletion prohibited');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_cost_resolutions$q$,'55000',null,'financial resolution truncation prohibited');
select extensions.is((select count(*) from luminar_media_internal.pilot_cost_resolutions),0::bigint,'no incident acceptance inferred from generation');
-- Billing lookup authorization is private and cannot move any financial state.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.pilot_fal_billing_read_authorizations'::regclass),'billing lookup RLS enabled');
select extensions.is(has_table_privilege('authenticated','luminar_media_internal.pilot_fal_billing_read_authorizations','SELECT'),false,'no customer read of billing scope');
select extensions.is(has_table_privilege('service_role','luminar_media_internal.pilot_fal_billing_read_authorizations','INSERT'),false,'no service issuance of billing read');
select extensions.is(has_function_privilege('anon','luminar_media_internal.pilot_fal_dispatch_binding(text,uuid)','EXECUTE'),false,'anonymous cannot inspect dispatch proof');
select extensions.is(has_function_privilege('service_role','luminar_media_internal.prepare_pilot_fal_billing_read(uuid,text,uuid,text,text,text,text,timestamptz,timestamptz,timestamptz)','EXECUTE'),false,'only operator prepares billing read');
select extensions.is(has_function_privilege('authenticated','luminar_media_internal.load_pilot_fal_billing_read(uuid,text,uuid,text,text)','EXECUTE'),false,'no public owner billing context');
select extensions.throws_ok($q$update luminar_media_internal.pilot_fal_billing_read_authorizations set scope_sha256=repeat('a',64)$q$,'55000',null,'scope attestation immutable');
select extensions.throws_ok($q$delete from luminar_media_internal.pilot_fal_billing_read_authorizations$q$,'55000',null,'read authorization append-only');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_billing_read_authorizations$q$,'0A000',null,'read authorization cannot truncate with dependent custody FK');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_billing_read_authorizations cascade$q$,'55000',null,'read authorization cannot truncate even with cascade');
select extensions.throws_ok($q$select luminar_media_internal.load_pilot_fal_billing_read('10000000-0000-4000-8000-000000000001',repeat('1',64),'10000000-0000-4000-8000-000000000002',repeat('a',20),repeat('b',64))$q$,'22023',null,'nonexistent authorization cannot resolve a context');
select extensions.is((select count(*) from luminar_media_internal.pilot_fal_billing_read_authorizations),0::bigint,'no billing read auto-issued');
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.pilot_fal_billing_scope_bindings'::regclass),'billing scope RLS enabled');
select extensions.is(has_table_privilege('service_role','luminar_media_internal.pilot_fal_billing_scope_bindings','UPDATE'),false,'service cannot switch billing scope');
select extensions.throws_ok($q$update luminar_media_internal.pilot_fal_billing_scope_bindings set scope_sha256=repeat('b',64)$q$,'55000',null,'billing scope immutable');
select extensions.is((select count(*) from luminar_media_internal.pilot_fal_billing_scope_bindings),0::bigint,'no inferred billing scope');
-- Original financial evidence is private, immutable, not a cost review.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.pilot_fal_billing_captures'::regclass),'capture RLS enabled');
select extensions.is(has_table_privilege('authenticated','luminar_media_internal.pilot_fal_billing_captures','SELECT'),false,'customer cannot read financial raw bytes');
select extensions.is(has_table_privilege('service_role','luminar_media_internal.pilot_fal_billing_captures','INSERT'),false,'service cannot retain raw billing evidence');
select extensions.is(has_function_privilege('service_role','luminar_media_internal.record_pilot_fal_billing_capture(uuid,text,uuid,text,text,text,text,jsonb)','EXECUTE'),false,'record only operator');
select extensions.is(has_function_privilege('anon','luminar_media_internal.load_pilot_fal_billing_capture(uuid,text,uuid,text,text)','EXECUTE'),false,'no anonymous custody read');
select extensions.ok(exists(select 1 from pg_trigger where tgrelid='luminar_media_internal.pilot_fal_billing_captures'::regclass and tgname='pilot_fal_capture_guard'),'capture row mutation guard enabled');
select extensions.throws_ok($q$delete from luminar_media_internal.pilot_fal_billing_captures$q$,'55000',null,'raw capture deletion prohibited in disposable proposal');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_billing_captures$q$,'0A000',null,'capture FK blocks truncation');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_billing_captures cascade$q$,'55000',null,'capture cascade truncation prohibited');
select extensions.is((select count(*) from luminar_media_internal.pilot_fal_billing_captures),0::bigint,'no automatic custody');
-- Per-capture controlled logical purge is private, opt-in and audited.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.pilot_fal_capture_retention_events'::regclass),'retention event RLS enabled');
select extensions.is(has_table_privilege('service_role','luminar_media_internal.pilot_fal_capture_retention_events','INSERT'),false,'service cannot approve raw deletion');
select extensions.is(has_table_privilege('authenticated','luminar_media_internal.pilot_fal_capture_retention_events','SELECT'),false,'customer cannot inspect private retention events');
select extensions.is(has_function_privilege('service_role','luminar_media_internal.apply_pilot_fal_capture_retention(uuid,text,uuid,text,text,text,integer,text,text,text,text,text)','EXECUTE'),false,'retention operator only');
select extensions.is(has_function_privilege('anon','luminar_media_internal.inspect_pilot_fal_capture_retention(uuid,text,uuid,text,text)','EXECUTE'),false,'inventory operator only');
select extensions.throws_ok($q$update luminar_media_internal.pilot_fal_capture_retention_events set action='hold'$q$,'55000',null,'retention event update prohibited');
select extensions.throws_ok($q$delete from luminar_media_internal.pilot_fal_capture_retention_events$q$,'55000',null,'retention event deletion prohibited');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_capture_retention_events$q$,'55000',null,'retention event truncation prohibited');
select extensions.is((select count(*) from luminar_media_internal.pilot_fal_capture_retention_events),0::bigint,'no automatic approval or purge');
-- Identity candidates are private, append-only and not generated on admission.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.pilot_fal_dispatch_identities'::regclass),'identity RLS enabled');
select extensions.is(has_table_privilege('authenticated','luminar_media_internal.pilot_fal_dispatch_identities','SELECT'),false,'customer cannot read provider identity');
select extensions.is(has_table_privilege('service_role','luminar_media_internal.pilot_fal_dispatch_identities','INSERT'),false,'worker cannot manufacture identity');
select extensions.is(has_function_privilege('service_role','luminar_media_internal.record_pilot_fal_dispatch_identity(text,uuid,text,text,text,text)','EXECUTE'),false,'identity record only operator');
select extensions.is(has_function_privilege('anon','luminar_media_internal.load_pilot_fal_dispatch_identity(uuid,text,uuid,text,text)','EXECUTE'),false,'identity lookup only operator');
select extensions.throws_ok($q$update luminar_media_internal.pilot_fal_dispatch_identities set manifest='changed'$q$,'55000',null,'identity mutation prohibited');
select extensions.throws_ok($q$delete from luminar_media_internal.pilot_fal_dispatch_identities$q$,'55000',null,'identity deletion prohibited');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_dispatch_identities$q$,'0A000',null,'identity FK blocks truncation');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_dispatch_identities cascade$q$,'55000',null,'identity cascade truncation prohibited');
select extensions.is((select count(*) from luminar_media_internal.pilot_fal_dispatch_identities),0::bigint,'no automatic identity record');
-- Independent account approvals are not public and cannot be fabricated by a worker.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.pilot_fal_account_approvals'::regclass),'account approval RLS enabled');
select extensions.is(has_table_privilege('authenticated','luminar_media_internal.pilot_fal_account_approvals','SELECT'),false,'customer cannot read provider approval');
select extensions.is(has_table_privilege('service_role','luminar_media_internal.pilot_fal_account_approvals','INSERT'),false,'worker cannot manufacture approval');
select extensions.is(has_function_privilege('service_role','luminar_media_internal.record_pilot_fal_account_approval(text,uuid,text,text,text,text,text,text,text,text)','EXECUTE'),false,'approval record operator only');
select extensions.is(has_function_privilege('anon','luminar_media_internal.load_pilot_fal_account_approval(uuid,text,uuid,text,text)','EXECUTE'),false,'approval lookup operator only');
select extensions.throws_ok($q$update luminar_media_internal.pilot_fal_account_approvals set provider_account_sha256=repeat('a',64)$q$,'55000',null,'approval mutation prohibited');
select extensions.throws_ok($q$delete from luminar_media_internal.pilot_fal_account_approvals$q$,'55000',null,'approval deletion prohibited');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_account_approvals$q$,'0A000',null,'approval FK blocks truncation');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_account_approvals cascade$q$,'55000',null,'approval cascade truncation prohibited');
select extensions.is((select count(*) from luminar_media_internal.pilot_fal_account_approvals),0::bigint,'no automatic approval');
-- Revocation is private, immutable and not automatically inferred.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.pilot_fal_account_revocations'::regclass),'account revocation RLS enabled');
select extensions.is(has_table_privilege('authenticated','luminar_media_internal.pilot_fal_account_revocations','SELECT'),false,'customer cannot read revocations');
select extensions.is(has_table_privilege('service_role','luminar_media_internal.pilot_fal_account_revocations','INSERT'),false,'worker cannot manufacture revocation');
select extensions.is(has_function_privilege('service_role','luminar_media_internal.revoke_pilot_fal_account_approval(text,uuid,text,text,text,text,text,text)','EXECUTE'),false,'revocation operator only');
select extensions.throws_ok($q$update luminar_media_internal.pilot_fal_account_revocations set reason='credential_rotated'$q$,'55000',null,'revocation mutation prohibited');
select extensions.throws_ok($q$delete from luminar_media_internal.pilot_fal_account_revocations$q$,'55000',null,'revocation deletion prohibited');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_account_revocations$q$,'55000',null,'revocation truncation prohibited');
select extensions.is((select count(*) from luminar_media_internal.pilot_fal_account_revocations),0::bigint,'no automatic revocation');
-- Permanent cross-job credential retirement.
select extensions.ok((select relrowsecurity from pg_class where oid='luminar_media_internal.pilot_fal_credential_retirements'::regclass),'credential retirement RLS enabled');
select extensions.is(has_table_privilege('authenticated','luminar_media_internal.pilot_fal_credential_retirements','SELECT'),false,'customer cannot read retirements');
select extensions.is(has_table_privilege('service_role','luminar_media_internal.pilot_fal_credential_retirements','INSERT'),false,'service cannot retire credentials');
select extensions.is(has_function_privilege('service_role','luminar_media_internal.retire_pilot_fal_credential(text,text,text,text)','EXECUTE'),false,'retirement operator only');
select extensions.is(has_function_privilege('anon','luminar_media_internal.check_pilot_fal_credential_pair(text,text)','EXECUTE'),false,'pair check operator only');
select extensions.throws_ok($q$update luminar_media_internal.pilot_fal_credential_retirements set reason='rotated'$q$,'55000',null,'retirement mutation prohibited');
select extensions.throws_ok($q$delete from luminar_media_internal.pilot_fal_credential_retirements$q$,'55000',null,'retirement deletion prohibited');
select extensions.throws_ok($q$truncate luminar_media_internal.pilot_fal_credential_retirements$q$,'55000',null,'retirement truncation prohibited');
select extensions.is((select count(*) from luminar_media_internal.pilot_fal_credential_retirements),0::bigint,'no automatic retirement');
select extensions.is(luminar_media_internal.check_pilot_fal_credential_pair(repeat('a',64),repeat('b',64)),true,'unretired pair passes local check only');
select extensions.is(luminar_media_internal.check_pilot_fal_credential_pair(null,repeat('b',64)),false,'missing key fails closed');
select extensions.is(luminar_media_internal.check_pilot_fal_credential_pair(repeat('a',64),repeat('a',64)),false,'same key fails closed');
select * from extensions.finish();
rollback;
