create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table private.integration_credentials (
  connection_id uuid primary key,
  workspace_id uuid not null,
  marketplace_key text not null
    check (marketplace_key in ('shopee', 'mercado-livre', 'amazon', 'shein', 'aliexpress')),
  envelope_version smallint not null default 1 check (envelope_version = 1),
  credential_version bigint not null default 1 check (credential_version > 0),
  kms_key_arn text not null,
  wrapped_dek text not null,
  nonce text not null,
  ciphertext text not null,
  authentication_tag text not null,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint integration_credentials_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete cascade,
  constraint integration_credentials_kms_key_arn check (
    kms_key_arn ~ '^arn:aws:kms:[a-z0-9-]+:[0-9]{12}:key/[A-Fa-f0-9-]{36}$'
  ),
  constraint integration_credentials_wrapped_dek_length check (
    pg_catalog.length(wrapped_dek) between 80 and 8192
  ),
  constraint integration_credentials_nonce_length check (
    pg_catalog.octet_length(pg_catalog.decode(nonce, 'base64')) = 12
  ),
  constraint integration_credentials_auth_tag_length check (
    pg_catalog.octet_length(pg_catalog.decode(authentication_tag, 'base64')) = 16
  ),
  constraint integration_credentials_ciphertext_length check (
    pg_catalog.length(ciphertext) between 1 and 87384
  )
);

create index integration_credentials_workspace_idx
  on private.integration_credentials (workspace_id, marketplace_key);

alter table private.integration_credentials enable row level security;

revoke all on table private.integration_credentials from public, anon, authenticated, service_role;
grant select, insert, update, delete on table private.integration_credentials to service_role;

create or replace function public.store_marketplace_credential(
  p_workspace_id uuid,
  p_connection_id uuid,
  p_marketplace_key text,
  p_envelope_version smallint,
  p_kms_key_arn text,
  p_wrapped_dek text,
  p_nonce text,
  p_ciphertext text,
  p_authentication_tag text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_credential_version bigint;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Trusted server role is required';
  end if;
  if p_workspace_id is null or p_connection_id is null
     or p_marketplace_key not in ('shopee', 'mercado-livre', 'amazon', 'shein', 'aliexpress')
     or p_envelope_version <> 1
     or p_kms_key_arn !~ '^arn:aws:kms:[a-z0-9-]+:[0-9]{12}:key/[A-Fa-f0-9-]{36}$'
     or pg_catalog.length(p_wrapped_dek) not between 80 and 8192
     or pg_catalog.octet_length(pg_catalog.decode(p_nonce, 'base64')) <> 12
     or pg_catalog.octet_length(pg_catalog.decode(p_authentication_tag, 'base64')) <> 16
     or pg_catalog.length(p_ciphertext) not between 1 and 87384 then
    raise exception using errcode = '22023', message = 'Invalid encrypted marketplace credential envelope';
  end if;

  if not exists (
    select 1 from public.marketplace_connections as c
    where c.id = p_connection_id
      and c.workspace_id = p_workspace_id
      and c.marketplace_key = p_marketplace_key
      and c.status in ('active', 'needs_reauth')
  ) then
    raise exception using errcode = '42501', message = 'An active matching marketplace connection is required';
  end if;

  insert into private.integration_credentials (
    workspace_id, connection_id, marketplace_key, envelope_version,
    credential_version, kms_key_arn, wrapped_dek, nonce, ciphertext, authentication_tag
  ) values (
    p_workspace_id, p_connection_id, p_marketplace_key, p_envelope_version,
    1, p_kms_key_arn, p_wrapped_dek, p_nonce, p_ciphertext, p_authentication_tag
  )
  on conflict (connection_id) do update set
    credential_version = private.integration_credentials.credential_version + 1,
    envelope_version = excluded.envelope_version,
    kms_key_arn = excluded.kms_key_arn,
    wrapped_dek = excluded.wrapped_dek,
    nonce = excluded.nonce,
    ciphertext = excluded.ciphertext,
    authentication_tag = excluded.authentication_tag,
    updated_at = pg_catalog.now()
  where private.integration_credentials.workspace_id = excluded.workspace_id
    and private.integration_credentials.marketplace_key = excluded.marketplace_key
  returning credential_version into v_credential_version;

  if not found then
    raise exception using errcode = '42501', message = 'Credential cannot be reassigned to another workspace or marketplace';
  end if;

  return v_credential_version;
end;
$$;

create or replace function public.get_marketplace_credential(
  p_workspace_id uuid,
  p_connection_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Trusted server role is required';
  end if;
  if p_workspace_id is null or p_connection_id is null then
    raise exception using errcode = '22023', message = 'Invalid marketplace credential lookup';
  end if;

  select pg_catalog.jsonb_build_object(
    'workspace_id', c.workspace_id,
    'connection_id', c.connection_id,
    'marketplace_key', c.marketplace_key,
    'envelope_version', c.envelope_version,
    'credential_version', c.credential_version,
    'kms_key_arn', c.kms_key_arn,
    'wrapped_dek', c.wrapped_dek,
    'nonce', c.nonce,
    'ciphertext', c.ciphertext,
    'authentication_tag', c.authentication_tag
  ) into v_result
  from private.integration_credentials as c
  where c.workspace_id = p_workspace_id and c.connection_id = p_connection_id;

  return v_result;
end;
$$;

create or replace function public.delete_marketplace_credential(
  p_workspace_id uuid,
  p_connection_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Trusted server role is required';
  end if;
  if p_workspace_id is null or p_connection_id is null then
    raise exception using errcode = '22023', message = 'Invalid marketplace credential deletion';
  end if;

  delete from private.integration_credentials
  where workspace_id = p_workspace_id and connection_id = p_connection_id;
  get diagnostics v_deleted = row_count;
  return v_deleted = 1;
end;
$$;

revoke all on function public.store_marketplace_credential(uuid, uuid, text, smallint, text, text, text, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.get_marketplace_credential(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.delete_marketplace_credential(uuid, uuid)
  from public, anon, authenticated, service_role;

grant execute on function public.store_marketplace_credential(uuid, uuid, text, smallint, text, text, text, text, text)
  to service_role;
grant execute on function public.get_marketplace_credential(uuid, uuid)
  to service_role;
grant execute on function public.delete_marketplace_credential(uuid, uuid)
  to service_role;

comment on schema private is 'Non-Data-API storage for encrypted marketplace credentials and other server-only integration material.';
comment on table private.integration_credentials is
  'Envelope-encrypted marketplace OAuth/API credentials. Only a trusted server workload with KMS access may use the wrapped DEK.';
comment on function public.store_marketplace_credential(uuid, uuid, text, smallint, text, text, text, text, text) is
  'Stores an encrypted credential envelope for a matching active workspace connection. Trusted service role only.';
comment on function public.get_marketplace_credential(uuid, uuid) is
  'Returns the encrypted envelope for an exact workspace and connection. Trusted service role only.';
comment on function public.delete_marketplace_credential(uuid, uuid) is
  'Deletes the encrypted credential envelope for an exact workspace and connection. Trusted service role only.';
