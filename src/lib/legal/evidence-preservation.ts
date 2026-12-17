import { createHash, createHmac } from "node:crypto";

export type LegalAcceptanceAction = "accepted_terms" | "acknowledged_privacy";
export type LegalDocumentType = "terms_of_use" | "privacy_notice";

export type LegalAcceptanceSource = {
  id: string;
  user_id: string;
  document_version_id: string;
  action_type: LegalAcceptanceAction;
  locale: "pt-BR";
  occurred_at: string;
};

export type LegalDocumentSnapshotSource = {
  id: string;
  document_type: LegalDocumentType;
  version: string;
  content_sha256: string;
  content_text: string;
  status: "published" | "retired" | "draft";
};

/**
 * Mirrors an approved row from the latest server-only retention review.
 * Never use an older approval if a newer revision is present.
 */
export type LegalAcceptanceEvidencePolicyApproval = {
  policy_key: "legal_acceptance_evidence";
  policy_revision: number;
  review_decision: "approved";
  actor_user_id: string;
  actor_role: "privacy_legal_reviewer";
  approval_status: "approved";
  disposition: "archive";
  retention_trigger: string;
  legal_basis_reference: string;
  approval_reference: string;
  approval_document_sha256: string;
  retention_period_days: number;
  approved_at: string;
};

export type LegalAcceptanceArchiveCandidate = {
  schema_version: 1;
  persistence_state: "candidate_only_not_persisted";
  evidence: {
    source_acceptance_id: string;
    action_type: LegalAcceptanceAction;
    locale: "pt-BR";
    occurred_at: string;
    subject_fingerprint: {
      algorithm: "HMAC-SHA-256";
      key_version: string;
      value: string;
    };
  };
  document: {
    version_id: string;
    document_type: LegalDocumentType;
    version: string;
    content_sha256: string;
    content_snapshot: string;
  };
  approved_policy: {
    policy_key: "legal_acceptance_evidence";
    policy_revision: number;
    reviewed_by_user_id: string;
    reviewed_by_role: "privacy_legal_reviewer";
    disposition: "archive";
    retention_trigger: string;
    legal_basis_reference: string;
    approval_reference: string;
    approval_document_sha256: string;
    retention_period_days: number;
    approved_at: string;
  };
  prepared_at: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const CONTROLLED_REFERENCE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$/;
const KEY_VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;
const MAX_RETENTION_DAYS = 36_500;

function assertUuid(value: string, field: string): void {
  if (!UUID_PATTERN.test(value)) throw new Error(`Invalid ${field}.`);
}

function assertTimestamp(value: string, field: string): void {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    throw new Error(`Invalid ${field}.`);
  }
}

function assertControlledReference(value: string, field: string): void {
  if (!CONTROLLED_REFERENCE_PATTERN.test(value)) {
    throw new Error(`A controlled ${field} is required.`);
  }
}

function assertFingerprintSecret(secret: string): void {
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("LEGAL_EVIDENCE_SUBJECT_HMAC_SECRET must contain at least 32 bytes.");
  }
}

function fingerprintSubject(userId: string, secret: string): string {
  return createHmac("sha256", secret)
    .update("luminar:legal-acceptance-evidence:subject:v1\0", "utf8")
    .update(userId.toLowerCase(), "utf8")
    .digest("hex");
}

export function createLegalAcceptanceSubjectFingerprint(
  userId: string,
  secret: string,
  keyVersion: string
): string {
  assertUuid(userId, "subject user id");
  assertFingerprintSecret(secret);
  if (!KEY_VERSION_PATTERN.test(keyVersion)) {
    throw new Error("Invalid subject fingerprint key version.");
  }
  return fingerprintSubject(userId, secret);
}

/**
 * Builds an in-memory archive candidate after validating evidence and the
 * latest approved retention decision. It has no database, filesystem,
 * network, or deletion side effects.
 */
