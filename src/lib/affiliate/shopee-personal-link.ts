import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readMarketplaceCredential } from "@/lib/integrations/credential-vault";
import { generateShopeeAffiliateShortLink } from "@/lib/shopee-affiliate-api";
import { shopeeLinkInputSchema, type ShopeeLinkResult } from "./shopee-link-contract";

type Access = { workspaceId:string; userId:string; client:NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>> };
const capability = "affiliate.shopee.link.generate";
const connectionSchema = z.object({
  id:z.string().uuid(), external_account_ref:z.string().trim().min(1).max(200),
  last_validated_at:z.string().datetime({offset:true})
}).strict();
const credentialSchema = z.object({
  kind:z.literal("shopee-affiliate-api"),
  ownerUserId:z.string().uuid(), externalAccountRef:z.string().trim().min(1).max(200),
  providerVerifiedAt:z.string().datetime({offset:true}),
  appId:z.string().regex(/^[A-Za-z0-9_-]{1,100}$/), secret:z.string().regex(/^[!-~]{8,512}$/)
}).strict();

async function findConnection(access: Access) {
  // Initially personal workspaces only: a team collaborator must never inherit
  // someone else's attribution. The browser never selects a connection or ID.
  const {data:owner,error:ownerError} = await access.client.from("workspaces")
    .select("id").eq("id",access.workspaceId).eq("created_by",access.userId).eq("workspace_type","personal").maybeSingle();
  if (ownerError || owner?.id !== access.workspaceId) return null;

  const {data,error} = await access.client.from("marketplace_connections")
    .select("id,external_account_ref,last_validated_at")
    .eq("workspace_id",access.workspaceId).eq("marketplace_key","shopee")
    .eq("connected_by_user_id",access.userId).eq("status","active").is("disconnected_at",null).limit(21);
  if (error || !Array.isArray(data) || data.length > 20) return null;
  // Filter by the exact capability, NOT just by connection type. A Seller
  // connection is not an affiliate connection. Ambiguous eligible accounts fail.
  const eligible: z.infer<typeof connectionSchema>[] = [];
  for (const row of data) {
    const parsed = connectionSchema.safeParse(row);
    if (!parsed.success || Date.parse(parsed.data.last_validated_at) > Date.now()) continue;
    const {data:granted,error:grantError} = await access.client.rpc("has_marketplace_connection_capability",{
      p_workspace_id:access.workspaceId,p_connection_id:parsed.data.id,p_hub_id:"affiliate",p_capability_key:capability
    });
    if (grantError) return null;
    if (granted === true) eligible.push(parsed.data);
  }
  return eligible.length === 1 ? eligible[0] : null;
}

const noConnection = {status:"error",message:"Conecte e valide sua própria conta de afiliado Shopee antes de gerar links."} as const;

/**
 * Called only from a gated server action after verified Auth, legal acceptance
 * and entitlement. The caller supplies a reauthorization callback, not
 * browser-provided identity. Account enrollment is a separate pending task.
 */
export async function createPersonalShopeeLink(
  input: unknown, authorize: () => Promise<Access | null>
): Promise<ShopeeLinkResult> {
  const parsed = shopeeLinkInputSchema.safeParse(input);
  if (!parsed.success) return {status:"error",message:"Identidade de produto inválida."};
  try {
    const access = await authorize();
    if (!access || access.workspaceId !== parsed.data.workspaceId) return {status:"error",message:"Acesso indisponível. Atualize o workspace."};
    const connection = await findConnection(access);
    if (!connection) return noConnection;

    // Independent quota, no wallet, price, reserve, settlement or capture.
    const {data:allowed,error:quotaError} = await access.client.rpc("consume_hub_action_rate_limit", {
      p_workspace_id:access.workspaceId,p_hub_key:"affiliate",p_action_key:capability,p_request_id:randomUUID()
    });
    if (quotaError || allowed !== true) return {status:"error",message:"O limite de uso ou a configuração de links ainda não permite esta operação."};

    const stored = credentialSchema.safeParse(await readMarketplaceCredential({
      workspaceId:access.workspaceId,connectionId:connection.id
    }));
    if (!stored.success || stored.data.ownerUserId !== access.userId ||
        stored.data.externalAccountRef !== connection.external_account_ref ||
        Date.parse(stored.data.providerVerifiedAt) !== Date.parse(connection.last_validated_at)) return noConnection;

    // Recheck session + legal + role + plan + connection + grant immediately
    // before the external side effect. Network requests cannot be atomic with DB.
    const current = await authorize();
    if (!current || current.userId !== access.userId || current.workspaceId !== access.workspaceId) return noConnection;
    const checked = await findConnection(current);
    if (!checked || checked.id !== connection.id || checked.external_account_ref !== connection.external_account_ref ||
        checked.last_validated_at !== connection.last_validated_at) return noConnection;

    // A credential may be revoked or rotated while authorization is rechecked.
    // Never sign with the first snapshot if Vault has changed in the meantime.
    const latest = credentialSchema.safeParse(await readMarketplaceCredential({
      workspaceId:current.workspaceId,connectionId:checked.id
    }));
    if (!latest.success || latest.data.ownerUserId !== stored.data.ownerUserId ||
        latest.data.externalAccountRef !== stored.data.externalAccountRef ||
        latest.data.providerVerifiedAt !== stored.data.providerVerifiedAt ||
        latest.data.appId !== stored.data.appId || latest.data.secret !== stored.data.secret) return noConnection;

    const result = await generateShopeeAffiliateShortLink({
      shopId:parsed.data.shopId,itemId:parsed.data.itemId
    },{appId:latest.data.appId,secret:latest.data.secret});
    return {status:"success",url:result.generateShortLink.shortLink};
  } catch {
    // Never return provider diagnostics, signing material, credential metadata
    // or a fabricated URL on failure. Do not replay the mutation automatically.
    return {status:"error",message:"Não foi possível gerar o link oficial. Confira a conexão e tente novamente."};
  }
}
