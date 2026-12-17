import { describe, expect, it } from "vitest";
import {
  createLegalAcceptanceToken,
  verifyLegalAcceptanceToken,
  type LegalDocumentVersionRef
} from "../../src/lib/legal/consent-token";

const secret = "test-only-secret-with-more-than-32-bytes-123456";
const email = "person@example.com";
const now = Date.UTC(2026, 11, 16, 21, 0, 0);

const documents: LegalDocumentVersionRef[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    document_type: "terms_of_use",
    version: "1.0.0",
    content_sha256: "a".repeat(64)
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    document_type: "privacy_notice",
    version: "1.0.0",
    content_sha256: "b".repeat(64)
  }
];

describe("signed legal acknowledgement intent", () => {
  it("binds a short-lived proof to the normalized email and exact document versions", () => {
    const token = createLegalAcceptanceToken(" Person@Example.com ", documents, secret, now);
    const verified = verifyLegalAcceptanceToken(token, email, secret, now + 1_000);

    expect(verified).not.toBeNull();
    expect(verified?.documents).toHaveLength(2);
    expect(verified?.documents.map((document) => document.id).sort()).toEqual(
      documents.map((document) => document.id).sort()
    );
  });

  it("rejects a proof changed after signing", () => {
    const token = createLegalAcceptanceToken(email, documents, secret, now);
    const [body, signature] = token.split(".");
    const tampered = `${body.slice(0, -1)}A.${signature}`;

    expect(verifyLegalAcceptanceToken(tampered, email, secret, now)).toBeNull();
  });

  it("rejects a token used for another email", () => {
    const token = createLegalAcceptanceToken(email, documents, secret, now);
    expect(verifyLegalAcceptanceToken(token, "other@example.com", secret, now)).toBeNull();
  });

  it("rejects expired proof", () => {
    const token = createLegalAcceptanceToken(email, documents, secret, now);
    expect(verifyLegalAcceptanceToken(token, email, secret, now + 24 * 60 * 60 * 1000 + 1_000)).toBeNull();
  });

  it("rejects a signing key shorter than 32 bytes", () => {
    expect(() => createLegalAcceptanceToken(email, documents, "too-short", now)).toThrow();
  });
});
