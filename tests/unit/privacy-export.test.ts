import { describe, expect, it } from "vitest";
import { buildPersonalDataExport } from "../../src/lib/privacy/export";

describe("buildPersonalDataExport", () => {
  it("creates a versioned bundle with only the supplied account-scoped collections", () => {
    const result = buildPersonalDataExport(
      { userId: "user-a", email: "a@example.com", accountCreatedAt: "2026-01-01T00:00:00.000Z" },
      {
        profile: { id: "user-a", full_name: "Account A" },
        ownedWorkspaces: [{ id: "workspace-a", created_by: "user-a" }],
        memberships: [{ workspace_id: "workspace-b", user_id: "user-a", role: "member" }],
        legalAcceptances: [{ id: "acceptance-a", action_type: "accepted_terms" }],
        privacyRequests: [{ id: "request-a", request_type: "export" }]
      },
      "2026-12-17T00:00:00.000Z"
    );

    expect(result.format).toBe("luminar-personal-data-export");
    expect(result.format_version).toBe(1);
    expect(result.generated_at).toBe("2026-12-17T00:00:00.000Z");
    expect(result.subject.user_id).toBe("user-a");
    expect(result.data.workspaces_created_by_you).toHaveLength(1);
    expect(result.data.your_workspace_memberships[0]).toEqual({
      workspace_id: "workspace-b",
      user_id: "user-a",
      role: "member"
    });
    expect(JSON.stringify(result)).not.toContain("user-b");
  });

  it("documents data domains that are not yet stored instead of fabricating records", () => {
    const result = buildPersonalDataExport(
      { userId: "user-a", email: null, accountCreatedAt: "2026-01-01T00:00:00.000Z" },
      {
        profile: null,
        ownedWorkspaces: [],
        memberships: [],
        legalAcceptances: [],
        privacyRequests: []
      }
    );

    expect(result.coverage.excluded_not_currently_persisted).toContain("wallets, credits, subscriptions and billing records");
    expect(result.coverage.row_limit_per_collection).toBe(1000);
    expect(JSON.stringify(result)).not.toContain("secret-test-value");
  });

  it("caps large collections and explicitly reports truncation", () => {
    const workspaces = Array.from({ length: 1001 }, (_, index) => ({
      id: `workspace-${index}`,
      created_by: "user-a"
    }));
    const result = buildPersonalDataExport(
      { userId: "user-a", email: null, accountCreatedAt: "2026-01-01T00:00:00.000Z" },
      {
        profile: null,
        ownedWorkspaces: workspaces,
        memberships: [],
        legalAcceptances: [],
        privacyRequests: []
      }
    );

    expect(result.data.workspaces_created_by_you).toHaveLength(1000);
    expect(result.coverage.truncated_collections).toEqual(["workspaces_created_by_you"]);
  });
});
