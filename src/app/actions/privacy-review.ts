"use server";

import { z } from "zod";
import { getPrivacyAdminContext } from "@/lib/privacy/server-access";

const reviewSchema = z.object({
  requestId: z.string().uuid(),
  action: z.enum([
    "begin_identity_verification",
    "confirm_identity",
    "request_legal_review",
    "resume_after_legal_review",
    "authorize_manual_fulfillment",
    "complete_manual_fulfillment",
    "reject_request",
    "record_acceptance_evidence_review"
  ]),
  decisionCode: z.enum([
    "out_of_scope",
    "identity_not_verified",
    "withdrawn",
    "preserve_acceptance_evidence",
    "preservation_not_required"
  ]).optional(),
  legalBasisReference: z.string().trim().max(200).optional(),
  retentionPeriodDays: z.number().int().min(1).max(36500).nullable().optional(),
  outcomeCode: z.enum(["fulfilled", "partially_fulfilled", "not_applicable", "legally_retained"]).optional()
});

export type PrivacyReviewActionResult = {
  status: "success" | "error";
  message: string;
};

export async function applyPrivacyReviewAction(input: {
  requestId: string;
  action: string;
  decisionCode?: string;
  legalBasisReference?: string;
  retentionPeriodDays?: number | null;
  outcomeCode?: string;
}): Promise<PrivacyReviewActionResult> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Revise os dados da ação de análise." };
  }

  const context = await getPrivacyAdminContext();
  if (context.status !== "ready") {
    return {
      status: "error",
      message: "A sessão administrativa não está autorizada. Entre novamente com uma conta de operador."
    };
  }

  const { permissions, userId, admin } = context;
  const legalAction = parsed.data.action === "record_acceptance_evidence_review"
    || parsed.data.action === "resume_after_legal_review";

  if (legalAction && !permissions.canRecordLegalReview) {
    return { status: "error", message: "Esta ação exige a função de revisor jurídico." };
  }

  if (!legalAction && !permissions.canManageRequests) {
    return { status: "error", message: "Esta ação exige a função de operador de privacidade." };
  }

  if (
    parsed.data.action === "record_acceptance_evidence_review"
    && (!parsed.data.decisionCode || !parsed.data.legalBasisReference)
  ) {
    return { status: "error", message: "Informe a decisão jurídica e a referência documental." };
  }

  if (
    parsed.data.action === "record_acceptance_evidence_review"
    && parsed.data.decisionCode === "preserve_acceptance_evidence"
    && !parsed.data.retentionPeriodDays
  ) {
    return { status: "error", message: "Informe o prazo de preservação definido pela revisão jurídica." };
  }

  try {
    const { error } = await admin.rpc("apply_privacy_request_review", {
      p_request_id: parsed.data.requestId,
      p_actor_user_id: userId,
      p_actor_role: permissions.canRecordLegalReview && legalAction
        ? "privacy_legal_reviewer"
        : "privacy_operator",
      p_action: parsed.data.action,
      p_decision_code: parsed.data.decisionCode ?? null,
      p_legal_basis_reference: parsed.data.legalBasisReference ?? null,
      p_retention_period_days: parsed.data.retentionPeriodDays ?? null,
      p_outcome_code: parsed.data.outcomeCode ?? null
    });

    if (error) {
      return {
        status: "error",
        message: "A ação não foi aplicada. Atualize a fila e confirme se o estado da solicitação ainda permite esta etapa."
      };
    }

    return {
      status: "success",
      message: "Análise registrada na trilha de auditoria."
    };
  } catch {
    return {
      status: "error",
      message: "Não foi possível registrar a análise agora. Nenhuma ação destrutiva foi executada."
    };
  }
}