export function buildLegalAcceptanceArchiveCandidate(
  acceptance: LegalAcceptanceSource,
  document: LegalDocumentSnapshotSource,
  policy: LegalAcceptanceEvidencePolicyApproval,
  subjectFingerprintSecret: string,
  fingerprintKeyVersion: string,
  preparedAt = new Date().toISOString()
): LegalAcceptanceArchiveCandidate {
  assertUuid(acceptance.id, "acceptance id");
  assertUuid(acceptance.user_id, "subject user id");
  assertUuid(acceptance.document_version_id, "document version id");
  assertTimestamp(acceptance.occurred_at, "acceptance timestamp");

  assertUuid(document.id, "document snapshot id");
  if (document.id !== acceptance.document_version_id) {
    throw new Error("The acceptance and document snapshot do not match.");
  }
  if (document.status === "draft") {
    throw new Error("Draft legal documents cannot be used as acceptance evidence.");
  }

  const expectedAction =
    document.document_type === "terms_of_use" ? "accepted_terms" : "acknowledged_privacy";
  if (acceptance.action_type !== expectedAction || acceptance.locale !== "pt-BR") {
    throw new Error("The acceptance action does not match the legal document.");
  }
  if (typeof document.version !== "string" || document.version.trim().length === 0 || document.version.length > 40) {
    throw new Error("Invalid legal document version.");
  }
  if (!SHA256_PATTERN.test(document.content_sha256)) {
    throw new Error("Invalid legal document SHA-256 digest.");
  }
  const actualDigest = createHash("sha256").update(document.content_text, "utf8").digest("hex");
  if (actualDigest !== document.content_sha256) {
    throw new Error("The legal document content does not match its registered SHA-256 digest.");
  }

  if (
    policy.policy_key !== "legal_acceptance_evidence" ||
    policy.review_decision !== "approved" ||
    policy.approval_status !== "approved" ||
    policy.disposition !== "archive"
  ) {
    throw new Error("The latest approved archive policy for legal acceptance evidence is required.");
  }
  assertUuid(policy.actor_user_id, "legal reviewer id");
  if (policy.actor_role !== "privacy_legal_reviewer") {
    throw new Error("A legal reviewer must approve the retention policy.");
  }
  if (!Number.isInteger(policy.policy_revision) || policy.policy_revision < 1) {
    throw new Error("A valid approved policy revision is required.");
  }
  if (
    !Number.isInteger(policy.retention_period_days) ||
    policy.retention_period_days < 1 ||
    policy.retention_period_days > MAX_RETENTION_DAYS
  ) {
    throw new Error("The approved retention period is missing or invalid.");
  }
  if (
    typeof policy.retention_trigger !== "string" ||
    policy.retention_trigger.trim().length < 8 ||
    policy.retention_trigger.length > 1000
  ) {
    throw new Error("The approved retention trigger is missing or invalid.");
  }
  assertControlledReference(policy.legal_basis_reference, "legal basis reference");
  assertControlledReference(policy.approval_reference, "legal approval reference");
  if (!SHA256_PATTERN.test(policy.approval_document_sha256)) {
    throw new Error("The legal approval document SHA-256 digest is missing or invalid.");
  }
  assertTimestamp(policy.approved_at, "policy approval timestamp");
  assertTimestamp(preparedAt, "candidate preparation timestamp");
  assertFingerprintSecret(subjectFingerprintSecret);
  if (!KEY_VERSION_PATTERN.test(fingerprintKeyVersion)) {
    throw new Error("Invalid subject fingerprint key version.");
  }

  return {
    schema_version: 1,
    persistence_state: "candidate_only_not_persisted",
    evidence: {
      source_acceptance_id: acceptance.id,
      action_type: acceptance.action_type,
      locale: acceptance.locale,
      occurred_at: acceptance.occurred_at,
      subject_fingerprint: {
        algorithm: "HMAC-SHA-256",
        key_version: fingerprintKeyVersion,
        value: createLegalAcceptanceSubjectFingerprint(acceptance.user_id, subjectFingerprintSecret, fingerprintKeyVersion)
      }
    },
    document: {
      version_id: document.id,
      document_type: document.document_type,
      version: document.version,
      content_sha256: document.content_sha256,
      content_snapshot: document.content_text
    },
    approved_policy: {
      policy_key: policy.policy_key,
      policy_revision: policy.policy_revision,
      reviewed_by_user_id: policy.actor_user_id,
      reviewed_by_role: policy.actor_role,
      disposition: policy.disposition,
      retention_trigger: policy.retention_trigger,
      legal_basis_reference: policy.legal_basis_reference,
      approval_reference: policy.approval_reference,
      approval_document_sha256: policy.approval_document_sha256,
      retention_period_days: policy.retention_period_days,
      approved_at: policy.approved_at
    },
    prepared_at: preparedAt
  };
}
