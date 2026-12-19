export type WorkspaceRole = "owner" | "admin" | "member" | "analyst";

export type WorkspaceOption = {
  id: string;
  name: string;
  role: WorkspaceRole;
};

export type WorkspaceSwitcherOptions = {
  workspaces: WorkspaceOption[];
  selectedWorkspaceId: string | null;
};
