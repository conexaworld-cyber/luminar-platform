-- Registry of versioned legal documents and immutable user acknowledgements.
-- Initial draft records are intentionally unpublished. The later content migration
-- stores their exact text and correct SHA-256 hashes.

create table public.legal_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_type text not null
    check (document_type in ('terms_of_use', 'privacy_notice')),
  version text not null
    check (pg_catalog.char_length(pg_catalog.btrim(version)) between 1 and 40),
  content_sha256 text not null
    check (content_sha256 ~ '^[0-9a-f]{64}$'),
  document_path text not null
    check (document_path in ('/legal/terms', '/legal/privacy')),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'retired')),
  is_current boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  constraint legal_document_versions_publication_state check (
    (status = 'draft' and published_at is null and is_current = false)
    or
    (status = 'published' and published_at is not null)
    or
    (status = 'retired' and published_at is not null and is_current = false)
  ),
  unique (document_type, version)
);

create unique index legal_document_one_current_per_type
  on public.legal_document_versions (document_type)
  where status = 'published' and is_current = true;

create table public.user_legal_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document_version_id uuid not null
    references public.legal_document_versions (id) on delete restrict,
  action_type text not null
    check (action_type in ('accepted_terms', 'acknowledged_privacy')),
  locale text not null default 'pt-BR'
    check (locale in ('pt-BR')),
  occurred_at timestamptz not null default pg_catalog.clock_timestamp(),
  unique (user_id, document_version_id)
);

create index user_legal_acceptances_user_occurred_idx
  on public.user_legal_acceptances (user_id, occurred_at desc);

alter table public.legal_document_versions enable row level security;
alter table public.user_legal_acceptances enable row level security;

create policy legal_document_versions_select_current
  on public.legal_document_versions
  for select
  to anon, authenticated
  using (status = 'published' and is_current = true);

create policy user_legal_acceptances_select_own
  on public.user_legal_acceptances
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy user_legal_acceptances_insert_own_current
  on public.user_legal_acceptances
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.legal_document_versions as d
      where d.id = document_version_id
        and d.status = 'published'
        and d.is_current = true
        and (
          (d.document_type = 'terms_of_use' and action_type = 'accepted_terms')
          or
          (d.document_type = 'privacy_notice' and action_type = 'acknowledged_privacy')
        )
    )
  );

revoke all on table public.legal_document_versions from anon, authenticated, public;
revoke all on table public.user_legal_acceptances from anon, authenticated, public;

grant usage on schema public to anon, authenticated;
grant select on table public.legal_document_versions to anon, authenticated;
grant select, insert on table public.user_legal_acceptances to authenticated;

create or replace function public.record_signup_legal_acceptances(
  p_document_version_ids uuid[]
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_selected_count integer;
  v_terms_count integer;
  v_privacy_count integer;
  v_recorded_count integer;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if p_document_version_ids is null
     or pg_catalog.cardinality(p_document_version_ids) <> 2
     or p_document_version_ids[1] is null
     or p_document_version_ids[2] is null
     or p_document_version_ids[1] = p_document_version_ids[2] then
    raise exception using errcode = '22023', message = 'Exactly two distinct current legal document versions are required';
  end if;

  select
    pg_catalog.count(*)::integer,
    pg_catalog.count(*) filter (where d.document_type = 'terms_of_use')::integer,
    pg_catalog.count(*) filter (where d.document_type = 'privacy_notice')::integer
  into v_selected_count, v_terms_count, v_privacy_count
  from public.legal_document_versions as d
  where d.id = any(p_document_version_ids)
    and d.status = 'published'
    and d.is_current = true;

  if v_selected_count <> 2 or v_terms_count <> 1 or v_privacy_count <> 1 then
    raise exception using errcode = '22023', message = 'The submitted versions are not the current Terms and Privacy documents';
  end if;

  insert into public.user_legal_acceptances (
    user_id,
    document_version_id,
    action_type,
    locale
  )
  select
    v_user_id,
    d.id,
    case
      when d.document_type = 'terms_of_use' then 'accepted_terms'
      when d.document_type = 'privacy_notice' then 'acknowledged_privacy'
    end,
    'pt-BR'
  from public.legal_document_versions as d
  where d.id = any(p_document_version_ids)
    and d.status = 'published'
    and d.is_current = true
  on conflict (user_id, document_version_id) do nothing;

  select pg_catalog.count(*)::integer
  into v_recorded_count
  from public.user_legal_acceptances as a
  join public.legal_document_versions as d
    on d.id = a.document_version_id
  where a.user_id = v_user_id
    and a.document_version_id = any(p_document_version_ids)
    and d.status = 'published'
    and d.is_current = true
    and (
      (d.document_type = 'terms_of_use' and a.action_type = 'accepted_terms')
      or
      (d.document_type = 'privacy_notice' and a.action_type = 'acknowledged_privacy')
    );

  if v_recorded_count <> 2 then
    raise exception using errcode = 'P0001', message = 'Legal acceptance records could not be verified';
  end if;

  return true;
end;
$$;

revoke all on function public.record_signup_legal_acceptances(uuid[]) from public, anon;
grant execute on function public.record_signup_legal_acceptances(uuid[]) to authenticated;

insert into public.legal_document_versions (
  document_type, version, content_sha256, document_path, status, is_current
) values
(
  'terms_of_use',
  '2026.12-draft.1',
  '010d8984b4ecd01ec08a50340ea3337e52c8e19672b5ebc6c7dc7a0cc53188e2',
  '/legal/terms',
  'draft',
  false
),
(
  'privacy_notice',
  '2026.12-draft.1',
  'd0ab1549bdb295fa110ab7671f779d90d6b87e1089fe221ad7df037ee2b7c2b8',
  '/legal/privacy',
  'draft',
  false
);

comment on table public.legal_document_versions is
  'Immutable registry of legal document versions. Only published current versions are visible through the Data API.';
comment on table public.user_legal_acceptances is
  'Append-only record of each user accepting Terms or acknowledging the Privacy Notice version shown at signup. This is not a blanket consent for optional processing.';
comment on function public.record_signup_legal_acceptances(uuid[]) is
  'Records the authenticated user acceptance of exactly one current Terms version and acknowledgement of exactly one current Privacy Notice version. SECURITY INVOKER; timestamp and user identity are derived by the database.';
