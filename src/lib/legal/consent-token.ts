import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export type LegalDocumentType = "terms_of_use" | "privacy_notice";
export type LegalDocumentVersionRef = {
  id: string;
  document_type: LegalDocumentType;
  version: string;
  content_sha256: string;
};
export type LegalAcceptanceTokenPayload = {
  v: 1;
  email_binding: string;
  issued_at: number;
  nonce: string;
  documents: LegalDocumentVersionRef[];
};

const TOKEN_TTL_SECONDS = 24 * 60 * 60;
const CLOCK_SKEW_SECONDS = 5 * 60;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

function assertSecret(secret: string): void {
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("LEGAL_CONSENT_SIGNING_SECRET must contain at least 32 bytes.");
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function emailBinding(secret: string, email: string): string {
  return createHmac("sha256", secret)
    .update("luminar:legal-consent-email:v1\0", "utf8")
    .update(normalizeEmail(email), "utf8")
    .digest("hex");
}

function signPayload(secret: string, encodedPayload: string): string {
  return createHmac("sha256", secret)
    .update("luminar:legal-consent-token:v1.", "utf8")
    .update(encodedPayload, "utf8")
    .digest("base64url");
}

function isDocumentRef(value: unknown): value is LegalDocumentVersionRef {
  if (!value || typeof value !== "object") return false;
  const document = value as Partial<LegalDocumentVersionRef>;
  return (
    typeof document.id === "string" &&
    UUID_PATTERN.test(document.id) &&
    (document.document_type === "terms_of_use" || document.document_type === "privacy_notice") &&
    typeof document.version === "string" &&
    document.version.length >= 1 &&
    document.version.length <= 40 &&
    typeof document.content_sha256 === "string" &&
    SHA256_PATTERN.test(document.content_sha256)
  );
}

function isPayload(value: unknown): value is LegalAcceptanceTokenPayload {
  if (!value || typeof value !== "object") return false;
  const payload = value as Partial<LegalAcceptanceTokenPayload>;
  if (
    payload.v !== 1 ||
    typeof payload.email_binding !== "string" ||
    !SHA256_PATTERN.test(payload.email_binding) ||
    typeof payload.issued_at !== "number" ||
    !Number.isInteger(payload.issued_at) ||
    typeof payload.nonce !== "string" ||
    !UUID_PATTERN.test(payload.nonce) ||
    !Array.isArray(payload.documents) ||
    payload.documents.length !== 2 ||
    !payload.documents.every(isDocumentRef)
  ) {
    return false;
  }
  const types = new Set(payload.documents.map((document) => document.document_type));
  const ids = new Set(payload.documents.map((document) => document.id));
  return types.size === 2 && ids.size === 2;
}

export function createLegalAcceptanceToken(
  email: string,
  documents: LegalDocumentVersionRef[],
  secret: string,
  nowMs = Date.now()
): string {
  assertSecret(secret);
  if (documents.length !== 2 || !documents.every(isDocumentRef)) {
    throw new Error("Exactly two valid legal document versions are required.");
  }
  const types = new Set(documents.map((document) => document.document_type));
  const ids = new Set(documents.map((document) => document.id));
  if (!types.has("terms_of_use") || !types.has("privacy_notice") || types.size !== 2 || ids.size !== 2) {
    throw new Error("The current Terms and Privacy Notice versions are required.");
  }

  const payload: LegalAcceptanceTokenPayload = {
    v: 1,
    email_binding: emailBinding(secret, email),
    issued_at: Math.floor(nowMs / 1000),
    nonce: randomUUID(),
    documents: documents.map(({ id, document_type, version, content_sha256 }) => ({
      id, document_type, version, content_sha256
    })).sort((left, right) => left.document_type.localeCompare(right.document_type))
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encodedPayload}.${signPayload(secret, encodedPayload)}`;
}

export function verifyLegalAcceptanceToken(
  token: string,
  email: string,
  secret: string,
  nowMs = Date.now()
): LegalAcceptanceTokenPayload | null {
  if (!secret || Buffer.byteLength(secret, "utf8") < 32 || !token || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [encodedPayload, suppliedSignature] = parts;
  const expectedBuffer = Buffer.from(signPayload(secret, encodedPayload), "base64url");
  const suppliedBuffer = Buffer.from(suppliedSignature, "base64url");
  if (expectedBuffer.length !== suppliedBuffer.length || !timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    return null;
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!isPayload(decoded)) return null;

  const nowSeconds = Math.floor(nowMs / 1000);
  if (
    decoded.issued_at > nowSeconds + CLOCK_SKEW_SECONDS ||
    nowSeconds - decoded.issued_at > TOKEN_TTL_SECONDS
  ) {
    return null;
  }

  const expectedEmailBinding = Buffer.from(emailBinding(secret, email), "hex");
  const suppliedEmailBinding = Buffer.from(decoded.email_binding, "hex");
  if (
    expectedEmailBinding.length !== suppliedEmailBinding.length ||
    !timingSafeEqual(expectedEmailBinding, suppliedEmailBinding)
  ) {
    return null;
  }
  return decoded;
}
