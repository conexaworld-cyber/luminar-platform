-- Store marketplace credentials with the existing Supabase Vault extension.
-- Vault encrypts and authenticates secrets at rest in Postgres and in backups.
-- The decrypted view is intentionally inaccessible to API roles; only these
-- server-role-checked SECURITY DEFINER functions may read it.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

create table private.integration_credentials (
  connection_id uuid primary key,
  workspace_id uuid not null,
  marketplace_key text not null
    check (marketplace_key in ('shopee', 'mercado-livre', 'amazon', 'shein', 'aliexpress')),
  vault_secret_id uuid not null unique,
  credential_version bigint not null default 1 check (credential_version > 0),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint integration_credentials_connection_fk
    foreign key (workspace_id, connection_id)
    references public.marketplace_connections (workspace_id, id)
    on delete restrict
);

create index integration_credentials_workspace_idx
  on private.integration_credentials (workspace_id, marketplace_key);

alter table private.integration_credentials enable row level security;

revoke all on table private.integration_credentials
  from public, anon, authenticated, service_role;

-- Vault remains usable by the database owner and Supabase dashboard, but not
-- directly by API roles. The public RPC wrappers below form the narrow path.
revoke all on schema vault from public, anon, authenticated, service_role;
revoke all on table vault.secrets from public, anon, authenticated, service_role;
revoke all on table vault.decrypted_secrets from public, anon, authenticated, service_role;
revoke all on function vault.create_secret(text, text, text, uuid)
  from public, anon, authenticated, service_role;
revoke all on function vault.update_secret(uuid, text, text, text, uuid)
  from public, anon, authenticated, service_role;

