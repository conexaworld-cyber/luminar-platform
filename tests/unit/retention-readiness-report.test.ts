import { describe, expect, it } from "vitest";
import {
  buildRetentionReadinessReport,
  type RetentionLatestReviewRow,
  type RetentionRegistryRow
} from "../../src/lib/privacy/retention-readiness-report";
import { RETENTION_POLICY_KEYS } from "../../src/lib/privacy/retention-release-readiness";

const policies: RetentionRegistryRow[] = RETENTION_POLICY_KEYS.map((policy_key) => ({
  policy_key,
  data_category: policy_key,
  system_area: "Test area",
  processing_purpose: "Test purpose",
  retention_trigger: "Test trigger based on an operational event."
}));

const approvedReview: RetentionLatestReviewRow = {
  policy_key: "legal_acceptance_evidence",
  policy_revision: 1,
  review_decision: "approved",
  retention_period_days: 365,
  disposition: "archive",
  approval_document_sha256: "a".repeat(64),
  approved_at: "2026-12-17T00:00:00.000Z"
};

describe("retention readiness report adapter", () => {
  it("uses only the latest review snapshot supplied by the server", () => {
    const report = buildRetentionReadinessReport({
      policies,
      latestReviews: [approvedReview],
      archiveSchemaAvailable: false,
      acceptanceLedgerAvailable: true,
      sourceAcceptanceCount: 0,
      archivedEvidenceCount: null
    });

    expect(report.metrics.currentLegalApprovalCount).toBe(1);
    const legal = report.readiness.categoryResults.find(
      (item) => item.policyKey === "legal_acceptance_evidence"
    );
    expect(legal?.blockers).toContain("A implementação técnica ainda não foi verificada.");
    expect(legal?.ready).toBe(false);
  });

  it("never promotes missing technical attestations to true", () => {
    const report = buildRetentionReadinessReport({
      policies,
      latestReviews: RETENTION_POLICY_KEYS.map((policy_key) => ({
        ...approvedReview,
        policy_key
      })),
      archiveSchemaAvailable: true,
      acceptanceLedgerAvailable: true,
      sourceAcceptanceCount: 4,
      archivedEvidenceCount: 4
    });

    expect(report.metrics.technicalEvidenceCategoryCount).toBe(0);
    expect(report.readiness.allTenCategoriesReady).toBe(false);
    expect(report.readiness.categoryResults.every((item) => !item.ready)).toBe(true);
    expect(report.readiness.accountDeletionEnabled).toBe(false);
  });

  it("does not infer integrity verification from matching row counts", () => {
    const report = buildRetentionReadinessReport({
      policies,
      latestReviews: [],
      archiveSchemaAvailable: true,
      acceptanceLedgerAvailable: true,
      sourceAcceptanceCount: 0,
      archivedEvidenceCount: 0
    });

    expect(report.metrics.acceptanceArchiveReconciliationVerified).toBe(false);
    expect(report.readiness.globalBlockers).toContain(
      "Não há reconciliação comprovando que todas as evidências de aceite foram arquivadas e verificadas."
    );
  });

  it("keeps global security and release reviews closed until they are recorded", () => {
    const report = buildRetentionReadinessReport({
      policies,
      latestReviews: [],
      archiveSchemaAvailable: false,
      acceptanceLedgerAvailable: false,
      sourceAcceptanceCount: null,
      archivedEvidenceCount: null
    });

    expect(report.metrics.independentSecurityReviewRecorded).toBe(false);
    expect(report.metrics.guardReleaseMigrationReviewed).toBe(false);
    expect(report.readiness.canRequestSeparateGuardReleaseReview).toBe(false);
  });
});
