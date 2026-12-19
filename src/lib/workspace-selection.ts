export type WorkspaceMembership = { workspace_id: string };

export function resolveActiveWorkspaceId(
  memberships: readonly WorkspaceMembership[],
  cookieWorkspaceId: string | null
): string | null {
  if (cookieWorkspaceId && memberships.some((membership) => membership.workspace_id === cookieWorkspaceId)) {
    return cookieWorkspaceId;
  }
  return memberships.length === 1 ? memberships[0].workspace_id : null;
}

export function resolveSelectedWorkspaceId(
  memberships: readonly WorkspaceMembership[],
  preferredWorkspaceId: string | null | undefined
): string | null {
  return resolveActiveWorkspaceId(memberships, preferredWorkspaceId ?? null);
}
