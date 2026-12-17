"use server";

import { getPrivacyAdminContext } from "@/lib/privacy/server-access";
import {
  parseRetentionOperationalEvidenceDecision,
  parseRetentionOperationalEvidenceSubmission
} from "@/lib/privacy/retention-operational-evidence-input";

export type RetentionOperationalEvidenceActionResult = {
  status: "success" | "error";
  message: string;
};

export async function submitRetentionOperationalEvidence(
  input: unknown
): Promise<RetentionOperationalEvidenceActionResult> {
  const parsed = parseRetentionOperationalEvidenceSubmission(input);
  if (!parsed.success) {
    return { status: "error", message: "Revise a referência, o hash SHA-256 e a validade da comprovação." };
  }

  const context = await getPrivacyAdminContext();
  if (context.status !== "ready" || !context.permissions.canManageRequests) {
    return { status: "error", message: "O envio exige uma sessão recente com a função privacy_operator." };
  }

  const { admin, userId } = context;
  const values = parsed.data;
  const validUntil = new Date(values.validUntil + "T23:59:59.999Z");
  if (!Number.isFinite(validUntil.getTime()) || validUntil.getTime() <= Date.now()) {
    return { status: "error", message: "A validade da comprovação precisa ser uma data futura." };
  }

  try {
    const { data: latest, error: latestError } = await admin
      .from("data_retention_operational_evidence_events")
      .select("id, attestation_revision")
      .eq("policy_key", values.policyKey)
      .eq("evidence_key", values.evidenceKey)
      .eq("event_type", "submitted")
      .order("attestation_revision", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestError) {
      return { status: "error", message: "O histórico operacional não está disponível. Nenhum registro foi criado." };
    }

    if (latest) {
      const { data: decision, error: decisionError } = await admin
        .from("data_retention_operational_evidence_events")
        .select("id")
        .eq("review_of_event_id", latest.id)
        .maybeSingle();

      if (decisionError) {
        return { status: "error", message: "Não foi possível conferir a revisão anterior. Nenhum registro foi criado." };
      }
      if (!decision) {
        return { status: "error", message: "A versão anterior ainda aguarda validação administrativa." };
      }
    }

    const nextRevision = (latest?.attestation_revision ?? 0) + 1;
    const { error: insertError } = await admin
      .from("data_retention_operational_evidence_events")
      .insert({
        policy_key: values.policyKey,
        evidence_key: values.evidenceKey,
        attestation_revision: nextRevision,
        event_type: "submitted",
        actor_user_id: userId,
        actor_role: "privacy_operator",
        accountable_owner_user_id: userId,
        evidence_reference: values.evidenceReference,
        evidence_sha256: values.evidenceSha256,
        valid_until: validUntil.toISOString()
      });

    if (insertError) {
      return {
        status: "error",
        message: "A comprovação não foi registrada. Outra operação pode ter alterado a revisão; atualize a página."
      };
    }

    return {
      status: "success",
      message: "Comprovação enviada como revisão " + nextRevision + ". Ela ainda não conta para a prontidão até ser validada."
    };
  } catch {
    return { status: "error", message: "Não foi possível enviar a comprovação. Nenhuma decisão ou exclusão foi executada." };
  }
}

export async function reviewRetentionOperationalEvidence(
  input: unknown
): Promise<RetentionOperationalEvidenceActionResult> {
  const parsed = parseRetentionOperationalEvidenceDecision(input);
  if (!parsed.success) {
    return { status: "error", message: "Revise a decisão administrativa e sua referência controlada." };
  }

  const context = await getPrivacyAdminContext();
  if (context.status !== "ready" || !context.permissions.canValidateOperationalEvidence) {
    return { status: "error", message: "A validação exige uma sessão recente com a função privacy_evidence_reviewer." };
  }

  const { admin, userId } = context;
  const values = parsed.data;

  try {
    const { data: submission, error: submissionError } = await admin
      .from("data_retention_operational_evidence_events")
      .select("id, policy_key, evidence_key, attestation_revision, actor_user_id, event_type")
      .eq("id", values.submissionEventId)
      .eq("event_type", "submitted")
      .maybeSingle();

    if (submissionError || !submission) {
      return { status: "error", message: "A comprovação de origem não está disponível para validação." };
    }
    if (submission.actor_user_id === userId) {
      return { status: "error", message: "O responsável que enviou a comprovação não pode validar a própria submissão." };
    }

    const { data: current, error: currentError } = await admin
      .from("data_retention_operational_evidence_current")
      .select("submission_event_id, current_status")
      .eq("policy_key", submission.policy_key)
      .eq("evidence_key", submission.evidence_key)
      .maybeSingle();

    if (currentError || !current || current.submission_event_id !== submission.id || current.current_status !== "pending_review") {
      return { status: "error", message: "Somente a versão mais recente, ainda pendente, pode receber uma decisão." };
    }

    const { error: insertError } = await admin
      .from("data_retention_operational_evidence_events")
      .insert({
        policy_key: submission.policy_key,
        evidence_key: submission.evidence_key,
        attestation_revision: submission.attestation_revision,
        event_type: values.decision,
        actor_user_id: userId,
        actor_role: "privacy_evidence_reviewer",
        review_of_event_id: submission.id,
        decision_reference: values.decisionReference
      });

    if (insertError) {
      return { status: "error", message: "A decisão não foi registrada. Atualize o histórico antes de tentar novamente." };
    }

    return {
      status: "success",
      message: values.decision === "validated"
        ? "Comprovação validada. A revisão e a identidade dos participantes foram preservadas no histórico."
        : "Comprovação rejeitada. O histórico foi preservado; uma nova versão poderá ser enviada pelo responsável."
    };
  } catch {
    return { status: "error", message: "Não foi possível concluir a revisão. Nenhuma exclusão ou rotina de retenção foi executada." };
  }
}
