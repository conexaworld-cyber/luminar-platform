import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  buildLegalAcceptanceArchiveCandidate,
  type LegalAcceptanceAction,
  type LegalAcceptanceEvidencePolicyApproval,
  type LegalDocumentType,
  type LegalDocumentSnapshotSource,
  type LegalAcceptanceSource
} from "@/lib/legal/evidence-preservation";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 500;
const MAX_ACCEPTANCES_PER_RUN = 5_000;

export type LegalAcceptanceArchiveBatchResult = {
  status: "complete" | "blocked" | "error";
  totalAcceptanceCount: number;
  archivedCount: number;
  alreadyArchivedCount: number;
  message: string;
};

/**
 * Server-only worker entry point. It archives every acceptance currently
 * registered for a subject, but never deletes or updates source rows and never
 * authorizes Auth account deletion. Run only from a trusted server worker.
 */
export async function archiveLegalAcceptanceEvidenceForUser(
  userId: string
): Promise<LegalAcceptanceArchiveBatchResult> {
  const emptyResult = {
    totalAcceptanceCount: 0,
    archivedCount: 0,
    alreadyArchivedCount: 0
  };

  if (!UUID_PATTERN.test(userId)) {
    return { status: "error", ...emptyResult, message: "Invalid subject reference." };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return { status: "error", ...emptyResult, message: "Trusted server database client is unavailable." };
  }

  try {
    const acceptances: LegalAcceptanceSource[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await admin
        .from("user_legal_acceptances")
        .select("id,user_id,document_version_id,action_type,locale,occurred_at")
        .eq("user_id", userId)
        .order("occurred_at", { ascending: true })
        .order("id", { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) {
        return { status: "error", ...emptyResult, message: "Acceptance ledger could not be read." };
      }

      const page = (data ?? []) as Array<{
        id: string;
        user_id: string;
        document_version_id: string;
        action_type: string;
        locale: string;
        occurred_at: string;
      }>;

      for (const row of page) {
        if (
          (row.action_type !== "accepted_terms" && row.action_type !== "acknowledged_privacy") ||
          row.locale !== "pt-BR"
        ) {
          return {
            status: "blocked",
            totalAcceptanceCount: acceptances.length + page.length,
            archivedCount: 0,
            alreadyArchivedCount: 0,
            message: "An acceptance row has an unsupported action or locale."
          };
        }
        acceptances.push({
          ...row,
          action_type: row.action_type as LegalAcceptanceAction,
          locale: "pt-BR"
        });
      }

      if (page.length < PAGE_SIZE) break;
      if (acceptances.length >= MAX_ACCEPTANCES_PER_RUN) {
        return {
          status: "blocked",
          totalAcceptanceCount: acceptances.length,
          archivedCount: 0,
          alreadyArchivedCount: 0,
          message: "The acceptance history exceeds the safe batch limit; no new archive rows were created."
        };
      }
    }

    if (acceptances.length === 0) {
      return {
        status: "complete",
        ...emptyResult,
        message: "No legal acceptance evidence exists for this subject."
      };
    }

    const sourceIds = acceptances.map((row) => row.id);
    const existingIds = new Set<string>();
    for (let offset = 0; offset < sourceIds.length; offset += PAGE_SIZE) {
      const batch = sourceIds.slice(offset, offset + PAGE_SIZE);
      const { data, error } = await admin
        .from("legal_acceptance_evidence_archive")
        .select("source_acceptance_id")
        .in("source_acceptance_id", batch);

      if (error) {
        return {
          status: "error",
          totalAcceptanceCount: acceptances.length,
          archivedCount: 0,
          alreadyArchivedCount: 0,
          message: "Existing evidence archive could not be checked. No new archive rows were created."
        };
      }
      for (const row of data ?? []) existingIds.add(row.source_acceptance_id);
    }

    let alreadyArchivedCount = 0;
    for (const acceptance of acceptances) {
      if (!existingIds.has(acceptance.id)) continue;
      const { data: verification, error: verificationError } = await admin.rpc(
        "verify_legal_acceptance_evidence_archive",
        { p_source_acceptance_id: acceptance.id }
      );
      if (verificationError || !verification || typeof verification !== "object" ||
          (verification as { verified?: unknown }).verified !== true) {
        return {
          status: "blocked",
          totalAcceptanceCount: acceptances.length,
          archivedCount: 0,
          alreadyArchivedCount,
          message: "An existing archive record failed independent integrity verification."
        };
      }
      alreadyArchivedCount += 1;
    }

    const pending = acceptances.filter((row) => !existingIds.has(row.id));
    if (pending.length === 0) {
      return {
        status: "complete",
        totalAcceptanceCount: acceptances.length,
        archivedCount: 0,
        alreadyArchivedCount,
        message: "All legal acceptance records were already archived."
      };
    }

    const hmacSecret = process.env.LEGAL_EVIDENCE_SUBJECT_HMAC_SECRET;
    const fingerprintKeyVersion = process.env.LEGAL_EVIDENCE_SUBJECT_HMAC_KEY_VERSION;
    if (!hmacSecret || !fingerprintKeyVersion) {
      return {
        status: "blocked",
        totalAcceptanceCount: acceptances.length,
        archivedCount: 0,
        alreadyArchivedCount,
        message: "The independent legal-evidence HMAC secret and key version are not configured."
      };
    }

    const { data: review, error: reviewError } = await admin
      .from("data_retention_policy_latest_review")
      .select("policy_key,policy_revision,review_decision,actor_user_id,actor_role,retention_trigger,retention_period_days,disposition,legal_basis_reference,approval_reference,approval_document_sha256,approved_at")
      .eq("policy_key", "legal_acceptance_evidence")
      .maybeSingle();

    if (reviewError || !review) {
      return {
        status: "blocked",
        totalAcceptanceCount: acceptances.length,
        archivedCount: 0,
        alreadyArchivedCount,
        message: "The legal acceptance retention review is not available."
      };
    }

    if (
      review.review_decision !== "approved" ||
      review.disposition !== "archive" ||
      !review.retention_period_days ||
      !review.approved_at
    ) {
      return {
        status: "blocked",
        totalAcceptanceCount: acceptances.length,
        archivedCount: 0,
        alreadyArchivedCount,
        message: "The latest legal acceptance retention review does not authorize archiving."
      };
    }

    const policy: LegalAcceptanceEvidencePolicyApproval = {
      policy_key: "legal_acceptance_evidence",
      policy_revision: review.policy_revision,
      review_decision: "approved",
      actor_user_id: review.actor_user_id,
      actor_role: "privacy_legal_reviewer",
      approval_status: "approved",
      disposition: "archive",
      retention_trigger: review.retention_trigger,
      legal_basis_reference: review.legal_basis_reference,
      approval_reference: review.approval_reference,
      approval_document_sha256: review.approval_document_sha256,
      retention_period_days: review.retention_period_days,
      approved_at: review.approved_at
    };

    let archivedCount = 0;
    for (const acceptance of pending) {
      const { data: documentRow, error: documentError } = await admin
        .from("legal_document_versions")
        .select("id,document_type,version,content_sha256,content_text,status")
        .eq("id", acceptance.document_version_id)
        .maybeSingle();

      if (documentError || !documentRow) {
        return {
          status: "blocked",
          totalAcceptanceCount: acceptances.length,
          archivedCount,
          alreadyArchivedCount,
          message: "A source legal document version could not be loaded; remaining rows were not archived."
        };
      }

      if (
        (documentRow.document_type !== "terms_of_use" && documentRow.document_type !== "privacy_notice") ||
        (documentRow.status !== "published" && documentRow.status !== "retired" && documentRow.status !== "draft")
      ) {
        return {
          status: "blocked",
          totalAcceptanceCount: acceptances.length,
          archivedCount,
          alreadyArchivedCount,
          message: "A source legal document has an unsupported type or status."
        };
      }

      const document: LegalDocumentSnapshotSource = {
        id: documentRow.id,
        document_type: documentRow.document_type as LegalDocumentType,
        version: documentRow.version,
        content_sha256: documentRow.content_sha256,
        content_text: documentRow.content_text,
        status: documentRow.status
      };

      let candidate;
      try {
        candidate = buildLegalAcceptanceArchiveCandidate(
          acceptance,
          document,
          policy,
          hmacSecret,
          fingerprintKeyVersion
        );
      } catch {
        return {
          status: "blocked",
          totalAcceptanceCount: acceptances.length,
          archivedCount,
          alreadyArchivedCount,
          message: "The acceptance or legal-policy snapshot failed integrity validation."
        };
      }

      const { data: archiveResult, error: archiveError } = await admin.rpc(
        "archive_legal_acceptance_evidence",
        {
          p_source_acceptance_id: acceptance.id,
          p_subject_fingerprint: candidate.evidence.subject_fingerprint.value,
          p_fingerprint_key_version: fingerprintKeyVersion
        }
      );

      if (archiveError || !archiveResult || typeof archiveResult !== "object") {
        return {
          status: "blocked",
          totalAcceptanceCount: acceptances.length,
          archivedCount,
          alreadyArchivedCount,
          message: "The archive operation was rejected. Source acceptance rows remain unchanged."
        };
      }

      const status = (archiveResult as { status?: unknown }).status;
      if (status === "archived" || status === "already_archived") {
        const { data: verification, error: verificationError } = await admin.rpc(
          "verify_legal_acceptance_evidence_archive",
          { p_source_acceptance_id: acceptance.id }
        );
        if (verificationError || !verification || typeof verification !== "object" ||
            (verification as { verified?: unknown }).verified !== true) {
          return {
            status: "blocked",
            totalAcceptanceCount: acceptances.length,
            archivedCount,
            alreadyArchivedCount,
            message: "A newly archived record failed independent integrity verification."
          };
        }
        if (status === "archived") {
          archivedCount += 1;
        } else {
          alreadyArchivedCount += 1;
        }
      } else {
        return {
          status: "blocked",
          totalAcceptanceCount: acceptances.length,
          archivedCount,
          alreadyArchivedCount,
          message: "The archive operation returned an unsupported result."
        };
      }
    }

    return {
      status: "complete",
      totalAcceptanceCount: acceptances.length,
      archivedCount,
      alreadyArchivedCount,
      message: "Legal acceptance evidence has been archived and verified by the database. Source rows were not deleted."
    };
  } catch {
    return {
      status: "error",
      ...emptyResult,
      message: "The legal evidence archive worker failed. No source deletion was attempted."
    };
  }
}