create or replace function public.store_marketplace_credential(
  p_workspace_id uuid,
  p_connection_id uuid,
  p_marketplace_key text,
  p_credentials jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_connection_status text;
  v_secret_id uuid;
  v_existing_version bigint;
  v_next_version bigint;
  v_secret_name text;
  v_secret_description text;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Trusted server role is required';
  end if;

  if p_workspace_id is null
     or p_connection_id is null
     or p_marketplace_key is null
     or p_marketplace_key not in ('shopee', 'mercado-livre', 'amazon', 'shein', 'aliexpress')
     or p_credentials is null
     or pg_catalog.jsonb_typeof(p_credentials) <> 'object'
     or pg_catalog.octet_length(p_credentials::text) > 65536 then
    raise exception using errcode = '22023', message = 'Invalid marketplace credential input';
  end if;

  select c.status into v_connection_status
  from public.marketplace_connections as c
  where c.id = p_connection_id
    and c.workspace_id = p_workspace_id
    and c.marketplace_key = p_marketplace_key
  for update;

  if not found or v_connection_status not in (
    'pending_authorization', 'active', 'expired', 'needs_reauth'
  ) then
    raise exception using errcode = '42501', message = 'A matching non-disconnected marketplace connection is required';
  end if;

  v_secret_name := 'luminar_marketplace_' || p_connection_id::text;
  v_secret_description := 'workspace=' || p_workspace_id::text
    || '; marketplace=' || p_marketplace_key
    || '; connection=' || p_connection_id::text;

  select c.vault_secret_id, c.credential_version
    into v_secret_id, v_existing_version
  from private.integration_credentials as c
  where c.connection_id = p_connection_id
    and c.workspace_id = p_workspace_id
    and c.marketplace_key = p_marketplace_key
  for update;

  if found then
    if exists (select 1 from vault.secrets as s where s.id = v_secret_id) then
      perform vault.update_secret(
        v_secret_id,
        p_credentials::text,
        v_secret_name,
        v_secret_description,
        null
      );
    else
      v_secret_id := vault.create_secret(
        p_credentials::text,
        v_secret_name,
        v_secret_description,
        null
      );
    end if;

    v_next_version := v_existing_version + 1;
    update private.integration_credentials
    set vault_secret_id = v_secret_id,
        credential_version = v_next_version,
        updated_at = pg_catalog.now()
    where connection_id = p_connection_id
      and workspace_id = p_workspace_id
      and marketplace_key = p_marketplace_key;
  else
    v_secret_id := vault.create_secret(
      p_credentials::text,
      v_secret_name,
      v_secret_description,
      null
    );

    insert into private.integration_credentials (
      workspace_id,
      connection_id,
      marketplace_key,
      vault_secret_id,
      credential_version
    ) values (
      p_workspace_id,
      p_connection_id,
      p_marketplace_key,
      v_secret_id,
      1
    );

    v_next_version := 1;
  end if;

  return v_next_version;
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
  v_marketplace_key text;
  v_credential_version bigint;
  v_secret_id uuid;
  v_decrypted_secret text;
  v_credentials jsonb;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Trusted server role is required';
  end if;

  if p_workspace_id is null or p_connection_id is null then
    raise exception using errcode = '22023', message = 'Invalid marketplace credential lookup';
  end if;

  select c.marketplace_key, c.credential_version, c.vault_secret_id
    into v_marketplace_key, v_credential_version, v_secret_id
  from private.integration_credentials as c
  join public.marketplace_connections as connection
    on connection.workspace_id = c.workspace_id
   and connection.id = c.connection_id
   and connection.marketplace_key = c.marketplace_key
  where c.workspace_id = p_workspace_id
    and c.connection_id = p_connection_id;

  if not found then
    return null;
  end if;

  select d.decrypted_secret into v_decrypted_secret
  from vault.decrypted_secrets as d
  where d.id = v_secret_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'Vault secret is missing for this marketplace connection';
  end if;

  begin
    v_credentials := v_decrypted_secret::jsonb;
  exception when others then
    raise exception using errcode = 'P0001', message = 'Vault secret payload is not valid JSON';
  end;

  if pg_catalog.jsonb_typeof(v_credentials) <> 'object' then
    raise exception using errcode = 'P0001', message = 'Vault secret payload must be a JSON object';
  end if;

  return pg_catalog.jsonb_build_object(
    'workspace_id', p_workspace_id,
    'connection_id', p_connection_id,
    'marketplace_key', v_marketplace_key,
    'credential_version', v_credential_version,
    'credentials', v_credentials
  );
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
  v_secret_id uuid;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Trusted server role is required';
  end if;

  if p_workspace_id is null or p_connection_id is null then
    raise exception using errcode = '22023', message = 'Invalid marketplace credential deletion';
  end if;

  select c.vault_secret_id into v_secret_id
  from private.integration_credentials as c
  where c.workspace_id = p_workspace_id
    and c.connection_id = p_connection_id
  for update;

  if not found then
    return false;
  end if;

  delete from private.integration_credentials
  where workspace_id = p_workspace_id
    and connection_id = p_connection_id;

  delete from vault.secrets
  where id = v_secret_id;

  return true;
end;
$$;

revoke all on function public.store_marketplace_credential(uuid, uuid, text, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.get_marketplace_credential(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.delete_marketplace_credential(uuid, uuid)
  from public, anon, authenticated, service_role;

grant execute on function public.store_marketplace_credential(uuid, uuid, text, jsonb)
  to service_role;
grant execute on function public.get_marketplace_credential(uuid, uuid)
  to service_role;
grant execute on function public.delete_marketplace_credential(uuid, uuid)
  to service_role;

comment on table private.integration_credentials is
  'Maps marketplace connections to Supabase Vault encrypted secrets. Direct API-role access is revoked.';
comment on function public.store_marketplace_credential(uuid, uuid, text, jsonb) is
  'Stores or rotates a marketplace credential in Supabase Vault. Trusted server role only.';
comment on function public.get_marketplace_credential(uuid, uuid) is
  'Returns decrypted credentials only through a trusted server-role-only RPC.';
comment on function public.delete_marketplace_credential(uuid, uuid) is
  'Deletes the Vault secret and metadata for an exact workspace connection. Trusted server role only.';
