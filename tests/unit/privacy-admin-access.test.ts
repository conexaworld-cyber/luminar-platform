import { describe, expect, it } from "vitest";
import { getPrivacyAdminPermissions } from "../../src/lib/privacy/operator-access";

describe("privacy admin permissions", () => {
  it("denies access when app metadata has no internal role", () => {
    expect(getPrivacyAdminPermissions({})).toEqual({
      canAccessQueue: false,
      canManageRequests: false,
      canRecordLegalReview: false
    });
  });

  it("grants case management only to the server-managed privacy operator claim", () => {
    expect(getPrivacyAdminPermissions({ privacy_operator: true })).toEqual({
      canAccessQueue: true,
      canManageRequests: true,
      canRecordLegalReview: false
    });
  });

  it("grants legal review separately from operational case management", () => {
    expect(getPrivacyAdminPermissions({ privacy_legal_reviewer: true })).toEqual({
      canAccessQueue: true,
      canManageRequests: false,
      canRecordLegalReview: true
    });
  });

  it("does not treat user metadata as an authorization input", () => {
    const user: { user_metadata: Record<string, boolean>; app_metadata?: unknown } = {
      user_metadata: { privacy_operator: true, privacy_legal_reviewer: true }
    };
    expect(getPrivacyAdminPermissions(user.app_metadata)).toEqual({
      canAccessQueue: false,
      canManageRequests: false,
      canRecordLegalReview: false
    });
  });

  it("rejects arrays and primitive values as role metadata", () => {
    expect(getPrivacyAdminPermissions(["privacy_operator"])).toMatchObject({
      canAccessQueue: false,
      canManageRequests: false,
      canRecordLegalReview: false
    });
    expect(getPrivacyAdminPermissions("privacy_operator").canAccessQueue).toBe(false);
  });
});
