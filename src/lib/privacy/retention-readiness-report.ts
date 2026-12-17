import {
  evaluateRetentionReleaseReadiness,
  type RetentionCategoryEvidence,
  type RetentionReleaseReadiness
} from "./retention-release-readiness";
import type { RetentionOperationalEvidenceKey } from "./retention-operational-evidence-input";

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

export type RetentionOperationalEvidenceEventRow = {
  id: string;
  policy_key: string;
  evidence_key: RetentionOperationalEvidenceKey;
  attestation_revision: number;
  event_type: "submitted" | "validated" | "rejected";
  actor_user_id: string;
  actor_role: "privacy_operator" | "privacy_evidence_reviewer";
  accountable_owner_user_id: string | null;
  evidence_reference: string | null;
  evidence_sha256: string | null;
  valid_until: string | null;
  review_of_event_id: string | null;
  decision_reference: string | null;
  created_at: string;
};

export type RetentionOperationalEvidenceRow = {
  submission_event_id: string;
  policy_key: string;
  evidence_key: RetentionOperationalEvidenceKey;
  attestation_revision: number;
  accountable_owner_user_id: string;
  evidence_reference: string;
  evidence_sha256: string;
  valid_until: string;
  submitted_at: string;
  current_status: "pending_review" | "validated" | "rejected";
  decision_event_id: string | null;
  reviewer_user_id: string | null;
  reviewer_role: string | null;
  decision_reference: string | null;
  reviewed_at: string | null;
};

export type RetentionReadinessReport = {
  readiness: RetentionReleaseReadiness;
  metrics: {
    registeredCategoryCount: number;
    currentLegalApprovalCount: number;
    technicalEvidenceCategoryCount: number;
    submittedOperationalCheckCount: number;
    validatedOperationalCheckCount: number;
    pendingOperationalCheckCount: number;
    rejectedOperationalCheckCount: number;
    expiredOperationalCheckCount: number;
    operationalEvidenceHistoryAvailable: boolean;
    archiveSchemaAvailable: boolean;
    acceptanceLedgerAvailable: boolean;
    sourceAcceptanceCount: number | null;
    archivedEvidenceCount: number | null;
    acceptanceArchiveReconciliationVerified: false;
    independentSecurityReviewRecorded: false;
    guardReleaseMigrationReviewed: false;
  };
};

const TECHNICAL_EVIDENCE_MAP: Record<RetentionOperationalEvidenceKey, keyof NonNullable<RetentionCategoryEvidence["technicalEvidence"]>> = {
  implementation_verified: "implementationVerified",
  data_inventory_reconciled: "dataInventoryReconciled",
  lifecycle_tests_passed: "lifecycleTestsPassed",
  accountable_owner_assigned: "accountableOwnerAssigned",
  monitoring_enabled: "monitoringEnabled"
};

/**
 * Builds a conservative report from the source inventory, latest legal review
 * and the latest submitted operational-evidence revision per check.
 * Only independently validated, non-expired evidence is treated as true.
 */
export function buildRetentionReadinessReport(input: {
  policies: readonly RetentionRegistryRow[];
  latestReviews: readonly RetentionLatestReviewRow[];
  operationalEvidence: readonly RetentionOperationalEvidenceRow[];
  operationalEvidenceHistoryAvailable: boolean;
  archiveSchemaAvailable: boolean;
  acceptanceLedgerAvailable: boolean;
  sourceAcceptanceCount: number | null;
  archivedEvidenceCount: number | null;
  now?: Date;
}): RetentionReadinessReport {
  const latestByPolicy = new Map<string, RetentionLatestReviewRow>();
  for (const review of input.latestReviews) {
    latestByPolicy.set(review.policy_key, review);
  }

  const currentTime = (input.now ?? new Date()).getTime();
  const evidenceByPolicy = new Map<string, Map<RetentionOperationalEvidenceKey, RetentionOperationalEvidenceRow>>();
  for (const evidence of input.operationalEvidence) {
    const checks = evidenceByPolicy.get(evidence.policy_key) ?? new Map();
    checks.set(evidence.evidence_key, evidence);
    evidenceByPolicy.set(evidence.policy_key, checks);
  }

  let submittedOperationalCheckCount = 0;
  let validatedOperationalCheckCount = 0;
  let pendingOperationalCheckCount = 0;
  let rejectedOperationalCheckCount = 0;
  let expiredOperationalCheckCount = 0;

  const categories: RetentionCategoryEvidence[] = input.policies.map((policy) => {
    const review = latestByPolicy.get(policy.policy_key);
    const checks = evidenceByPolicy.get(policy.policy_key);
    const technicalEvidence: NonNullable<RetentionCategoryEvidence["technicalEvidence"]> = {
      implementationVerified: false,
      dataInventoryReconciled: false,
      lifecycleTestsPassed: false,
      accountableOwnerAssigned: false,
      monitoringEnabled: false
    };

    for (const [evidenceKey, field] of Object.entries(TECHNICAL_EVIDENCE_MAP) as [
      RetentionOperationalEvidenceKey,
      keyof typeof technicalEvidence
    ][]) {
      const evidence = checks?.get(evidenceKey);
      if (!evidence) continue;
      submittedOperationalCheckCount += 1;
      if (evidence.current_status === "pending_review") {
        pendingOperationalCheckCount += 1;
        continue;
      }
      if (evidence.current_status === "rejected") {
        rejectedOperationalCheckCount += 1;
        continue;
      }

      const validUntil = Date.parse(evidence.valid_until);
      if (!Number.isFinite(validUntil) || validUntil <= currentTime) {
        expiredOperationalCheckCount += 1;
        continue;
      }

      technicalEvidence[field] = true;
      validatedOperationalCheckCount += 1;
    }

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
      technicalEvidence: input.operationalEvidenceHistoryAvailable ? technicalEvidence : null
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
      technicalEvidenceCategoryCount: categories.filter((category) =>
        category.technicalEvidence !== null &&
        Object.values(category.technicalEvidence).length === 5 &&
        Object.values(category.technicalEvidence).every((verified) => verified === true)
      ).length,
      submittedOperationalCheckCount,
      validatedOperationalCheckCount,
      pendingOperationalCheckCount,
      rejectedOperationalCheckCount,
      expiredOperationalCheckCount,
      operationalEvidenceHistoryAvailable: input.operationalEvidenceHistoryAvailable,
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
