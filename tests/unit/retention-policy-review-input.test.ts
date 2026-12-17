import { describe, expect, it } from "vitest";
import { parseRetentionPolicyReviewInput } from "../../src/lib/privacy/retention-policy-review-input";

const approved = {
  policyKey: "legal_acceptance_evidence",
  reviewDecision: "approved",
  retentionTrigger: "After the approved account closure event.",
  retentionPeriodDays: 365,
  disposition: "archive",
  legalBasisReference: "LGPD.ART.16",
  approvalReference: "LEGAL-OPINION-2026-001",
  approvalDocumentSha256: "a".repeat(64)
};

describe("retention policy review input", () => {
  it("accepts a fully documented approval", () => {
    expect(parseRetentionPolicyReviewInput(approved).success).toBe(true);
  });
  it("accepts non-approval without active retention fields", () => {
    expect(parseRetentionPolicyReviewInput({
      ...approved, reviewDecision: "changes_requested",
      retentionPeriodDays: null, disposition: null, approvalDocumentSha256: null
    }).success).toBe(true);
  });
  it("requires period, disposition and document hash for approval", () => {
    expect(parseRetentionPolicyReviewInput({ ...approved, retentionPeriodDays: null }).success).toBe(false);
    expect(parseRetentionPolicyReviewInput({ ...approved, disposition: null }).success).toBe(false);
    expect(parseRetentionPolicyReviewInput({ ...approved, approvalDocumentSha256: null }).success).toBe(false);
  });
  it("rejects active retention settings on non-approved decisions", () => {
    expect(parseRetentionPolicyReviewInput({ ...approved, reviewDecision: "rejected" }).success).toBe(false);
  });
  it("rejects invalid category keys and uncontrolled references", () => {
    expect(parseRetentionPolicyReviewInput({ ...approved, policyKey: "Unknown Policy" }).success).toBe(false);
    expect(parseRetentionPolicyReviewInput({ ...approved, legalBasisReference: "!" }).success).toBe(false);
    expect(parseRetentionPolicyReviewInput({ ...approved, approvalReference: " " }).success).toBe(false);
  });
  it("rejects invalid hash and oversized retention period", () => {
    expect(parseRetentionPolicyReviewInput({ ...approved, approvalDocumentSha256: "not-a-hash" }).success).toBe(false);
    expect(parseRetentionPolicyReviewInput({ ...approved, retentionPeriodDays: 36501 }).success).toBe(false);
  });
  it("requires a defined retention trigger", () => {
    expect(parseRetentionPolicyReviewInput({ ...approved, retentionTrigger: "short" }).success).toBe(false);
  });
});
