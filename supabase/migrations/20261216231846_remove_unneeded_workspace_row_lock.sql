create or replace function public.provision_personal_workspace(
  p_starting_hub text,
  p_full_name text default null
)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
  v_full_name text := nullif(pg_catalog.btrim(p_full_name), '');
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if p_starting_hub is null or p_starting_hub not in ('seller', 'affiliate', 'both') then
    raise exception using errcode = '22023', message = 'Invalid starting hub';
  end if;
  if v_full_name is not null and pg_catalog.char_length(v_full_name) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'Full name must contain 2 to 120 characters';
  end if;

  insert into public.profiles (id, full_name, starting_hub)
  values (v_user_id, v_full_name, p_starting_hub)
  on conflict (id) do update
    set full_name = coalesce(excluded.full_name, public.profiles.full_name),
        starting_hub = excluded.starting_hub;

  insert into public.workspaces (name, workspace_type, created_by)
  values ('Meu espaço', 'personal', v_user_id)
  on conflict (created_by) where workspace_type = 'personal' do nothing;

  -- The unique partial index plus ON CONFLICT serializes concurrent first-time provisioning.
  -- Avoid a row lock so authenticated does not need UPDATE on workspaces.
  select w.id into v_workspace_id
  from public.workspaces as w
  where w.created_by = v_user_id and w.workspace_type = 'personal';

  if v_workspace_id is null then
    raise exception using errcode = 'P0001', message = 'Personal workspace could not be provisioned';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role, status)
  values (v_workspace_id, v_user_id, 'owner', 'active')
  on conflict (workspace_id, user_id) do nothing;
  return v_workspace_id;
end;
$$;

revoke all on function public.provision_personal_workspace(text, text) from public, anon, authenticated;
grant execute on function public.provision_personal_workspace(text, text) to authenticated;
