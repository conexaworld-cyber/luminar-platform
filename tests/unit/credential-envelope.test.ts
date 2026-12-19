import { describe, expect, it } from "vitest";
import {
  buildCredentialEncryptionContext,
  decryptCredentialPayload,
  encryptCredentialPayload
} from "@/lib/security/credential-envelope";

const context = {
  workspaceId: "10000000-0000-4000-8000-000000000001",
  connectionId: "20000000-0000-4000-8000-000000000002",
  marketplaceKey: "shopee",
  envelopeVersion: 1
};

describe("marketplace credential envelope encryption", () => {
  it("encrypts and decrypts a payload with AES-256-GCM", () => {
    const key = Buffer.alloc(32, 7);
    const payload = {
      access_token: "opaque-access-token",
      refresh_token: "opaque-refresh-token",
      expires_at: "2026-12-19T00:00:00.000Z"
    };

    const encrypted = encryptCredentialPayload(payload, key, context);
    const decoded = decryptCredentialPayload(encrypted, key, context);

    expect(decoded).toEqual(payload);
    expect(encrypted.nonce).not.toBe("");
    expect(encrypted.ciphertext).not.toContain("opaque-access-token");
    expect(encrypted.authenticationTag).not.toBe("");
    expect(buildCredentialEncryptionContext(context)).toEqual({
      luminar_workspace_id: context.workspaceId,
      luminar_connection_id: context.connectionId,
      luminar_marketplace_key: context.marketplaceKey,
      luminar_envelope_version: "1"
    });
  });

  it("rejects ciphertext copied to a different workspace or connection", () => {
    const key = Buffer.alloc(32, 9);
    const encrypted = encryptCredentialPayload({ access_token: "secret" }, key, context);

    expect(() => decryptCredentialPayload(encrypted, key, {
      ...context,
      workspaceId: "30000000-0000-4000-8000-000000000003"
    })).toThrow();

    expect(() => decryptCredentialPayload(encrypted, key, {
      ...context,
      connectionId: "40000000-0000-4000-8000-000000000004"
    })).toThrow();
  });

  it("rejects a different marketplace and malformed envelope dimensions", () => {
    const key = Buffer.alloc(32, 11);
    const encrypted = encryptCredentialPayload({ refresh_token: "secret" }, key, context);

    expect(() => decryptCredentialPayload(encrypted, key, {
      ...context,
      marketplaceKey: "amazon"
    })).toThrow();

    expect(() => decryptCredentialPayload({
      ...encrypted,
      nonce: Buffer.alloc(8).toString("base64")
    }, key, context)).toThrow("Stored marketplace credential envelope is malformed.");
  });

  it("requires a 256-bit data-encryption key and enforces payload size", () => {
    expect(() => encryptCredentialPayload({ access_token: "secret" }, Buffer.alloc(16), context)).toThrow();
    expect(() => encryptCredentialPayload({ payload: "x".repeat(70_000) }, Buffer.alloc(32), context)).toThrow();
  });
});
