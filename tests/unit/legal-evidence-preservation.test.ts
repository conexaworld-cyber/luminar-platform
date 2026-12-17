import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildLegalAcceptanceArchiveCandidate,
  type LegalAcceptanceEvidencePolicyApproval,
  type LegalAcceptanceSource,
  type LegalDocumentSnapshotSource
} from "../../src/lib/legal/evidence-preservation";

const subjectId = "c3000000-0000-4000-8000-000000000003";
const acceptanceId = "c3111111-1111-4111-8111-111111111111";
const documentId = "d4222222-2222-4222-8222-222222222222";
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
  approval_status: "approved",
  disposition: "archive",
  legal_basis_reference: "LGPD.ART.16",
  approval_reference: "LEGAL-OPINION-2026-001",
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
    expect(candidate.evidence.subject_fingerprint.value).toMatch(/^[0-9a-f]{64}$/);
    expect(candidate.evidence.subject_fingerprint.algorithm).toBe("HMAC-SHA-256");
    expect(candidate.evidence).not.toHaveProperty("user_id");
    expect(JSON.stringify(candidate)).not.toContain(subjectId);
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

  it("requires an approved archive policy rather than a pending legal review", () => {
    const pending = {
      ...policy,
      approval_status: "pending_legal_review"
    } as unknown as LegalAcceptanceEvidencePolicyApproval;

    expect(() => build(acceptance, document, pending)).toThrow(/approved archive policy/i);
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

    expect(() => build(acceptance, document, notArchive)).toThrow(/approved archive policy/i);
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
