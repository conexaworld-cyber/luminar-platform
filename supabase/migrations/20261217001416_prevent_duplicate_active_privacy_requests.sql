create unique index if not exists privacy_requests_one_active_per_type_idx
  on public.privacy_requests(subject_user_id, request_type)
  where subject_user_id is not null
    and status in ('received','identity_verification','in_progress','awaiting_legal_review');

comment on index public.privacy_requests_one_active_per_type_idx is
  'Prevents duplicate active requests of the same type per account while allowing a new request after the previous one is closed.';
