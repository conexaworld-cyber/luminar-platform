create index user_legal_acceptances_document_version_id_idx
  on public.user_legal_acceptances (document_version_id);

drop index if exists public.user_legal_acceptances_user_occurred_idx;
