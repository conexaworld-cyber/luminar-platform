import { describe, expect, it } from "vitest";
import { getPrivacyAdminPermissions } from "../../src/lib/privacy/operator-access";

describe("privacy admin permissions", () => {
  it("denies access when app metadata has no internal role", () => {
    expect(getPrivacyAdminPermissions({})).toEqual({
      canAccessQueue: false,
      canManageRequests: false,
      canRecordLegalReview: false,
      canValidateOperationalEvidence: false,
      canAccessRetentionGovernance: false
    });
  });

  it("grants request operations and retention evidence submission to the privacy operator", () => {
    expect(getPrivacyAdminPermissions({ privacy_operator: true })).toEqual({
      canAccessQueue: true,
      canManageRequests: true,
      canRecordLegalReview: false,
      canValidateOperationalEvidence: false,
      canAccessRetentionGovernance: true
    });
  });

  it("grants legal policy review without granting operator-only request actions", () => {
    expect(getPrivacyAdminPermissions({ privacy_legal_reviewer: true })).toEqual({
      canAccessQueue: true,
      canManageRequests: false,
      canRecordLegalReview: true,
      canValidateOperationalEvidence: false,
      canAccessRetentionGovernance: true
    });
  });

  it("grants operational evidence validation without access to the privacy request queue", () => {
    expect(getPrivacyAdminPermissions({ privacy_evidence_reviewer: true })).toEqual({
      canAccessQueue: false,
      canManageRequests: false,
      canRecordLegalReview: false,
      canValidateOperationalEvidence: true,
      canAccessRetentionGovernance: true
    });
  });

  it("does not treat user metadata as an authorization input", () => {
    const user: { user_metadata: Record<string, boolean>; app_metadata?: unknown } = {
      user_metadata: {
        privacy_operator: true,
        privacy_legal_reviewer: true,
        privacy_evidence_reviewer: true
      }
    };
    expect(getPrivacyAdminPermissions(user.app_metadata)).toEqual({
      canAccessQueue: false,
      canManageRequests: false,
      canRecordLegalReview: false,
      canValidateOperationalEvidence: false,
      canAccessRetentionGovernance: false
    });
  });

  it("rejects arrays and primitive values as role metadata", () => {
    expect(getPrivacyAdminPermissions(["privacy_operator"])).toMatchObject({
      canAccessQueue: false,
      canManageRequests: false,
      canRecordLegalReview: false,
      canValidateOperationalEvidence: false,
      canAccessRetentionGovernance: false
    });
    expect(getPrivacyAdminPermissions("privacy_operator").canAccessQueue).toBe(false);
  });
});
