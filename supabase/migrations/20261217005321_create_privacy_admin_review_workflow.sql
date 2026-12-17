create table if not exists public.privacy_request_events (
  id uuid primary key default gen_random_uuid(),
  privacy_request_id uuid not null references public.privacy_requests(id) on delete restrict,
  actor_user_id uuid not null,
  actor_role text not null check (actor_role in ('privacy_operator','privacy_legal_reviewer')),
  event_type text not null check (event_type in (
    'identity_verification_started','identity_verified','legal_review_requested',
    'legal_review_returned','manual_fulfillment_authorized','manual_fulfillment_completed',
    'request_rejected','acceptance_evidence_reviewed'
  )),
  status_before text not null check (status_before in ('received','identity_verification','in_progress','awaiting_legal_review','completed','rejected')),
  status_after text not null check (status_after in ('received','identity_verification','in_progress','awaiting_legal_review','completed','rejected')),
  decision_code text not null check (decision_code in (
    'identity_check_started','identity_verified','legal_review_required','legal_review_completed',
    'manual_fulfillment_authorized','fulfilled','partially_fulfilled','not_applicable','legally_retained',
    'out_of_scope','identity_not_verified','withdrawn','preserve_acceptance_evidence','preservation_not_required'
  )),
  legal_basis_reference text check (
    legal_basis_reference is null or (
      length(legal_basis_reference) between 3 and 200
      and legal_basis_reference ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$'
    )
  ),
  retention_period_days integer check (retention_period_days is null or retention_period_days between 1 and 36500),
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  constraint privacy_request_events_legal_decision_consistency check (
    (
      event_type = 'acceptance_evidence_reviewed'
      and actor_role = 'privacy_legal_reviewer'
      and decision_code in ('preserve_acceptance_evidence','preservation_not_required')
      and legal_basis_reference is not null
      and (
        (decision_code = 'preserve_acceptance_evidence' and retention_period_days is not null)
        or (decision_code = 'preservation_not_required' and retention_period_days is null)
      )
    )
    or (
      event_type <> 'acceptance_evidence_reviewed'
      and decision_code not in ('preserve_acceptance_evidence','preservation_not_required')
      and legal_basis_reference is null
      and retention_period_days is null
    )
  )
);

create index if not exists privacy_request_events_timeline_idx
  on public.privacy_request_events(privacy_request_id, created_at desc);
create unique index if not exists privacy_request_events_single_acceptance_review_idx
  on public.privacy_request_events(privacy_request_id)
  where event_type = 'acceptance_evidence_reviewed';

alter table public.privacy_request_events enable row level security;
revoke all on table public.privacy_request_events from public, anon, authenticated, service_role;
grant select, insert on table public.privacy_request_events to service_role;

comment on table public.privacy_request_events is
  'Append-only internal audit trail for privacy request review. No free-text notes or subject data. Only trusted server operations can read or append events.';

create or replace function public.prevent_privacy_request_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  raise exception using errcode = '42501', message = 'privacy_request_events is append-only';
end;
$function$;

revoke all on function public.prevent_privacy_request_event_mutation() from public, anon, authenticated, service_role;
drop trigger if exists privacy_request_events_append_only on public.privacy_request_events;
create trigger privacy_request_events_append_only
before update or delete on public.privacy_request_events
for each row execute function public.prevent_privacy_request_event_mutation();

