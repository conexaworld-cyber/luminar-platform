-- Workspace metadata is visible only to active members or its creator.
-- A SECURITY DEFINER predicate avoids recursive RLS evaluation and derives
-- the caller identity exclusively from auth.uid().
create or replace function public.is_current_user_active_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members as wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
      and wm.status = 'active'
  );
$$;
revoke all on function public.is_current_user_active_workspace_member(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.is_current_user_active_workspace_member(uuid) to authenticated;
drop policy if exists workspaces_select_personal_owner on public.workspaces;
create policy workspaces_select_member_or_creator on public.workspaces
  for select to authenticated
  using (created_by = (select auth.uid()) or (select public.is_current_user_active_workspace_member(id)));
comment on function public.is_current_user_active_workspace_member(uuid) is
  'RLS predicate exposing workspace metadata only to the authenticated user with active membership; identity comes from auth.uid().';
