import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readMarketplaceCredential } from "@/lib/integrations/credential-vault";
import { generateShopeeAffiliateShortLink, generateShopeeAffiliateBatchShortLinks } from "@/lib/shopee-affiliate-api";
import { isAffiliateLinksLocalEnabled } from "@/lib/supabase/config";
import { shopeeLinkInputSchema, shopeeBatchLinkInputSchema, type ShopeeLinkResult, type ShopeeBatchLinkResult, type ShopeeHistoryStatus } from "./shopee-link-contract";

type Access = { workspaceId:string; userId:string; sessionId?:string; client:NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>> };
const capability = "affiliate.shopee.link.generate";
export const SHOPEE_BATCH_LINK_ACTION = "affiliate.shopee.link.generate_batch";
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

type ErrorResult = Extract<ShopeeLinkResult,{status:"error"}>;
type Credential = z.infer<typeof credentialSchema>;
export type ShopeeHistoryContext = {
  workspaceId:string; userId:string; sessionId:string; connectionId:string;
  verifiedAt:string; operationId:string;
};
export type ShopeeHistoryItem = {shopId:string;itemId:string;url:string};
export type ShopeeHistoryRecorder = (context:ShopeeHistoryContext,items:ShopeeHistoryItem[])=>Promise<ShopeeHistoryStatus>;

async function saveHistory(recorder:ShopeeHistoryRecorder | undefined, context:ShopeeHistoryContext | null, items:ShopeeHistoryItem[]) {
  if (!recorder) return {};
  if (!items.length) return {history:"empty" as const};
  if (!context || !isAffiliateLinksLocalEnabled()) return {history:"unavailable" as const};
  try { return {history:await recorder(context,items)}; }
  catch { return {history:"unavailable" as const}; }
}

function isSharedCredential(appId: string) {
  return appId===process.env.SHOPEE_AFFILIATE_APP_ID?.trim() ||
    createHash("sha256").update(appId).digest("hex")===process.env.LUMINAR_SHOPEE_PILOT_APP_FINGERPRINT;
}

/** Common account/capability/Vault reauthorization. A batch uses a separate
 * server-owned rate policy, so a single-link policy cannot authorize 50 links.
 * Neither path requires a credit wallet. */
async function withPersonalCredential<T>(
  workspaceId: string, authorize: () => Promise<Access|null>,
  actionKey: string, execute: (credential: Credential,context:ShopeeHistoryContext|null) => Promise<T>, requireHistorySession=false
): Promise<T|ErrorResult> {
  const batch=actionKey===SHOPEE_BATCH_LINK_ACTION;
  try {
    const access = await authorize();
    if (!access || access.workspaceId !== workspaceId || (requireHistorySession && (!isAffiliateLinksLocalEnabled() || !z.string().uuid().safeParse(access.sessionId).success))) return {status:"error",message:"Acesso indisponível. Atualize o workspace."};
    const connection = await findConnection(access);
    if (!connection) return noConnection;

    // Independent quota, no wallet, price, reserve, settlement or capture.
    const operationId=randomUUID();
    const {data:allowed,error:quotaError} = await access.client.rpc("consume_hub_action_rate_limit", {
      p_workspace_id:access.workspaceId,p_hub_key:"affiliate",p_action_key:actionKey,p_request_id:operationId
    });
    if (quotaError || allowed !== true) return {status:"error",message:"O limite de uso ou a configuração de links ainda não permite esta operação."};

    const stored = credentialSchema.safeParse(await readMarketplaceCredential({
      workspaceId:access.workspaceId,connectionId:connection.id
    }));
    if (!stored.success || (batch && isSharedCredential(stored.data.appId)) || stored.data.ownerUserId !== access.userId ||
        stored.data.externalAccountRef !== connection.external_account_ref ||
        Date.parse(stored.data.providerVerifiedAt) !== Date.parse(connection.last_validated_at)) return noConnection;

    // Recheck session + legal + role + plan + connection + grant immediately
    // before the external side effect. Network requests cannot be atomic with DB.
    const current = await authorize();
    if (!current || current.userId !== access.userId || current.workspaceId !== access.workspaceId || current.sessionId !== access.sessionId) return noConnection;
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

    if ((batch || requireHistorySession) && (!isAffiliateLinksLocalEnabled() || isSharedCredential(latest.data.appId))) return noConnection;
    return await execute(latest.data,current.sessionId ? {
      workspaceId:current.workspaceId,userId:current.userId,sessionId:current.sessionId,
      connectionId:checked.id,verifiedAt:checked.last_validated_at,operationId
    } : null);
  } catch {
    // Never return provider diagnostics, signing material, credential metadata
    // or a fabricated URL on failure. Do not replay the mutation automatically.
    return {status:"error",message:"Não foi possível gerar o link oficial. Confira a conexão e tente novamente."};
  }
}


/** Existing single-link behavior; callers continue to supply server authorization. */
export async function createPersonalShopeeLink(
  input: unknown, authorize: () => Promise<Access|null>, record?:ShopeeHistoryRecorder
): Promise<ShopeeLinkResult> {
  const parsed=shopeeLinkInputSchema.safeParse(input);
  if (!parsed.success) return {status:"error",message:"Identidade de produto inválida."};
  return withPersonalCredential(parsed.data.workspaceId,authorize,capability,async (latest,context)=>{
    const result=await generateShopeeAffiliateShortLink(
      {shopId:parsed.data.shopId,itemId:parsed.data.itemId},{appId:latest.appId,secret:latest.secret}
    );
    const url=result.generateShortLink.shortLink;
    return {status:"success" as const,url,...await saveHistory(record,context,[{shopId:parsed.data.shopId,itemId:parsed.data.itemId,url}])};
  },Boolean(record));
}

/** Internal batch operation only; no public action/route or pilot fallback.
 * Require the confirmed session identifier in addition to account identity,
 * and keep the established disposable-stack gate closed on hosted deployments. */
export async function createPersonalShopeeBatchLinks(
  input: unknown, authorize: () => Promise<(Access & {sessionId:string})|null>, record?:ShopeeHistoryRecorder
): Promise<ShopeeBatchLinkResult> {
  if (!isAffiliateLinksLocalEnabled()) return {status:"error",message:"Geração em lote ainda não liberada."};
  const parsed=shopeeBatchLinkInputSchema.safeParse(input);
  if (!parsed.success) return {status:"error",message:"Selecione de 1 a 50 produtos distintos."};
  const checkedAuthorize=async()=>{
    const access=await authorize();
    return access && z.string().uuid().safeParse(access.sessionId).success ? access : null;
  };
  return withPersonalCredential(parsed.data.workspaceId,checkedAuthorize,SHOPEE_BATCH_LINK_ACTION,async (latest,context)=>{
    const result=await generateShopeeAffiliateBatchShortLinks(parsed.data.products,{appId:latest.appId,secret:latest.secret});
    const items=result.items.flatMap(item=>item.status==="success" ? [{shopId:item.shopId,itemId:item.itemId,url:item.url}] : []);
    return {status:"success" as const,...result,...await saveHistory(record,context,items)};
  });
}
