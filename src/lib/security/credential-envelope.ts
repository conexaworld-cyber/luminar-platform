import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type CredentialEncryptionContext = {
  workspaceId: string;
  connectionId: string;
  marketplaceKey: string;
  envelopeVersion: number;
};

export type EncryptedCredentialPayload = {
  nonce: string;
  ciphertext: string;
  authenticationTag: string;
};

export function buildCredentialEncryptionContext(
  context: CredentialEncryptionContext
): Record<string, string> {
  return {
    luminar_workspace_id: context.workspaceId,
    luminar_connection_id: context.connectionId,
    luminar_marketplace_key: context.marketplaceKey,
    luminar_envelope_version: String(context.envelopeVersion)
  };
}

function buildAdditionalAuthenticatedData(context: CredentialEncryptionContext): Buffer {
  return Buffer.from([
    "luminar-marketplace-credential",
    context.workspaceId,
    context.connectionId,
    context.marketplaceKey,
    String(context.envelopeVersion)
  ].join(":"), "utf8");
}

function assertKey(dataKey: Uint8Array): Buffer {
  const key = Buffer.from(dataKey);
  if (key.length !== 32) {
    key.fill(0);
    throw new Error("A 256-bit data-encryption key is required.");
  }
  return key;
}

export function encryptCredentialPayload(
  payload: Record<string, unknown>,
  dataKey: Uint8Array,
  context: CredentialEncryptionContext
): EncryptedCredentialPayload {
  const key = assertKey(dataKey);
  try {
    const serialized = JSON.stringify(payload);
    if (typeof serialized !== "string") throw new Error("Credential payload is not serializable.");
    const plaintext = Buffer.from(serialized, "utf8");
    if (plaintext.length === 0 || plaintext.length > 65_536) {
      throw new Error("Credential payload must be between 1 byte and 64 KiB.");
    }

    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce, { authTagLength: 16 });
    cipher.setAAD(buildAdditionalAuthenticatedData(context));
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authenticationTag = cipher.getAuthTag();
    plaintext.fill(0);

    return {
      nonce: nonce.toString("base64"),
      ciphertext: ciphertext.toString("base64"),
      authenticationTag: authenticationTag.toString("base64")
    };
  } finally {
    key.fill(0);
  }
}

export function decryptCredentialPayload(
  encrypted: EncryptedCredentialPayload,
  dataKey: Uint8Array,
  context: CredentialEncryptionContext
): Record<string, unknown> {
  const key = assertKey(dataKey);
  try {
    const nonce = Buffer.from(encrypted.nonce, "base64");
    const ciphertext = Buffer.from(encrypted.ciphertext, "base64");
    const authenticationTag = Buffer.from(encrypted.authenticationTag, "base64");
    if (nonce.length !== 12 || authenticationTag.length !== 16 || ciphertext.length > 65_536) {
      throw new Error("Stored marketplace credential envelope is malformed.");
    }

    const decipher = createDecipheriv("aes-256-gcm", key, nonce, { authTagLength: 16 });
    decipher.setAAD(buildAdditionalAuthenticatedData(context));
    decipher.setAuthTag(authenticationTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    try {
      const parsed: unknown = JSON.parse(plaintext.toString("utf8"));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Stored marketplace credential payload is invalid.");
      }
      return parsed as Record<string, unknown>;
    } finally {
      plaintext.fill(0);
    }
  } finally {
    key.fill(0);
  }
}
