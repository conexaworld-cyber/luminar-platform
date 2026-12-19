import { describe, expect, it } from "vitest";
import { resolveSelectedWorkspaceId } from "../../src/lib/workspace-selection";

const memberships = [
  { workspace_id: "workspace-a" },
  { workspace_id: "workspace-b" }
];

describe("resolveSelectedWorkspaceId", () => {
  it("preserves a preferred workspace only when it belongs to an active membership", () => {
    expect(resolveSelectedWorkspaceId(memberships, "workspace-b")).toBe("workspace-b");
  });

  it("does not select a workspace from an invalid or stale cookie", () => {
    expect(resolveSelectedWorkspaceId(memberships, "workspace-removed")).toBeNull();
  });

  it("selects the only active workspace without requiring an explicit choice", () => {
    expect(resolveSelectedWorkspaceId([memberships[0]], null)).toBe("workspace-a");
  });

  it("does not guess when multiple active workspaces exist without a selection", () => {
    expect(resolveSelectedWorkspaceId(memberships, null)).toBeNull();
  });

  it("returns null when the user has no active memberships", () => {
    expect(resolveSelectedWorkspaceId([], "workspace-a")).toBeNull();
  });
});
