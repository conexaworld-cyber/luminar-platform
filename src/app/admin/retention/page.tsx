import type { Metadata } from "next";
import { RetentionPolicyAdminConsole } from "@/components/privacy/retention-policy-admin-console";
import { getPrivacyAdminContext } from "@/lib/privacy/server-access";
import { buildRetentionReadinessReport } from "@/lib/privacy/retention-readiness-report";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Governança de retenção — Luminar",
  robots: { index: false, follow: false }
};

export default async function RetentionPolicyAdminPage() {
  const context = await getPrivacyAdminContext();
  if (context.status !== "ready") {
    return (
      <RetentionPolicyAdminConsole
        access={context.status}
        policies={[]}
        readinessReport={null}
        canRecordReview={false}
      />
    );
  }
  if (!context.permissions.canRecordLegalReview) {
    return (
      <RetentionPolicyAdminConsole
        access="forbidden"
        policies={[]}
        readinessReport={null}
        canRecordReview={false}
      />
    );
  }

  const [policyResult, reviewResult, sourceCountResult, archiveCountResult] = await Promise.all([
    context.admin.from("data_retention_policy_registry")
      .select("policy_key, data_category, system_area, processing_purpose, retention_trigger")
      .order("policy_key", { ascending: true }).limit(50),
    context.admin.from("data_retention_policy_latest_review")
      .select("id, policy_key, policy_revision, review_decision, actor_user_id, actor_role, retention_trigger, retention_period_days, disposition, legal_basis_reference, approval_reference, approval_document_sha256, reviewed_at, approved_at")
      .order("policy_key", { ascending: true }).limit(50),
    context.admin.from("user_legal_acceptances")
      .select("id", { count: "exact", head: true }),
    context.admin.from("legal_acceptance_evidence_archive")
      .select("id", { count: "exact", head: true })
  ]);

  if (policyResult.error) {
    return (
      <RetentionPolicyAdminConsole
        access="schema_unavailable"
        policies={[]}
        readinessReport={null}
        canRecordReview={false}
      />
    );
  }

  const reviewHistoryAvailable = !reviewResult.error;
  const latestReviews = reviewHistoryAvailable ? reviewResult.data ?? [] : [];
  const policies = (policyResult.data ?? []).map((policy) => {
    const latestReview = latestReviews.find((review) => review.policy_key === policy.policy_key);
    return { ...policy, latestReview: latestReview ?? null };
  });

  const readinessReport = buildRetentionReadinessReport({
    policies: policyResult.data ?? [],
    latestReviews,
    archiveSchemaAvailable: !archiveCountResult.error,
    acceptanceLedgerAvailable: !sourceCountResult.error,
    sourceAcceptanceCount: sourceCountResult.error ? null : sourceCountResult.count,
    archivedEvidenceCount: archiveCountResult.error ? null : archiveCountResult.count
  });

  return (
    <RetentionPolicyAdminConsole
      access={reviewHistoryAvailable ? "ready" : "review_history_unavailable"}
      policies={policies}
      readinessReport={readinessReport}
      canRecordReview={reviewHistoryAvailable}
    />
  );
}
