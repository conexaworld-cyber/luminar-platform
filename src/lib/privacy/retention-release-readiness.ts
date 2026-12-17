/**
 * Conservative release-readiness evaluator for the retention governance gate.
 *
 * This module is intentionally pure: it never writes data, approves policy,
 * schedules retention work, or enables account deletion. Callers must pass
 * the current category inventory and the latest review view result.
 */

export const RETENTION_POLICY_KEYS = [
  "auth_identity",
  "profile_workspace",
  "marketplace_credentials",
  "marketplace_operational",
  "generated_assets",
  "credit_financial_ledger",
  "legal_acceptance_evidence",
  "privacy_request_evidence",
  "security_audit_logs",
  "product_analytics"
] as const;

export type RetentionPolicyKey = (typeof RETENTION_POLICY_KEYS)[number];

const VALID_DISPOSITIONS = [
  "delete",
  "anonymize",
  "aggregate",
  "archive",
  "manual_review"
] as const;

type ReviewSnapshot = {
  reviewDecision: string;
  retentionPeriodDays: number | null;
  disposition: string | null;
  approvalDocumentSha256: string | null;
};

type TechnicalEvidence = {
  implementationVerified: boolean;
  dataInventoryReconciled: boolean;
  lifecycleTestsPassed: boolean;
  accountableOwnerAssigned: boolean;
  monitoringEnabled: boolean;
};

export type RetentionCategoryEvidence = {
  policyKey: string;
  /** Must be sourced from data_retention_policy_latest_review, not review history. */
  latestReview: ReviewSnapshot | null;
  technicalEvidence: Partial<TechnicalEvidence> | null;
};

export type RetentionReleaseGateInput = {
  categories: readonly RetentionCategoryEvidence[];
  evidenceArchiveMigrationLive: boolean;
  allAcceptanceEvidenceArchivedAndVerified: boolean;
  independentSecurityReviewComplete: boolean;
  separateReleaseMigrationReviewed: boolean;
};

export type RetentionCategoryReadiness = {
  policyKey: RetentionPolicyKey;
  presentExactlyOnce: boolean;
  ready: boolean;
  blockers: string[];
};

export type RetentionReleaseReadiness = {
  categoryResults: RetentionCategoryReadiness[];
  missingPolicyKeys: string[];
  duplicatePolicyKeys: string[];
  unexpectedPolicyKeys: string[];
  globalBlockers: string[];
  allTenCategoriesReady: boolean;
  canRequestSeparateGuardReleaseReview: boolean;
  /** Deliberately permanent in this evaluator: readiness is not deletion authorization. */
  accountDeletionEnabled: false;
};

const TECHNICAL_CHECKS: Array<[keyof TechnicalEvidence, string]> = [
  ["implementationVerified", "A implementação técnica ainda não foi verificada."],
  ["dataInventoryReconciled", "O inventário de dados ainda não foi reconciliado com as fontes reais."],
  ["lifecycleTestsPassed", "Os testes do ciclo de vida da categoria ainda não foram aprovados."],
  ["accountableOwnerAssigned", "Não há responsável operacional formalmente atribuído."],
  ["monitoringEnabled", "O monitoramento operacional ainda não foi comprovado."]
];

function isValidApprovalHash(value: string | null): boolean {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function categoryBlockers(evidence: RetentionCategoryEvidence | undefined): string[] {
  if (!evidence) return ["Categoria ausente do inventário recebido."];

  const blockers: string[] = [];
  const review = evidence.latestReview;

  if (!review) {
    blockers.push("Não existe revisão jurídica atual registrada.");
  } else {
    if (review.reviewDecision !== "approved") {
      blockers.push("A revisão jurídica mais recente não está aprovada.");
    }
    if (
      !Number.isInteger(review.retentionPeriodDays) ||
      review.retentionPeriodDays === null ||
      review.retentionPeriodDays < 1 ||
      review.retentionPeriodDays > 36500
    ) {
      blockers.push("O prazo aprovado está ausente ou fora dos limites técnicos.");
    }
    if (
      typeof review.disposition !== "string" ||
      !VALID_DISPOSITIONS.includes(review.disposition as (typeof VALID_DISPOSITIONS)[number])
    ) {
      blockers.push("A disposição aprovada está ausente ou é inválida.");
    }
    if (!isValidApprovalHash(review.approvalDocumentSha256)) {
      blockers.push("O hash SHA-256 do documento de aprovação está ausente ou é inválido.");
    }
  }

  for (const [field, message] of TECHNICAL_CHECKS) {
    if (evidence.technicalEvidence?.[field] !== true) blockers.push(message);
  }

  return blockers;
}

export function evaluateRetentionReleaseReadiness(
  input: RetentionReleaseGateInput
): RetentionReleaseReadiness {
  const counts = new Map<string, number>();
  for (const item of input.categories) {
    counts.set(item.policyKey, (counts.get(item.policyKey) ?? 0) + 1);
  }

  const expected = new Set<string>(RETENTION_POLICY_KEYS);
  const missingPolicyKeys = RETENTION_POLICY_KEYS.filter((key) => !counts.has(key));
  const duplicatePolicyKeys = [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([key]) => key)
    .sort();
  const unexpectedPolicyKeys = [...counts.keys()]
    .filter((key) => !expected.has(key))
    .sort();

  const categoryResults = RETENTION_POLICY_KEYS.map((policyKey) => {
    const matches = input.categories.filter((item) => item.policyKey === policyKey);
    const presentExactlyOnce = matches.length === 1;
    const blockers = presentExactlyOnce
      ? categoryBlockers(matches[0])
      : [matches.length === 0
          ? "Categoria ausente do inventário recebido."
          : "Categoria duplicada no inventário recebido."];

    if (unexpectedPolicyKeys.length > 0) {
      blockers.push("O inventário contém categorias fora do catálogo aprovado de dez chaves.");
    }

    return {
      policyKey,
      presentExactlyOnce,
      ready: presentExactlyOnce && blockers.length === 0,
      blockers
    };
  });

  const allTenCategoriesReady =
    missingPolicyKeys.length === 0 &&
    duplicatePolicyKeys.length === 0 &&
    unexpectedPolicyKeys.length === 0 &&
    categoryResults.every((item) => item.ready);

  const globalBlockers: string[] = [];
  if (!allTenCategoriesReady) {
    globalBlockers.push("As dez categorias ainda não passaram integralmente pelos controles jurídicos e técnicos.");
  }
  if (input.evidenceArchiveMigrationLive !== true) {
    globalBlockers.push("A migração do arquivo de evidências legais não está comprovadamente ativa no ambiente-alvo.");
  }
  if (input.allAcceptanceEvidenceArchivedAndVerified !== true) {
    globalBlockers.push("Não há reconciliação comprovando que todas as evidências de aceite foram arquivadas e verificadas.");
  }
  if (input.independentSecurityReviewComplete !== true) {
    globalBlockers.push("A revisão independente de segurança ainda não foi concluída.");
  }
  if (input.separateReleaseMigrationReviewed !== true) {
    globalBlockers.push("A migração separada de liberação da barreira de exclusão ainda não foi revisada.");
  }

  return {
    categoryResults,
    missingPolicyKeys,
    duplicatePolicyKeys,
    unexpectedPolicyKeys,
    globalBlockers,
    allTenCategoriesReady,
    canRequestSeparateGuardReleaseReview: globalBlockers.length === 0,
    accountDeletionEnabled: false
  };
}
