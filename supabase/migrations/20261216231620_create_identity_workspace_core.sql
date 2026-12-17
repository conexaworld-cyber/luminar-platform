create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  starting_hub text not null check (starting_hub in ('seller', 'affiliate', 'both')),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint profiles_full_name_length check (
    full_name is null or pg_catalog.char_length(pg_catalog.btrim(full_name)) between 2 and 120
  )
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Meu espaço',
  workspace_type text not null default 'personal' check (workspace_type = 'personal'),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint workspaces_name_length check (
    pg_catalog.char_length(pg_catalog.btrim(name)) between 2 and 80
  )
);

create unique index workspaces_one_personal_per_owner
  on public.workspaces (created_by)
  where workspace_type = 'personal';

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'analyst', 'member')),
  status text not null default 'active' check (status in ('active', 'invited', 'suspended')),
  created_at timestamptz not null default pg_catalog.now(),
  primary key (workspace_id, user_id)
);

create unique index workspace_members_one_owner
  on public.workspace_members (workspace_id)
  where role = 'owner';

create index workspace_members_user_status_idx
  on public.workspace_members (user_id, status);

create or replace function public.set_updated_at()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger workspaces_set_updated_at
before update on public.workspaces
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy workspaces_select_member_or_creator on public.workspaces
  for select to authenticated using (
    created_by = (select auth.uid())
    or exists (
      select 1 from public.workspace_members as wm
      where wm.workspace_id = id
        and wm.user_id = (select auth.uid())
        and wm.status = 'active'
    )
  );
create policy workspaces_insert_personal_self on public.workspaces
  for insert to authenticated
  with check (created_by = (select auth.uid()) and workspace_type = 'personal');

create policy workspace_members_select_own on public.workspace_members
  for select to authenticated using (user_id = (select auth.uid()));
create policy workspace_members_insert_personal_owner on public.workspace_members
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and role = 'owner'
    and status = 'active'
    and exists (
      select 1 from public.workspaces as w
      where w.id = workspace_id
        and w.created_by = (select auth.uid())
        and w.workspace_type = 'personal'
    )
  );

revoke all on table public.profiles from anon, public;
revoke all on table public.workspaces from anon, public;
revoke all on table public.workspace_members from anon, public;
grant usage on schema public to authenticated;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert on table public.workspaces to authenticated;
grant select, insert on table public.workspace_members to authenticated;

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

  select w.id into v_workspace_id
  from public.workspaces as w
  where w.created_by = v_user_id and w.workspace_type = 'personal'
  for update;

  if v_workspace_id is null then
    raise exception using errcode = 'P0001', message = 'Personal workspace could not be provisioned';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role, status)
  values (v_workspace_id, v_user_id, 'owner', 'active')
  on conflict (workspace_id, user_id) do nothing;

  return v_workspace_id;
end;
$$;

revoke all on function public.provision_personal_workspace(text, text) from public, anon;
grant execute on function public.provision_personal_workspace(text, text) to authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

comment on table public.profiles is 'Luminar profile data keyed to Supabase Auth; starting_hub is a navigation preference, not an entitlement.';
comment on table public.workspaces is 'Tenant boundary for Luminar operational data. Initial release provisions one personal workspace per user.';
comment on table public.workspace_members is 'Workspace membership and role assignments. Initial release creates the personal owner membership only.';
comment on function public.provision_personal_workspace(text, text) is 'Idempotently creates the authenticated user profile, one personal workspace and owner membership. SECURITY INVOKER; identity comes from auth.uid().';
