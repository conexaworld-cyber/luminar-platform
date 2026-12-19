import "server-only";

import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptKmsDataKey, generateKmsDataKey } from "@/lib/security/aws-kms";
import {
  buildCredentialEncryptionContext,
  decryptCredentialPayload,
  encryptCredentialPayload,
  type CredentialEncryptionContext
} from "@/lib/security/credential-envelope";

const marketplaceKeySchema = z.enum([
  "shopee", "mercado-livre", "amazon", "shein", "aliexpress"
]);

const credentialInputSchema = z.object({
  workspaceId: z.string().uuid(),
  connectionId: z.string().uuid(),
  marketplaceKey: marketplaceKeySchema,
  credentials: z.record(z.string(), z.unknown())
}).strict();

const storedCredentialSchema = z.object({
  workspace_id: z.string().uuid(),
  connection_id: z.string().uuid(),
  marketplace_key: marketplaceKeySchema,
  envelope_version: z.number().int().positive(),
  credential_version: z.number().int().positive(),
  kms_key_arn: z.string().min(1),
  wrapped_dek: z.string().min(1),
  nonce: z.string().min(1),
  ciphertext: z.string().min(1),
  authentication_tag: z.string().min(1)
}).strict();

function getKmsKeyArn(): string {
  const value = process.env.AWS_KMS_KEY_ID?.trim();
  if (!value || !/^arn:aws:kms:[a-z0-9-]+:\d{12}:key\/[A-Fa-f0-9-]{36}$/.test(value)) {
    throw new Error("AWS KMS is not configured with a customer-managed key ARN.");
  }
  return value;
}

function toContext(input: {
  workspaceId: string;
  connectionId: string;
  marketplaceKey: z.infer<typeof marketplaceKeySchema>;
}, envelopeVersion = 1): CredentialEncryptionContext {
  return {
    workspaceId: input.workspaceId,
    connectionId: input.connectionId,
    marketplaceKey: input.marketplaceKey,
    envelopeVersion
  };
}

export async function storeMarketplaceCredential(input: unknown): Promise<{
  status: "stored";
  credentialVersion: number;
}> {
  const parsed = credentialInputSchema.safeParse(input);
  if (!parsed.success) throw new Error("Marketplace credential metadata is invalid.");

  const serialized = JSON.stringify(parsed.data.credentials);
  if (typeof serialized !== "string" || Buffer.byteLength(serialized, "utf8") > 65_536) {
    throw new Error("Marketplace credential payload exceeds the 64 KiB limit.");
  }

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Trusted database access is unavailable.");
  const kmsKeyArn = getKmsKeyArn();
  const context = toContext(parsed.data);
  const kmsContext = buildCredentialEncryptionContext(context);
  const generated = await generateKmsDataKey(kmsKeyArn, kmsContext);

  try {
    const encrypted = encryptCredentialPayload(parsed.data.credentials, generated.plaintextKey, context);
    const { data, error } = await admin.rpc("store_marketplace_credential", {
      p_workspace_id: parsed.data.workspaceId,
      p_connection_id: parsed.data.connectionId,
      p_marketplace_key: parsed.data.marketplaceKey,
      p_envelope_version: context.envelopeVersion,
      p_kms_key_arn: kmsKeyArn,
      p_wrapped_dek: generated.encryptedDataKey,
      p_nonce: encrypted.nonce,
      p_ciphertext: encrypted.ciphertext,
      p_authentication_tag: encrypted.authenticationTag
    });

    if (error || !Number.isInteger(data) || Number(data) < 1) {
      throw new Error("Marketplace credential could not be stored securely.");
    }
    return { status: "stored", credentialVersion: Number(data) };
  } finally {
    generated.plaintextKey.fill(0);
  }
}

export async function readMarketplaceCredential(input: {
  workspaceId: string;
  connectionId: string;
}): Promise<Record<string, unknown> | null> {
  const parsed = z.object({
    workspaceId: z.string().uuid(),
    connectionId: z.string().uuid()
  }).strict().safeParse(input);
  if (!parsed.success) throw new Error("Marketplace credential lookup is invalid.");

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Trusted database access is unavailable.");

  const { data, error } = await admin.rpc("get_marketplace_credential", {
    p_workspace_id: parsed.data.workspaceId,
    p_connection_id: parsed.data.connectionId
  });
  if (error) throw new Error("Marketplace credential could not be loaded securely.");
  if (data === null) return null;

  const envelope = storedCredentialSchema.safeParse(data);
  if (!envelope.success
      || envelope.data.workspace_id !== parsed.data.workspaceId
      || envelope.data.connection_id !== parsed.data.connectionId) {
    throw new Error("Stored marketplace credential metadata is invalid.");
  }

  const context = toContext({
    workspaceId: envelope.data.workspace_id,
    connectionId: envelope.data.connection_id,
    marketplaceKey: envelope.data.marketplace_key
  }, envelope.data.envelope_version);
  const plaintextKey = await decryptKmsDataKey(
    envelope.data.wrapped_dek,
    buildCredentialEncryptionContext(context)
  );

  try {
    return decryptCredentialPayload({
      nonce: envelope.data.nonce,
      ciphertext: envelope.data.ciphertext,
      authenticationTag: envelope.data.authentication_tag
    }, plaintextKey, context);
  } finally {
    plaintextKey.fill(0);
  }
}

export async function deleteMarketplaceCredential(input: {
  workspaceId: string;
  connectionId: string;
}): Promise<boolean> {
  const parsed = z.object({
    workspaceId: z.string().uuid(),
    connectionId: z.string().uuid()
  }).strict().safeParse(input);
  if (!parsed.success) throw new Error("Marketplace credential deletion is invalid.");

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Trusted database access is unavailable.");

  const { data, error } = await admin.rpc("delete_marketplace_credential", {
    p_workspace_id: parsed.data.workspaceId,
    p_connection_id: parsed.data.connectionId
  });
  if (error) throw new Error("Marketplace credential could not be deleted securely.");
  return data === true;
}
