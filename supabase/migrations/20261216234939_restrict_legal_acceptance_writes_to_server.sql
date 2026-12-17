drop policy if exists user_legal_acceptances_insert_own_current
  on public.user_legal_acceptances;

revoke all on table public.user_legal_acceptances from anon, authenticated, service_role, public;
grant select on table public.user_legal_acceptances to authenticated;
grant select, insert on table public.user_legal_acceptances to service_role;

drop function if exists public.record_signup_legal_acceptances(uuid[]);

comment on table public.user_legal_acceptances is
  'Append-only legal acknowledgement ledger. Authenticated users can read only their own rows; writes are restricted to the trusted server callback after signed consent proof verification.';
