import {
  evaluateRetentionReleaseReadiness,
  type RetentionCategoryEvidence,
  type RetentionReleaseReadiness
} from "@/lib/privacy/retention-release-readiness";

export type RetentionRegistryRow = {
  policy_key: string;
  data_category: string;
  system_area: string;
  processing_purpose: string;
  retention_trigger: string;
};

export type RetentionLatestReviewRow = {
  policy_key: string;
  policy_revision: number;
  review_decision: string;
  retention_period_days: number | null;
  disposition: string | null;
  approval_document_sha256: string | null;
  approved_at: string | null;
};

export type RetentionReadinessReport = {
  readiness: RetentionReleaseReadiness;
  metrics: {
    registeredCategoryCount: number;
    currentLegalApprovalCount: number;
    technicalEvidenceCategoryCount: 0;
    archiveSchemaAvailable: boolean;
    acceptanceLedgerAvailable: boolean;
    sourceAcceptanceCount: number | null;
    archivedEvidenceCount: number | null;
    acceptanceArchiveReconciliationVerified: false;
    independentSecurityReviewRecorded: false;
    guardReleaseMigrationReviewed: false;
  };
};

/**
 * Builds a truthful report from the inventory and the latest-review view.
 *
 * There is currently no persisted operational-attestation registry. Therefore
 * this adapter never manufactures technical evidence, even for approved
 * policies. Global sign-off controls remain false until their evidence has an
 * independently reviewable source.
 */
export function buildRetentionReadinessReport(input: {
  policies: readonly RetentionRegistryRow[];
  latestReviews: readonly RetentionLatestReviewRow[];
  archiveSchemaAvailable: boolean;
  acceptanceLedgerAvailable: boolean;
  sourceAcceptanceCount: number | null;
  archivedEvidenceCount: number | null;
}): RetentionReadinessReport {
  const latestByPolicy = new Map<string, RetentionLatestReviewRow>();
  for (const review of input.latestReviews) {
    latestByPolicy.set(review.policy_key, review);
  }

  const categories: RetentionCategoryEvidence[] = input.policies.map((policy) => {
    const review = latestByPolicy.get(policy.policy_key);
    return {
      policyKey: policy.policy_key,
      latestReview: review
        ? {
            reviewDecision: review.review_decision,
            retentionPeriodDays: review.retention_period_days,
            disposition: review.disposition,
            approvalDocumentSha256: review.approval_document_sha256
          }
        : null,
      // No durable, independently reviewable technical attestation store exists yet.
      technicalEvidence: null
    };
  });

  const readiness = evaluateRetentionReleaseReadiness({
    categories,
    evidenceArchiveMigrationLive: input.archiveSchemaAvailable,
    // Counts alone do not prove each archive's document and record hashes.
    allAcceptanceEvidenceArchivedAndVerified: false,
    independentSecurityReviewComplete: false,
    separateReleaseMigrationReviewed: false
  });

  return {
    readiness,
    metrics: {
      registeredCategoryCount: input.policies.length,
      currentLegalApprovalCount: categories.filter(
        (category) => category.latestReview?.reviewDecision === "approved"
      ).length,
      technicalEvidenceCategoryCount: 0,
      archiveSchemaAvailable: input.archiveSchemaAvailable,
      acceptanceLedgerAvailable: input.acceptanceLedgerAvailable,
      sourceAcceptanceCount: input.sourceAcceptanceCount,
      archivedEvidenceCount: input.archivedEvidenceCount,
      acceptanceArchiveReconciliationVerified: false,
      independentSecurityReviewRecorded: false,
      guardReleaseMigrationReviewed: false
    }
  };
}
