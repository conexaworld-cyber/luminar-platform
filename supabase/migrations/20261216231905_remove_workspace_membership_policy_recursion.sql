drop policy workspaces_select_member_or_creator on public.workspaces;

create policy workspaces_select_personal_owner
  on public.workspaces
  for select
  to authenticated
  using (created_by = (select auth.uid()) and workspace_type = 'personal');
