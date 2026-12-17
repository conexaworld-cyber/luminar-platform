import { describe, expect, it } from "vitest";
import {
  buildRetentionReadinessReport,
  type RetentionLatestReviewRow,
  type RetentionOperationalEvidenceRow,
  type RetentionRegistryRow
} from "../../src/lib/privacy/retention-readiness-report";
import { RETENTION_POLICY_KEYS } from "../../src/lib/privacy/retention-release-readiness";
import { RETENTION_OPERATIONAL_EVIDENCE_KEYS } from "../../src/lib/privacy/retention-operational-evidence-input";

const policies: RetentionRegistryRow[] = RETENTION_POLICY_KEYS.map((policy_key) => ({
  policy_key,
  data_category: policy_key,
  system_area: "Test area",
  processing_purpose: "Test purpose",
  retention_trigger: "Test trigger based on an operational event."
}));

const approvedReviews: RetentionLatestReviewRow[] = RETENTION_POLICY_KEYS.map((policy_key) => ({
  policy_key,
  policy_revision: 1,
  review_decision: "approved",
  retention_period_days: 365,
  disposition: "archive",
  approval_document_sha256: "a".repeat(64),
  approved_at: "2026-12-17T00:00:00.000Z"
}));

const NOW = new Date("2026-12-17T12:00:00.000Z");

function evidence(
  policyKey: string,
  evidenceKey: (typeof RETENTION_OPERATIONAL_EVIDENCE_KEYS)[number],
  status: RetentionOperationalEvidenceRow["current_status"] = "validated",
  validUntil = "2027-01-17T23:59:59.999Z"
): RetentionOperationalEvidenceRow {
  return {
    submission_event_id: policyKey + "-" + evidenceKey,
    policy_key: policyKey,
    evidence_key: evidenceKey,
    attestation_revision: 1,
    accountable_owner_user_id: "b1000000-0000-4000-8000-000000000001",
    evidence_reference: "TEST-EVID-001",
    evidence_sha256: "b".repeat(64),
    valid_until: validUntil,
    submitted_at: "2026-12-17T10:00:00.000Z",
    current_status: status,
    decision_event_id: status === "pending_review" ? null : "d1000000-0000-4000-8000-000000000001",
    reviewer_user_id: status === "pending_review" ? null : "b1000000-0000-4000-8000-000000000002",
    reviewer_role: status === "pending_review" ? null : "privacy_evidence_reviewer",
    decision_reference: status === "pending_review" ? null : "TEST-REVIEW-001",
    reviewed_at: status === "pending_review" ? null : "2026-12-17T11:00:00.000Z"
  };
}

function build(overrides: Partial<Parameters<typeof buildRetentionReadinessReport>[0]> = {}) {
  return buildRetentionReadinessReport({
    policies,
    latestReviews: approvedReviews,
    operationalEvidence: [],
    operationalEvidenceHistoryAvailable: true,
    archiveSchemaAvailable: false,
    acceptanceLedgerAvailable: true,
    sourceAcceptanceCount: 0,
    archivedEvidenceCount: null,
    now: NOW,
    ...overrides
  });
}

describe("retention readiness report adapter", () => {
  it("uses the current legal decision and does not infer operational proof from approval", () => {
    const report = build();
    expect(report.metrics.currentLegalApprovalCount).toBe(10);
    expect(report.metrics.technicalEvidenceCategoryCount).toBe(0);
    const legal = report.readiness.categoryResults.find(
      (item) => item.policyKey === "legal_acceptance_evidence"
    );
    expect(legal?.blockers).toContain("A implementação técnica ainda não foi verificada.");
    expect(legal?.ready).toBe(false);
  });

  it("counts a category only after all five latest operational checks are validated and current", () => {
    const allFive = RETENTION_OPERATIONAL_EVIDENCE_KEYS.map((key) =>
      evidence("auth_identity", key)
    );
    const report = build({ operationalEvidence: allFive });
    const category = report.readiness.categoryResults.find((item) => item.policyKey === "auth_identity");

    expect(report.metrics.submittedOperationalCheckCount).toBe(5);
    expect(report.metrics.validatedOperationalCheckCount).toBe(5);
    expect(report.metrics.pendingOperationalCheckCount).toBe(0);
    expect(report.metrics.rejectedOperationalCheckCount).toBe(0);
    expect(report.metrics.expiredOperationalCheckCount).toBe(0);
    expect(report.metrics.technicalEvidenceCategoryCount).toBe(1);
    expect(category?.blockers).not.toContain("A implementação técnica ainda não foi verificada.");
    expect(category?.blockers).not.toContain("O inventário de dados ainda não foi reconciliado com as fontes reais.");
    expect(report.readiness.accountDeletionEnabled).toBe(false);
  });

  it("does not count pending or rejected events as proof", () => {
    const rows = [
      evidence("auth_identity", "implementation_verified", "pending_review"),
      evidence("auth_identity", "data_inventory_reconciled", "rejected")
    ];
    const report = build({ operationalEvidence: rows });
    expect(report.metrics.validatedOperationalCheckCount).toBe(0);
    expect(report.metrics.submittedOperationalCheckCount).toBe(2);
    expect(report.metrics.pendingOperationalCheckCount).toBe(1);
    expect(report.metrics.rejectedOperationalCheckCount).toBe(1);
    expect(report.readiness.categoryResults.find((item) => item.policyKey === "auth_identity")?.ready).toBe(false);
  });

  it("does not count an expired validation as current technical evidence", () => {
    const rows = RETENTION_OPERATIONAL_EVIDENCE_KEYS.map((key) =>
      evidence("auth_identity", key, "validated", "2026-12-17T11:59:59.999Z")
    );
    const report = build({ operationalEvidence: rows });
    expect(report.metrics.validatedOperationalCheckCount).toBe(0);
    expect(report.metrics.expiredOperationalCheckCount).toBe(5);
    expect(report.metrics.submittedOperationalCheckCount).toBe(5);
    expect(report.metrics.technicalEvidenceCategoryCount).toBe(0);
  });

  it("fails closed when the operational history view is unavailable", () => {
    const rows = RETENTION_OPERATIONAL_EVIDENCE_KEYS.map((key) =>
      evidence("auth_identity", key)
    );
    const report = build({
      operationalEvidence: rows,
      operationalEvidenceHistoryAvailable: false
    });
    expect(report.metrics.technicalEvidenceCategoryCount).toBe(0);
    expect(report.readiness.categoryResults.every((item) => !item.ready)).toBe(true);
  });

  it("does not infer archive integrity from matching row counts", () => {
    const report = build({
      sourceAcceptanceCount: 0,
      archivedEvidenceCount: 0
    });
    expect(report.metrics.acceptanceArchiveReconciliationVerified).toBe(false);
    expect(report.readiness.globalBlockers).toContain(
      "Não há reconciliação comprovando que todas as evidências de aceite foram arquivadas e verificadas."
    );
  });

  it("keeps independent security review and deletion-guard release closed", () => {
    const report = build();
    expect(report.metrics.independentSecurityReviewRecorded).toBe(false);
    expect(report.metrics.guardReleaseMigrationReviewed).toBe(false);
    expect(report.readiness.canRequestSeparateGuardReleaseReview).toBe(false);
    expect(report.readiness.accountDeletionEnabled).toBe(false);
  });
});
