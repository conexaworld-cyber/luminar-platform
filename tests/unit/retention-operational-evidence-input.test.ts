import { describe, expect, it } from "vitest";
import {
  parseRetentionOperationalEvidenceDecision,
  parseRetentionOperationalEvidenceSubmission
} from "../../src/lib/privacy/retention-operational-evidence-input";

const validSubmission = {
  policyKey: "auth_identity",
  evidenceKey: "implementation_verified",
  evidenceReference: "EVID-RET-2026-001",
  evidenceSha256: "a".repeat(64),
  validUntil: "2027-01-31"
};

describe("retention operational evidence input", () => {
  it("accepts a controlled reference, SHA-256 and a valid date", () => {
    expect(parseRetentionOperationalEvidenceSubmission(validSubmission).success).toBe(true);
  });

  it("rejects URLs instead of controlled evidence references", () => {
    expect(parseRetentionOperationalEvidenceSubmission({
      ...validSubmission,
      evidenceReference: "https://example.com/evidence"
    }).success).toBe(false);
  });

  it("rejects a malformed SHA-256 digest", () => {
    expect(parseRetentionOperationalEvidenceSubmission({
      ...validSubmission,
      evidenceSha256: "not-a-digest"
    }).success).toBe(false);
  });

  it("rejects impossible calendar dates", () => {
    expect(parseRetentionOperationalEvidenceSubmission({
      ...validSubmission,
      validUntil: "2027-02-30"
    }).success).toBe(false);
  });

  it("rejects categories and checks outside the governed catalogue", () => {
    expect(parseRetentionOperationalEvidenceSubmission({
      ...validSubmission,
      policyKey: "unknown_category"
    }).success).toBe(false);
    expect(parseRetentionOperationalEvidenceSubmission({
      ...validSubmission,
      evidenceKey: "unreviewed_control"
    }).success).toBe(false);
  });

  it("accepts a review decision that references a concrete submission event", () => {
    expect(parseRetentionOperationalEvidenceDecision({
      submissionEventId: "b1000000-0000-4000-8000-000000000001",
      decision: "validated",
      decisionReference: "REVIEW-RET-2026-001"
    }).success).toBe(true);
  });

  it("rejects unsupported review decisions or malformed references", () => {
    expect(parseRetentionOperationalEvidenceDecision({
      submissionEventId: "b1000000-0000-4000-8000-000000000001",
      decision: "approved",
      decisionReference: "REVIEW-RET-2026-001"
    }).success).toBe(false);
    expect(parseRetentionOperationalEvidenceDecision({
      submissionEventId: "not-a-uuid",
      decision: "rejected",
      decisionReference: "REVIEW-RET-2026-001"
    }).success).toBe(false);
  });
});
