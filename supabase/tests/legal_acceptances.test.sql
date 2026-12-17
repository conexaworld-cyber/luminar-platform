begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(17);

select extensions.ok(to_regclass('public.legal_document_versions') is not null, 'legal document version registry exists');
select extensions.ok(to_regclass('public.user_legal_acceptances') is not null, 'user legal acceptance ledger exists');\n\nselect extensions.ok(\n  exists (\n    select 1\n    from pg_catalog.pg_constraint c\n    join pg_catalog.pg_attribute a\n      on a.attrelid = c.conrelid and a.attnum = c.conkey[1]\n    where c.conrelid = 'public.user_legal_acceptances'::regclass\n      and c.confrelid = 'auth.users'::regclass\n      and c.contype = 'f'\n      and c.confdeltype = 'c'\n      and a.attname = 'user_id'\n  ),\n  'the current Auth cascade remains an explicit deletion risk until reviewed evidence preservation is deployed'\n);

select extensions.ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.legal_document_versions'::regclass),
  'legal document versions have RLS enabled'
);
select extensions.ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.user_legal_acceptances'::regclass),
  'legal acceptance ledger has RLS enabled'
);

select extensions.ok(
  has_table_privilege('anon', 'public.legal_document_versions', 'SELECT')
  and not has_table_privilege('anon', 'public.user_legal_acceptances', 'SELECT'),
  'anonymous users can only query the published document catalogue'
);
select extensions.ok(
  has_table_privilege('authenticated', 'public.user_legal_acceptances', 'SELECT')
  and not has_table_privilege('authenticated', 'public.user_legal_acceptances', 'INSERT')
  and not has_table_privilege('authenticated', 'public.user_legal_acceptances', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.user_legal_acceptances', 'DELETE')
  and not has_table_privilege('authenticated', 'public.user_legal_acceptances', 'TRUNCATE'),
  'authenticated users can only read their own legal acknowledgement history'
);
select extensions.ok(
  has_table_privilege('service_role', 'public.user_legal_acceptances', 'SELECT')
  and has_table_privilege('service_role', 'public.user_legal_acceptances', 'INSERT')
  and not has_table_privilege('service_role', 'public.user_legal_acceptances', 'UPDATE')
  and not has_table_privilege('service_role', 'public.user_legal_acceptances', 'DELETE')
  and not has_table_privilege('service_role', 'public.user_legal_acceptances', 'TRUNCATE'),
  'trusted server role can append and verify legal acknowledgements only'
);
select extensions.ok(
  to_regprocedure('public.record_signup_legal_acceptances(uuid[])') is null,
  'no user-callable RPC can forge a legal acknowledgement'
);

-- Publish the draft versions only inside this rollback-only test transaction.
update public.legal_document_versions
set status = 'published',
    is_current = true,
    published_at = pg_catalog.clock_timestamp()
where version = '2026.12-draft.1';

insert into public.legal_document_versions (
  document_type, version, content_sha256, document_path, content_text, status, is_current
) values (
  'terms_of_use', 'test-draft.1', pg_catalog.repeat('a', 64), '/legal/terms', 'test draft', 'draft', false
);

set local role anon;
select extensions.is(
  (select count(*)::integer from public.legal_document_versions),
  2,
  'anonymous users see current published documents but not drafts'
);
reset role;

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  is_sso_user, is_anonymous
) values
(
  'c3000000-0000-4000-8000-000000000003',
  'authenticated', 'authenticated', 'luminar-legal-test-a@example.invalid', '',
  pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false
),
(
  'd4000000-0000-4000-8000-000000000004',
  'authenticated', 'authenticated', 'luminar-legal-test-b@example.invalid', '',
  pg_catalog.now(), '{}'::jsonb, '{}'::jsonb, pg_catalog.now(), pg_catalog.now(), false, false
);

-- Only the trusted server role can create the ledger records.
set local role service_role;
insert into public.user_legal_acceptances (user_id, document_version_id, action_type, locale)
select
  'c3000000-0000-4000-8000-000000000003',
  id,
  case when document_type = 'terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,
  'pt-BR'
from public.legal_document_versions
where status = 'published' and is_current = true
on conflict (user_id, document_version_id) do nothing;

insert into public.user_legal_acceptances (user_id, document_version_id, action_type, locale)
select
  'c3000000-0000-4000-8000-000000000003',
  id,
  case when document_type = 'terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,
  'pt-BR'
from public.legal_document_versions
where status = 'published' and is_current = true
on conflict (user_id, document_version_id) do nothing;

reset role;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'c3000000-0000-4000-8000-000000000003', true);

select extensions.is(
  (select count(*)::integer from public.user_legal_acceptances),
  2,
  'user A can read exactly two acknowledgement records after trusted insertion'
);

select extensions.ok(
  exists (
    select 1 from public.user_legal_acceptances a
    join public.legal_document_versions d on d.id = a.document_version_id
    where a.user_id = 'c3000000-0000-4000-8000-000000000003'
      and d.document_type = 'terms_of_use'
      and a.action_type = 'accepted_terms'
  ),
  'Terms of Use are stored as accepted'
);

select extensions.ok(
  exists (
    select 1 from public.user_legal_acceptances a
    join public.legal_document_versions d on d.id = a.document_version_id
    where a.user_id = 'c3000000-0000-4000-8000-000000000003'
      and d.document_type = 'privacy_notice'
      and a.action_type = 'acknowledged_privacy'
  ),
  'Privacy Notice is stored as acknowledged, not as blanket consent'
);

do $body$
begin
  begin
    insert into public.user_legal_acceptances (
      user_id, document_version_id, action_type, locale
    )
    select
      'c3000000-0000-4000-8000-000000000003',
      id,
      case when document_type = 'terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,
      'pt-BR'
    from public.legal_document_versions
    where document_type = 'terms_of_use'
      and status = 'published'
      and is_current = true;
    raise exception 'authenticated insert unexpectedly succeeded';
  exception
    when insufficient_privilege then
      perform extensions.ok(true, 'user A cannot insert legal acceptance rows directly');
  end;
end;
$body$;

select pg_catalog.set_config('request.jwt.claim.sub', 'd4000000-0000-4000-8000-000000000004', true);

select extensions.is(
  (select count(*)::integer
   from public.user_legal_acceptances
   where user_id = 'c3000000-0000-4000-8000-000000000003'),
  0,
  'user B cannot read user A legal acknowledgement history'
);

reset role;
set local role service_role;
insert into public.user_legal_acceptances (user_id, document_version_id, action_type, locale)
select
  'd4000000-0000-4000-8000-000000000004',
  id,
  case when document_type = 'terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,
  'pt-BR'
from public.legal_document_versions
where status = 'published' and is_current = true
on conflict (user_id, document_version_id) do nothing;

reset role;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claim.sub', 'd4000000-0000-4000-8000-000000000004', true);

select extensions.is(
  (select count(*)::integer from public.user_legal_acceptances),
  2,
  'user B can read only their own acknowledgement records'
);

do $body$
begin
  begin
    insert into public.user_legal_acceptances (
      user_id, document_version_id, action_type, locale
    )
    select
      'c3000000-0000-4000-8000-000000000003',
      id,
      case when document_type = 'terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,
      'pt-BR'
    from public.legal_document_versions
    where document_type = 'terms_of_use'
      and status = 'published'
      and is_current = true;
    raise exception 'cross-user insert unexpectedly succeeded';
  exception
    when insufficient_privilege then
      perform extensions.ok(true, 'user B cannot insert acceptance rows for user A');
  end;
end;
$body$;

select * from extensions.finish();
rollback;
