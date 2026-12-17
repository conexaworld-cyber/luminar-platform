import type { Metadata } from "next";
import { RetentionPolicyAdminConsole } from "@/components/privacy/retention-policy-admin-console";
import { getPrivacyAdminContext } from "@/lib/privacy/server-access";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Governança de retenção — Luminar",
  robots: { index: false, follow: false }
};

export default async function RetentionPolicyAdminPage() {
  const context = await getPrivacyAdminContext();
  if (context.status !== "ready") {
    return <RetentionPolicyAdminConsole access={context.status} policies={[]} />;
  }
  if (!context.permissions.canRecordLegalReview) {
    return <RetentionPolicyAdminConsole access="forbidden" policies={[]} />;
  }

  const [policyResult, reviewResult] = await Promise.all([
    context.admin.from("data_retention_policy_registry")
      .select("policy_key, data_category, system_area, processing_purpose, retention_trigger")
      .order("policy_key", { ascending: true }).limit(50),
    context.admin.from("data_retention_policy_latest_review")
      .select("id, policy_key, policy_revision, review_decision, actor_user_id, actor_role, retention_trigger, retention_period_days, disposition, legal_basis_reference, approval_reference, approval_document_sha256, reviewed_at, approved_at")
      .order("policy_key", { ascending: true }).limit(50)
  ]);

  if (policyResult.error || reviewResult.error) {
    return <RetentionPolicyAdminConsole access="schema_unavailable" policies={[]} />;
  }
  const latestByPolicy = new Map((reviewResult.data ?? []).map((review) => [review.policy_key, review]));
  const policies = (policyResult.data ?? []).map((policy) => ({
    ...policy,
    latestReview: latestByPolicy.get(policy.policy_key) ?? null
  }));
  return <RetentionPolicyAdminConsole access="ready" policies={policies} />;
}
