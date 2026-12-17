revoke all on table public.profiles from anon, authenticated, public;
revoke all on table public.workspaces from anon, authenticated, public;
revoke all on table public.workspace_members from anon, authenticated, public;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert on table public.workspaces to authenticated;
grant select, insert on table public.workspace_members to authenticated;

revoke all on function public.provision_personal_workspace(text, text) from public, anon, authenticated;
grant execute on function public.provision_personal_workspace(text, text) to authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

drop index if exists public.workspace_members_user_status_idx;
