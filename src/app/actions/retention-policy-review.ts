"use server";

import { getPrivacyAdminContext } from "@/lib/privacy/server-access";
import { parseRetentionPolicyReviewInput } from "@/lib/privacy/retention-policy-review-input";

export type RetentionPolicyReviewActionResult = { status: "success" | "error"; message: string };

export async function recordRetentionPolicyReview(input: unknown): Promise<RetentionPolicyReviewActionResult> {
  const parsed = parseRetentionPolicyReviewInput(input);
  if (!parsed.success) return { status: "error", message: "Revise os dados da decisão jurídica antes de registrar." };

  const context = await getPrivacyAdminContext();
  if (context.status !== "ready" || !context.permissions.canRecordLegalReview) {
    return { status: "error", message: "Esta ação exige uma sessão recente de revisor jurídico autorizado." };
  }

  const { admin, userId } = context;
  const values = parsed.data;

  try {
    const { data: policy, error: policyError } = await admin
      .from("data_retention_policy_registry")
      .select("policy_key, data_category, system_area, processing_purpose")
      .eq("policy_key", values.policyKey)
      .maybeSingle();

    if (policyError || !policy) {
      return { status: "error", message: "Categoria indisponível. Confirme se a migração de governança foi aplicada." };
    }

    const { data: latest, error: latestError } = await admin
      .from("data_retention_policy_latest_review")
      .select("policy_revision, review_decision")
      .eq("policy_key", values.policyKey)
      .maybeSingle();

    if (latestError) {
      return { status: "error", message: "Histórico de revisões indisponível. Nenhuma decisão foi registrada." };
    }
    if (values.reviewDecision === "withdrawn" && latest?.review_decision !== "approved") {
      return { status: "error", message: "Só é possível retirar uma aprovação que ainda seja a decisão mais recente." };
    }

    const approved = values.reviewDecision === "approved";
    const nextRevision = (latest?.policy_revision ?? 0) + 1;
    const { error: insertError } = await admin.from("data_retention_policy_review_events").insert({
      policy_key: policy.policy_key,
      policy_revision: nextRevision,
      review_decision: values.reviewDecision,
      actor_user_id: userId,
      actor_role: "privacy_legal_reviewer",
      data_category: policy.data_category,
      system_area: policy.system_area,
      processing_purpose: policy.processing_purpose,
      retention_trigger: values.retentionTrigger,
      retention_period_days: approved ? values.retentionPeriodDays : null,
      disposition: approved ? values.disposition : null,
      legal_basis_reference: values.legalBasisReference,
      approval_reference: values.approvalReference,
      approval_document_sha256: approved ? values.approvalDocumentSha256 : null
    });

    if (insertError) {
      return { status: "error", message: "A revisão não foi registrada. Atualize os dados: outra revisão pode ter sido gravada em paralelo." };
    }
    return {
      status: "success",
      message: "Revisão " + nextRevision + " registrada. Nenhuma rotina de retenção ou exclusão foi executada."
    };
  } catch {
    return { status: "error", message: "Não foi possível registrar a revisão. Nenhuma ação de retenção ou exclusão foi executada." };
  }
}
