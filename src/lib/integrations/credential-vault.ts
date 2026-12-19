import "server-only";

import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const marketplaceKeySchema = z.enum([
  "shopee", "mercado-livre", "amazon", "shein", "aliexpress"
]);

const credentialsSchema = z.record(z.string(), z.unknown()).refine(
  (value) => Buffer.byteLength(JSON.stringify(value), "utf8") <= 65_536,
  "Credential payload exceeds the 64 KiB limit."
);

const storeInputSchema = z.object({
  workspaceId: z.string().uuid(),
  connectionId: z.string().uuid(),
  marketplaceKey: marketplaceKeySchema,
  credentials: credentialsSchema
}).strict();

const lookupInputSchema = z.object({
  workspaceId: z.string().uuid(),
  connectionId: z.string().uuid()
}).strict();

const storedCredentialSchema = z.object({
  workspace_id: z.string().uuid(),
  connection_id: z.string().uuid(),
  marketplace_key: marketplaceKeySchema,
  credential_version: z.union([z.number().int().positive(), z.string().regex(/^[1-9][0-9]*$/)]),
  credentials: credentialsSchema
}).strict();

function getAdminClient() {
  const client = createSupabaseAdminClient();
  if (!client) throw new Error("Trusted database access is unavailable.");
  return client;
}

/**
 * Stores OAuth/API material through a service-role-only Supabase Vault RPC.
 * Workspace and connection identifiers must be derived by server-side
 * authorization, never trusted from an unverified browser payload.
 */
export async function storeMarketplaceCredential(input: unknown): Promise<{
  status: "stored";
  credentialVersion: number;
}> {
  const parsed = storeInputSchema.safeParse(input);
  if (!parsed.success) throw new Error("Marketplace credential metadata is invalid.");

  const { data, error } = await getAdminClient().rpc("store_marketplace_credential", {
    p_workspace_id: parsed.data.workspaceId,
    p_connection_id: parsed.data.connectionId,
    p_marketplace_key: parsed.data.marketplaceKey,
    p_credentials: parsed.data.credentials
  });

  const credentialVersion = Number(data);
  if (error || !Number.isSafeInteger(credentialVersion) || credentialVersion < 1) {
    throw new Error("Marketplace credential could not be stored in Supabase Vault.");
  }

  return { status: "stored", credentialVersion };
}

/**
 * Returns decrypted credentials only to trusted server-side callers.
 * Public browser routes must never return this value in a response.
 */
export async function readMarketplaceCredential(input: {
  workspaceId: string;
  connectionId: string;
}): Promise<Record<string, unknown> | null> {
  const parsed = lookupInputSchema.safeParse(input);
  if (!parsed.success) throw new Error("Marketplace credential lookup is invalid.");

  const { data, error } = await getAdminClient().rpc("get_marketplace_credential", {
    p_workspace_id: parsed.data.workspaceId,
    p_connection_id: parsed.data.connectionId
  });

  if (error) throw new Error("Marketplace credential could not be loaded from Supabase Vault.");
  if (data === null) return null;

  const stored = storedCredentialSchema.safeParse(data);
  if (!stored.success
      || stored.data.workspace_id !== parsed.data.workspaceId
      || stored.data.connection_id !== parsed.data.connectionId) {
    throw new Error("Stored marketplace credential metadata is invalid.");
  }

  return stored.data.credentials;
}

export async function deleteMarketplaceCredential(input: {
  workspaceId: string;
  connectionId: string;
}): Promise<boolean> {
  const parsed = lookupInputSchema.safeParse(input);
  if (!parsed.success) throw new Error("Marketplace credential deletion is invalid.");

  const { data, error } = await getAdminClient().rpc("delete_marketplace_credential", {
    p_workspace_id: parsed.data.workspaceId,
    p_connection_id: parsed.data.connectionId
  });

  if (error) throw new Error("Marketplace credential could not be deleted from Supabase Vault.");
  return data === true;
}
