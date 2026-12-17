import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildLegalAcceptanceArchiveCandidate,
  createLegalAcceptanceSubjectFingerprint,
  type LegalAcceptanceEvidencePolicyApproval,
  type LegalAcceptanceSource,
  type LegalDocumentSnapshotSource
} from "../../src/lib/legal/evidence-preservation";

const subjectId = "c3000000-0000-4000-8000-000000000003";
const acceptanceId = "c3111111-1111-4111-8111-111111111111";
const documentId = "d4222222-2222-4222-8222-222222222222";
const reviewerId = "b2000000-0000-4000-8000-000000000002";
const secret = "test-only-subject-fingerprint-secret-0001";
const content = "Termos de Uso — versão publicada de teste.";

const acceptance: LegalAcceptanceSource = {
  id: acceptanceId,
  user_id: subjectId,
  document_version_id: documentId,
  action_type: "accepted_terms",
  locale: "pt-BR",
  occurred_at: "2026-12-16T18:00:00.000Z"
};

const document: LegalDocumentSnapshotSource = {
  id: documentId,
  document_type: "terms_of_use",
  version: "1.0.0",
  content_sha256: createHash("sha256").update(content, "utf8").digest("hex"),
  content_text: content,
  status: "published"
};

const policy: LegalAcceptanceEvidencePolicyApproval = {
  policy_key: "legal_acceptance_evidence",
  policy_revision: 1,
  review_decision: "approved",
  actor_user_id: reviewerId,
  actor_role: "privacy_legal_reviewer",
  approval_status: "approved",
  disposition: "archive",
  retention_trigger: "After the approved account closure event is completed.",
  legal_basis_reference: "LGPD.ART.16",
  approval_reference: "LEGAL-OPINION-2026-001",
  approval_document_sha256: "c".repeat(64),
  retention_period_days: 365,
  approved_at: "2026-12-17T12:00:00.000Z"
};

function build(
  source = acceptance,
  snapshot = document,
  approvedPolicy = policy,
  key = secret,
  keyVersion = "v1"
) {
  return buildLegalAcceptanceArchiveCandidate(
    source,
    snapshot,
    approvedPolicy,
    key,
    keyVersion,
    "2026-12-17T12:05:00.000Z"
  );
}

