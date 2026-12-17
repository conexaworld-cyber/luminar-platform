begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(15);

select extensions.ok(
  to_regclass('public.privacy_request_events') is not null,
  'privacy review audit table exists'
);
select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'public.privacy_request_events'::regclass),
  'privacy review events have RLS enabled'
);
select extensions.ok(
  not has_table_privilege('anon','public.privacy_request_events','SELECT')
  and not has_table_privilege('authenticated','public.privacy_request_events','SELECT')
  and has_table_privilege('service_role','public.privacy_request_events','SELECT')
  and has_table_privilege('service_role','public.privacy_request_events','INSERT')
  and not has_table_privilege('service_role','public.privacy_request_events','UPDATE')
  and not has_table_privilege('service_role','public.privacy_request_events','DELETE'),
  'only the trusted server can read or append audit events'
);
select extensions.ok(
  not has_function_privilege('anon','public.apply_privacy_request_review(uuid,uuid,text,text,text,text,integer,text)','EXECUTE')
  and not has_function_privilege('authenticated','public.apply_privacy_request_review(uuid,uuid,text,text,text,text,integer,text)','EXECUTE')
  and has_function_privilege('service_role','public.apply_privacy_request_review(uuid,uuid,text,text,text,text,integer,text)','EXECUTE'),
  'review RPC is executable only by the trusted server'
);
select extensions.ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.privacy_request_events'::regclass
      and tgname = 'privacy_request_events_append_only'
      and not tgisinternal
  ),
  'audit trail has an append-only mutation guard'
);
select extensions.ok(
  has_table_privilege('service_role','public.privacy_requests','UPDATE')
  and not has_table_privilege('authenticated','public.privacy_requests','UPDATE'),
  'only the trusted server can update request state'
);

set local role service_role;
insert into public.privacy_requests (id, subject_user_id, request_type, status)
values
  ('e5000000-0000-4000-8000-000000000005', null, 'deletion', 'received'),
  ('f6000000-0000-4000-8000-000000000006', null, 'access', 'received');

select public.apply_privacy_request_review(
  'e5000000-0000-4000-8000-000000000005',
  'a1000000-0000-4000-8000-000000000001',
  'privacy_operator',
  'begin_identity_verification'
);
reset role;

select extensions.is(
  (select status from public.privacy_requests where id = 'e5000000-0000-4000-8000-000000000005'),
  'identity_verification',
  'operator can start identity verification'
);

set local role service_role;
select public.apply_privacy_request_review(
  'e5000000-0000-4000-8000-000000000005',
  'a1000000-0000-4000-8000-000000000001',
  'privacy_operator',
  'confirm_identity'
);
select public.apply_privacy_request_review(
  'e5000000-0000-4000-8000-000000000005',
  'a1000000-0000-4000-8000-000000000001',
  'privacy_operator',
  'request_legal_review'
);
do $body$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.apply_privacy_request_review(
      'e5000000-0000-4000-8000-000000000005',
      'a1000000-0000-4000-8000-000000000001',
      'privacy_operator',
      'record_acceptance_evidence_review',
      'preserve_acceptance_evidence',
      'test-counsel-ref-001',
      30
    );
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  perform extensions.ok(v_blocked, 'ordinary operator cannot record a legal acceptance-evidence decision');
end;
$body$;

select public.apply_privacy_request_review(
  'e5000000-0000-4000-8000-000000000005',
  'b2000000-0000-4000-8000-000000000002',
  'privacy_legal_reviewer',
  'record_acceptance_evidence_review',
  'preserve_acceptance_evidence',
  'test-counsel-ref-001',
  30
);
reset role;

select extensions.ok(
  (select identity_verified_at is not null from public.privacy_requests where id = 'e5000000-0000-4000-8000-000000000005'),
  'identity verification timestamp is recorded'
);
select extensions.is(
  (select status from public.privacy_requests where id = 'e5000000-0000-4000-8000-000000000005'),
  'awaiting_legal_review',
  'deletion request remains in legal review after evidence assessment'
);
select extensions.ok(
  exists (
    select 1 from public.privacy_request_events
    where privacy_request_id = 'e5000000-0000-4000-8000-000000000005'
      and event_type = 'acceptance_evidence_reviewed'
      and actor_role = 'privacy_legal_reviewer'
      and decision_code = 'preserve_acceptance_evidence'
      and legal_basis_reference = 'test-counsel-ref-001'
      and retention_period_days = 30
  ),
  'legal evidence decision is appended with actor, reference and period'
);
select extensions.is(
  (select approval_status from public.data_retention_policy_registry where policy_key = 'legal_acceptance_evidence'),
  'pending_legal_review',
  'recording a legal assessment does not silently activate a retention policy'
);
select extensions.ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.user_legal_acceptances'::regclass
      and conname = 'user_legal_acceptances_user_id_fkey'
      and pg_get_constraintdef(oid) ilike '%ON DELETE CASCADE%'
  ),
  'legal acceptance cascade remains unchanged until a separate preservation migration is approved'
);

set local role service_role;
do $body$
declare
  v_blocked boolean := false;
begin
  begin
    perform public.apply_privacy_request_review(
      'e5000000-0000-4000-8000-000000000005',
      'a1000000-0000-4000-8000-000000000001',
      'privacy_operator',
      'authorize_manual_fulfillment'
    );
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  perform extensions.ok(v_blocked, 'deletion manual authorization is blocked at the database layer');

  v_blocked := false;
  begin
    perform public.apply_privacy_request_review(
      'e5000000-0000-4000-8000-000000000005',
      'a1000000-0000-4000-8000-000000000001',
      'privacy_operator',
      'complete_manual_fulfillment',
      null,
      null,
      null,
      'fulfilled'
    );
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  perform extensions.ok(v_blocked, 'deletion manual completion is blocked at the database layer');
end;
$body$;

select public.apply_privacy_request_review(
  'f6000000-0000-4000-8000-000000000006',
  'a1000000-0000-4000-8000-000000000001',
  'privacy_operator',
  'begin_identity_verification'
);
select public.apply_privacy_request_review(
  'f6000000-0000-4000-8000-000000000006',
  'a1000000-0000-4000-8000-000000000001',
  'privacy_operator',
  'confirm_identity'
);
select public.apply_privacy_request_review(
  'f6000000-0000-4000-8000-000000000006',
  'a1000000-0000-4000-8000-000000000001',
  'privacy_operator',
  'authorize_manual_fulfillment'
);
select public.apply_privacy_request_review(
  'f6000000-0000-4000-8000-000000000006',
  'a1000000-0000-4000-8000-000000000001',
  'privacy_operator',
  'complete_manual_fulfillment',
  null,
  null,
  null,
  'fulfilled'
);
reset role;

select extensions.is(
  (select status from public.privacy_requests where id = 'f6000000-0000-4000-8000-000000000006'),
  'completed',
  'non-deletion request can be completed after identity check and manual authorization'
);
select extensions.is(
  (select count(*)::integer from public.privacy_request_events where privacy_request_id in (
    'e5000000-0000-4000-8000-000000000005',
    'f6000000-0000-4000-8000-000000000006'
  )),
  8,
  'all review transitions are represented in the append-only audit log'
);
select extensions.is(
  (select count(*)::integer from public.privacy_requests where id in (
    'e5000000-0000-4000-8000-000000000005',
    'f6000000-0000-4000-8000-000000000006'
  )),
  2,
  'rollback test requests exist only inside this test transaction'
);

select * from extensions.finish();
rollback;