create or replace function public.apply_privacy_request_review(
  p_request_id uuid,
  p_actor_user_id uuid,
  p_actor_role text,
  p_action text,
  p_decision_code text default null,
  p_legal_basis_reference text default null,
  p_retention_period_days integer default null,
  p_outcome_code text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_request public.privacy_requests%rowtype;
  v_from_status text;
  v_to_status text;
  v_event_type text;
  v_decision_code text;
  v_outcome_code text;
  v_event_id uuid;
begin
  if p_request_id is null or p_actor_user_id is null then
    raise exception using errcode = '22023', message = 'request and actor are required';
  end if;
  if p_actor_role not in ('privacy_operator','privacy_legal_reviewer') then
    raise exception using errcode = '42501', message = 'privacy operator role required';
  end if;

  select * into v_request
  from public.privacy_requests
  where id = p_request_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'privacy request not found';
  end if;

  v_from_status := v_request.status;
  v_to_status := v_request.status;
  v_decision_code := p_decision_code;
  v_outcome_code := null;

  case p_action
    when 'begin_identity_verification' then
      if v_request.status <> 'received' then
        raise exception using errcode = '22023', message = 'request is not awaiting identity verification';
      end if;
      v_to_status := 'identity_verification';
      v_event_type := 'identity_verification_started';
      v_decision_code := 'identity_check_started';

    when 'confirm_identity' then
      if v_request.status <> 'identity_verification' or v_request.identity_verified_at is not null then
        raise exception using errcode = '22023', message = 'identity verification is not available';
      end if;
      v_to_status := 'in_progress';
      v_event_type := 'identity_verified';
      v_decision_code := 'identity_verified';

    when 'request_legal_review' then
      if v_request.status <> 'in_progress' or v_request.identity_verified_at is null then
        raise exception using errcode = '22023', message = 'verified request in progress is required';
      end if;
      v_to_status := 'awaiting_legal_review';
      v_event_type := 'legal_review_requested';
      v_decision_code := 'legal_review_required';

    when 'resume_after_legal_review' then
      if p_actor_role <> 'privacy_legal_reviewer' then
        raise exception using errcode = '42501', message = 'legal reviewer role required';
      end if;
      if v_request.status <> 'awaiting_legal_review' then
        raise exception using errcode = '22023', message = 'request is not awaiting legal review';
      end if;
      if v_request.request_type = 'deletion' then
        raise exception using errcode = '42501', message = 'deletion requests remain blocked pending full retention and acceptance-evidence implementation';
      end if;
      v_to_status := 'in_progress';
      v_event_type := 'legal_review_returned';
      v_decision_code := 'legal_review_completed';

    when 'authorize_manual_fulfillment' then
      if v_request.request_type = 'deletion' then
        raise exception using errcode = '42501', message = 'deletion fulfillment is disabled';
      end if;
      if v_request.status <> 'in_progress' or v_request.identity_verified_at is null then
        raise exception using errcode = '22023', message = 'verified request in progress is required';
      end if;
      if exists (
        select 1 from public.privacy_request_events
        where privacy_request_id = p_request_id and event_type = 'manual_fulfillment_authorized'
      ) then
        raise exception using errcode = '23505', message = 'manual fulfillment was already authorized';
      end if;
      v_event_type := 'manual_fulfillment_authorized';
      v_decision_code := 'manual_fulfillment_authorized';

    when 'complete_manual_fulfillment' then
      if v_request.request_type = 'deletion' then
        raise exception using errcode = '42501', message = 'deletion fulfillment is disabled';
      end if;
      if v_request.status <> 'in_progress' or v_request.identity_verified_at is null then
        raise exception using errcode = '22023', message = 'verified request in progress is required';
      end if;
      if not exists (
        select 1 from public.privacy_request_events
        where privacy_request_id = p_request_id and event_type = 'manual_fulfillment_authorized'
      ) then
        raise exception using errcode = '42501', message = 'manual fulfillment authorization is required';
      end if;
      if p_outcome_code not in ('fulfilled','partially_fulfilled','not_applicable','legally_retained') then
        raise exception using errcode = '22023', message = 'valid manual outcome is required';
      end if;
      v_to_status := 'completed';
      v_event_type := 'manual_fulfillment_completed';
      v_decision_code := p_outcome_code;
      v_outcome_code := p_outcome_code;

    when 'reject_request' then
      if v_request.status not in ('received','identity_verification','in_progress','awaiting_legal_review') then
        raise exception using errcode = '22023', message = 'request is already closed';
      end if;
      if p_decision_code not in ('out_of_scope','identity_not_verified','withdrawn') then
        raise exception using errcode = '22023', message = 'valid rejection reason is required';
      end if;
      if p_decision_code = 'identity_not_verified' and v_request.identity_verified_at is not null then
        raise exception using errcode = '22023', message = 'identity was already verified';
      end if;
      v_to_status := 'rejected';
      v_event_type := 'request_rejected';
      v_decision_code := p_decision_code;
      v_outcome_code := case when p_decision_code = 'withdrawn' then 'withdrawn' else 'not_applicable' end;

    when 'record_acceptance_evidence_review' then
      if p_actor_role <> 'privacy_legal_reviewer' then
        raise exception using errcode = '42501', message = 'legal reviewer role required';
      end if;
      if v_request.request_type <> 'deletion'
         or v_request.status <> 'awaiting_legal_review'
         or v_request.identity_verified_at is null then
        raise exception using errcode = '22023', message = 'verified deletion request awaiting legal review is required';
      end if;
      if p_decision_code not in ('preserve_acceptance_evidence','preservation_not_required') then
        raise exception using errcode = '22023', message = 'valid acceptance-evidence decision is required';
      end if;
      if p_legal_basis_reference is null
         or length(pg_catalog.btrim(p_legal_basis_reference)) not between 3 and 200
         or p_legal_basis_reference !~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$' then
        raise exception using errcode = '22023', message = 'a controlled legal reference is required';
      end if;
      if p_decision_code = 'preserve_acceptance_evidence'
         and (p_retention_period_days is null or p_retention_period_days not between 1 and 36500) then
        raise exception using errcode = '22023', message = 'a positive retention period is required for preservation';
      end if;
      if p_decision_code = 'preservation_not_required' and p_retention_period_days is not null then
        raise exception using errcode = '22023', message = 'retention period must be omitted when preservation is not required';
      end if;
      if exists (
        select 1 from public.privacy_request_events
        where privacy_request_id = p_request_id and event_type = 'acceptance_evidence_reviewed'
      ) then
        raise exception using errcode = '23505', message = 'acceptance evidence review was already recorded';
      end if;
      v_event_type := 'acceptance_evidence_reviewed';
      v_decision_code := p_decision_code;

    else
      raise exception using errcode = '22023', message = 'unsupported privacy review action';
  end case;

  insert into public.privacy_request_events (
    privacy_request_id, actor_user_id, actor_role, event_type,
    status_before, status_after, decision_code, legal_basis_reference, retention_period_days
  ) values (
    p_request_id, p_actor_user_id, p_actor_role, v_event_type,
    v_from_status, v_to_status, v_decision_code,
    case when v_event_type = 'acceptance_evidence_reviewed' then pg_catalog.btrim(p_legal_basis_reference) else null end,
    case when v_event_type = 'acceptance_evidence_reviewed' then p_retention_period_days else null end
  ) returning id into v_event_id;

  update public.privacy_requests
  set status = v_to_status,
      identity_verified_at = case when p_action = 'confirm_identity' then pg_catalog.clock_timestamp() else identity_verified_at end,
      completed_at = case when v_to_status in ('completed','rejected') then pg_catalog.clock_timestamp() else completed_at end,
      outcome_code = case when v_to_status in ('completed','rejected') then v_outcome_code else outcome_code end,
      updated_at = pg_catalog.clock_timestamp()
  where id = p_request_id;

  return pg_catalog.jsonb_build_object(
    'request_id', p_request_id,
    'event_id', v_event_id,
    'status', v_to_status,
    'event_type', v_event_type,
    'decision_code', v_decision_code
  );
end;
$function$;

revoke all on function public.apply_privacy_request_review(uuid,uuid,text,text,text,text,integer,text)
  from public, anon, authenticated, service_role;
grant execute on function public.apply_privacy_request_review(uuid,uuid,text,text,text,text,integer,text)
  to service_role;

comment on function public.apply_privacy_request_review(uuid,uuid,text,text,text,text,integer,text) is
  'Service-role-only atomic privacy case workflow. Deletion fulfillment is deliberately blocked; legal evidence decisions are append-only records and do not activate retention policies or alter the legal-acceptance FK.';