describe("legal acceptance evidence preparation", () => {
  it("creates a non-persisted candidate with a pseudonymous subject reference and exact document snapshot", () => {
    const candidate = build();

    expect(candidate.persistence_state).toBe("candidate_only_not_persisted");
    expect(candidate.document.content_snapshot).toBe(content);
    expect(candidate.document.content_sha256).toBe(document.content_sha256);
    expect(candidate.approved_policy.retention_period_days).toBe(365);
    expect(candidate.approved_policy.policy_revision).toBe(1);
    expect(candidate.approved_policy.reviewed_by_user_id).toBe(reviewerId);
    expect(candidate.evidence.subject_fingerprint.value).toMatch(/^[0-9a-f]{64}$/);
    expect(candidate.evidence.subject_fingerprint.algorithm).toBe("HMAC-SHA-256");
    expect(candidate.evidence).not.toHaveProperty("user_id");
    expect(JSON.stringify(candidate)).not.toContain(subjectId);
  });

  it("exports a validated subject fingerprint for the server-only archive worker", () => {
    const expected = createHmac("sha256", secret)
      .update("luminar:legal-acceptance-evidence:subject:v1\\0", "utf8")
      .update(subjectId.toLowerCase(), "utf8")
      .digest("hex");

    expect(createLegalAcceptanceSubjectFingerprint(subjectId, secret, "v1")).toBe(expected);
    expect(() => createLegalAcceptanceSubjectFingerprint("not-a-uuid", secret, "v1")).toThrow(/subject user id/i);
    expect(() => createLegalAcceptanceSubjectFingerprint(subjectId, "too-short", "v1")).toThrow(/at least 32 bytes/i);
    expect(() => createLegalAcceptanceSubjectFingerprint(subjectId, secret, "bad version!")).toThrow(/key version/i);
  });

  it("uses a null-byte separated HMAC domain", () => {
    const expected = createHmac("sha256", secret)
      .update("luminar:legal-acceptance-evidence:subject:v1\0", "utf8")
      .update(subjectId.toLowerCase(), "utf8")
      .digest("hex");
    expect(build().evidence.subject_fingerprint.value).toBe(expected);
  });

  it("produces a stable fingerprint for the same subject and key", () => {
    expect(build().evidence.subject_fingerprint.value).toBe(
      build().evidence.subject_fingerprint.value
    );
  });

  it("changes the fingerprint when the independent secret changes", () => {
    const otherKey = "test-only-subject-fingerprint-secret-0002";
    expect(build().evidence.subject_fingerprint.value).not.toBe(
      build(acceptance, document, policy, otherKey).evidence.subject_fingerprint.value
    );
  });

  it("requires an approved latest review rather than a pending decision", () => {
    const pending = {
      ...policy,
      review_decision: "changes_requested"
    } as unknown as LegalAcceptanceEvidencePolicyApproval;
    expect(() => build(acceptance, document, pending)).toThrow(/latest approved archive policy/i);
  });

  it("rejects missing legal approval references and retention periods", () => {
    expect(() => build(acceptance, document, { ...policy, approval_reference: "" })).toThrow(
      /legal approval reference/i
    );
    expect(() => build(acceptance, document, { ...policy, retention_period_days: 0 })).toThrow(
      /retention period/i
    );
  });

  it("rejects a policy that does not authorize archive disposition", () => {
    const notArchive = {
      ...policy,
      disposition: "manual_review"
    } as unknown as LegalAcceptanceEvidencePolicyApproval;
    expect(() => build(acceptance, document, notArchive)).toThrow(/latest approved archive policy/i);
  });

  it("requires a legal reviewer identity and role", () => {
    expect(() => build(acceptance, document, { ...policy, actor_user_id: "not-a-uuid" })).toThrow(
      /legal reviewer id/i
    );
    expect(() =>
      build(acceptance, document, { ...policy, actor_role: "privacy_operator" } as unknown as LegalAcceptanceEvidencePolicyApproval)
    ).toThrow(/legal reviewer must approve/i);
  });

  it("requires a positive revision and a defined trigger", () => {
    expect(() => build(acceptance, document, { ...policy, policy_revision: 0 })).toThrow(/policy revision/i);
    expect(() => build(acceptance, document, { ...policy, retention_trigger: " " })).toThrow(/retention trigger/i);
  });

  it("rejects a missing or invalid digest for the legal approval document", () => {
    expect(() => build(acceptance, document, { ...policy, approval_document_sha256: "bad" })).toThrow(
      /approval document SHA-256/i
    );
  });

  it("rejects document content whose digest does not match the registered version", () => {
    expect(() => build(acceptance, { ...document, content_text: "alterado" })).toThrow(
      /does not match its registered SHA-256/i
    );
  });

  it("rejects draft documents and mismatched acceptance actions", () => {
    expect(() => build(acceptance, { ...document, status: "draft" })).toThrow(/Draft legal documents/i);
    expect(() =>
      build({ ...acceptance, action_type: "acknowledged_privacy" }, document)
    ).toThrow(/does not match the legal document/i);
  });

  it("rejects an acceptance linked to another document version", () => {
    const otherDocument = { ...document, id: "e5333333-3333-4333-8333-333333333333" };
    expect(() => build(acceptance, otherDocument)).toThrow(/do not match/i);
  });

  it("requires a separate sufficiently strong HMAC secret and a key version label", () => {
    expect(() => build(acceptance, document, policy, "too-short")).toThrow(/at least 32 bytes/i);
    expect(() => build(acceptance, document, policy, secret, "bad key version!")).toThrow(
      /key version/i
    );
  });

  it("does not calculate an expiry date before the retention trigger is legally defined", () => {
    expect(build()).not.toHaveProperty("expires_at");
  });
});
