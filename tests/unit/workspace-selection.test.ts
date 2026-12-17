import { describe, expect, it } from "vitest";
import { resolveActiveWorkspaceId, type WorkspaceMembership } from "../../src/lib/workspace-selection";

const memberships: WorkspaceMembership[] = [
  { workspace_id: "workspace-a" },
  { workspace_id: "workspace-b" }
];

describe("resolveActiveWorkspaceId", () => {
  it("keeps the cookie workspace only when it belongs to an active membership", () => {
    expect(resolveActiveWorkspaceId(memberships, "workspace-b")).toBe("workspace-b");
  });

  it("ignores a stale cookie and requires an explicit choice for multiple memberships", () => {
    expect(resolveActiveWorkspaceId(memberships, "workspace-removed")).toBeNull();
    expect(resolveActiveWorkspaceId(memberships, null)).toBeNull();
  });

  it("selects the only active membership when no valid cookie exists", () => {
    expect(resolveActiveWorkspaceId([memberships[0]], null)).toBe("workspace-a");
    expect(resolveActiveWorkspaceId([memberships[0]], "workspace-removed")).toBe("workspace-a");
  });

  it("returns null when the user has no active memberships", () => {
    expect(resolveActiveWorkspaceId([], "workspace-a")).toBeNull();
  });
});
