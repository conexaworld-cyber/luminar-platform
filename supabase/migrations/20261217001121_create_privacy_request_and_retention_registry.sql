create table if not exists public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  subject_user_id uuid references auth.users(id) on delete set null,
  request_type text not null check (request_type in ('access','export','correction','deletion','restriction','objection')),
  status text not null default 'received'
    check (status in ('received','identity_verification','in_progress','awaiting_legal_review','completed','rejected')),
  requested_at timestamptz not null default now(),
  identity_verified_at timestamptz,
  completed_at timestamptz,
  outcome_code text check (outcome_code is null or outcome_code in ('fulfilled','partially_fulfilled','not_applicable','legally_retained','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint privacy_requests_completion_consistency
    check (completed_at is null or status in ('completed','rejected'))
);

create index if not exists privacy_requests_subject_user_idx
  on public.privacy_requests(subject_user_id, requested_at desc)
  where subject_user_id is not null;

alter table public.privacy_requests enable row level security;
revoke all on table public.privacy_requests from anon, authenticated, service_role, public;
grant select on table public.privacy_requests to authenticated;
grant select, insert, update on table public.privacy_requests to service_role;

create policy privacy_requests_select_own
  on public.privacy_requests
  for select to authenticated
  using ((select auth.uid()) = subject_user_id);

comment on table public.privacy_requests is
  'Privacy-rights request workflow metadata. User-readable own requests; writes are server-controlled. No free-text PII is stored. subject_user_id is nulled on account deletion so minimal workflow evidence can survive without retaining a direct auth FK.';

create table if not exists public.data_retention_policy_registry (
  policy_key text primary key check (policy_key ~ '^[a-z][a-z0-9_]{2,63}$'),
  data_category text not null,
  system_area text not null,
  processing_purpose text not null,
  retention_trigger text not null,
  retention_period_days integer check (retention_period_days is null or retention_period_days > 0),
  disposition text not null default 'manual_review'
    check (disposition in ('delete','anonymize','aggregate','archive','manual_review')),
  legal_basis_reference text,
  approval_status text not null default 'pending_legal_review'
    check (approval_status in ('pending_legal_review','approved','rejected','superseded')),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint retention_approval_consistency
    check ((approval_status = 'approved' and approved_at is not null) or approval_status <> 'approved')
);

alter table public.data_retention_policy_registry enable row level security;
revoke all on table public.data_retention_policy_registry from anon, authenticated, service_role, public;

insert into public.data_retention_policy_registry
  (policy_key, data_category, system_area, processing_purpose, retention_trigger)
values
  ('auth_identity','Account identity and authentication metadata','Supabase Auth','Account access, authentication and fraud prevention','Account creation, last activity, and account closure events'),
  ('profile_workspace','Profile and workspace records','Core platform','Personalization, workspace ownership and platform operation','Account closure or workspace termination'),
  ('marketplace_credentials','Marketplace OAuth tokens and connection secrets','Marketplace integrations','Authorized access to marketplace APIs','Token revocation, disconnection, or account closure'),
  ('marketplace_operational','Marketplace imports, catalog and performance data','Seller and Affiliate hubs','Deliver requested marketplace intelligence and workflows','Import time, source refresh, disconnection, or account closure'),
  ('generated_assets','User generated images, videos and derived files','Creative tools','Deliver user-requested creative outputs','Asset creation, deletion request, or account closure'),
  ('credit_financial_ledger','Credit, subscription, payment and financial evidence','Billing and wallet','Meter usage, settle balances, prevent fraud and meet financial duties','Transaction, subscription end, dispute, or account closure'),
  ('legal_acceptance_evidence','Versioned terms and privacy acknowledgements','Legal registry','Evidence of document version and user action','Acceptance event and legal/account closure events'),
  ('privacy_request_evidence','Privacy rights request workflow metadata','Privacy center','Track and evidence handling of data-subject requests','Request receipt and request closure'),
  ('security_audit_logs','Security events and access audit records','Security operations','Detect abuse, investigate incidents and protect accounts','Event occurrence and incident closure'),
  ('product_analytics','Product analytics and diagnostic events','Analytics','Understand product reliability and feature usage','Event occurrence, consent state, and account closure')
on conflict (policy_key) do nothing;

comment on table public.data_retention_policy_registry is
  'Internal data inventory and retention-policy registry. All seeded entries remain pending legal review with no retention period and no automated disposition; not exposed to client roles.';
