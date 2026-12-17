export type WorkspaceMembershipReference = {
  workspace_id: string;
};

export function resolveSelectedWorkspaceId(
  memberships: readonly WorkspaceMembershipReference[],
  preferredWorkspaceId: string | null | undefined
): string | null {
  if (preferredWorkspaceId && memberships.some((item) => item.workspace_id === preferredWorkspaceId)) {
    return preferredWorkspaceId;
  }

  return memberships.length === 1 ? memberships[0].workspace_id : null;
}
