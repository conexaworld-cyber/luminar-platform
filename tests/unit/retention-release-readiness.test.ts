import { describe, expect, it } from "vitest";
import {
  evaluateRetentionReleaseReadiness,
  RETENTION_POLICY_KEYS,
  type RetentionCategoryEvidence,
  type RetentionReleaseGateInput
} from "../../src/lib/privacy/retention-release-readiness";

function readyCategory(policyKey: string): RetentionCategoryEvidence {
  return {
    policyKey,
    latestReview: {
      reviewDecision: "approved",
      retentionPeriodDays: 90,
      disposition: "manual_review",
      approvalDocumentSha256: "a".repeat(64)
    },
    technicalEvidence: {
      implementationVerified: true,
      dataInventoryReconciled: true,
      lifecycleTestsPassed: true,
      accountableOwnerAssigned: true,
      monitoringEnabled: true
    }
  };
}

function fullyReadyInput(): RetentionReleaseGateInput {
  return {
    categories: RETENTION_POLICY_KEYS.map(readyCategory),
    evidenceArchiveMigrationLive: true,
    allAcceptanceEvidenceArchivedAndVerified: true,
    independentSecurityReviewComplete: true,
    separateReleaseMigrationReviewed: true
  };
}

describe("retention release readiness", () => {
  it("covers exactly the ten registered categories", () => {
    expect(RETENTION_POLICY_KEYS).toHaveLength(10);
    const result = evaluateRetentionReleaseReadiness(fullyReadyInput());
    expect(result.missingPolicyKeys).toEqual([]);
    expect(result.duplicatePolicyKeys).toEqual([]);
    expect(result.unexpectedPolicyKeys).toEqual([]);
    expect(result.allTenCategoriesReady).toBe(true);
  });

  it("never enables account deletion, even when every review gate passes", () => {
    const result = evaluateRetentionReleaseReadiness(fullyReadyInput());
    expect(result.canRequestSeparateGuardReleaseReview).toBe(true);
    expect(result.accountDeletionEnabled).toBe(false);
  });

  it("blocks an unreviewed or superseded category", () => {
    const input = fullyReadyInput();
    input.categories = input.categories.map((item) =>
      item.policyKey === "product_analytics"
        ? { ...item, latestReview: { ...item.latestReview!, reviewDecision: "changes_requested" } }
        : item
    );
    const result = evaluateRetentionReleaseReadiness(input);
    const analytics = result.categoryResults.find((item) => item.policyKey === "product_analytics");
    expect(analytics?.ready).toBe(false);
    expect(analytics?.blockers).toContain("A revisão jurídica mais recente não está aprovada.");
    expect(result.canRequestSeparateGuardReleaseReview).toBe(false);
  });

  it("blocks missing categories, duplicates and keys outside the registry", () => {
    const input = fullyReadyInput();
    input.categories = [
      ...input.categories.filter((item) => item.policyKey !== "security_audit_logs"),
      readyCategory("auth_identity"),
      readyCategory("unknown_category")
    ];
    const result = evaluateRetentionReleaseReadiness(input);
    expect(result.missingPolicyKeys).toContain("security_audit_logs");
    expect(result.duplicatePolicyKeys).toContain("auth_identity");
    expect(result.unexpectedPolicyKeys).toContain("unknown_category");
    expect(result.allTenCategoriesReady).toBe(false);
  });

  it("requires all five technical proofs for every category", () => {
    const input = fullyReadyInput();
    input.categories = input.categories.map((item) =>
      item.policyKey === "generated_assets"
        ? { ...item, technicalEvidence: { ...item.technicalEvidence, monitoringEnabled: false } }
        : item
    );
    const result = evaluateRetentionReleaseReadiness(input);
    const assets = result.categoryResults.find((item) => item.policyKey === "generated_assets");
    expect(assets?.ready).toBe(false);
    expect(assets?.blockers).toContain("O monitoramento operacional ainda não foi comprovado.");
  });

  it("requires complete legal approval evidence and bounded periods", () => {
    const input = fullyReadyInput();
    input.categories = input.categories.map((item) =>
      item.policyKey === "credit_financial_ledger"
        ? {
            ...item,
            latestReview: {
              ...item.latestReview!,
              retentionPeriodDays: 0,
              approvalDocumentSha256: "not-a-hash"
            }
          }
        : item
    );
    const result = evaluateRetentionReleaseReadiness(input);
    const finance = result.categoryResults.find((item) => item.policyKey === "credit_financial_ledger");
    expect(finance?.ready).toBe(false);
    expect(finance?.blockers).toContain("O prazo aprovado está ausente ou fora dos limites técnicos.");
    expect(finance?.blockers).toContain("O hash SHA-256 do documento de aprovação está ausente ou é inválido.");
  });

  it("requires archive, reconciliation, independent security and separate migration review", () => {
    const input = fullyReadyInput();
    input.evidenceArchiveMigrationLive = false;
    input.allAcceptanceEvidenceArchivedAndVerified = false;
    input.independentSecurityReviewComplete = false;
    input.separateReleaseMigrationReviewed = false;

    const result = evaluateRetentionReleaseReadiness(input);
    expect(result.globalBlockers).toHaveLength(4);
    expect(result.canRequestSeparateGuardReleaseReview).toBe(false);
    expect(result.accountDeletionEnabled).toBe(false);
  });

  it("fails closed when the supplied inventory is empty", () => {
    const input = fullyReadyInput();
    input.categories = [];
    const result = evaluateRetentionReleaseReadiness(input);
    expect(result.missingPolicyKeys).toHaveLength(10);
    expect(result.allTenCategoriesReady).toBe(false);
    expect(result.canRequestSeparateGuardReleaseReview).toBe(false);
  });
});
