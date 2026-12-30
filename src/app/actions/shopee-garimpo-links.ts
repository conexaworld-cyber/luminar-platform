"use server";

import { isAffiliateLinksLocalEnabled } from "@/lib/supabase/config";
import { resolveShopeeEnrollmentAccess } from "@/lib/affiliate/shopee-enrollment-session";
import { createPersonalShopeeBatchLinks,createPersonalShopeeLink } from "@/lib/affiliate/shopee-personal-link";
import { recordShopeeLinkHistory } from "@/lib/affiliate/shopee-link-history";
import { garimpoLinkRequestSchema,validateGarimpoLinkResult } from "@/lib/affiliate/shopee-garimpo-link-request";
import { manualShopeeLinkInputSchema,manualShopeeInvalidUrlMessage,parseManualShopeeProductUrl } from "@/lib/affiliate/shopee-manual-link";
import { shopeeLinkInputSchema, type ShopeeBatchLinkResult, type ShopeeLinkResult } from "@/lib/affiliate/shopee-link-contract";

const blocked={status:"error",message:"A geração de links de afiliado ainda não está liberada neste ambiente."} as const;
const uncertain={status:"error",message:"Não foi possível confirmar o resultado da geração. Verifique a conexão antes de tentar novamente."} as const;
const denied={status:"error",message:"Acesso indisponível. Atualize sua sessão."} as const;
function enabled() {
  return isAffiliateLinksLocalEnabled() && process.env.LUMINAR_AFFILIATE_SEARCH_RELEASED==="true";
}

/** Local disposable only. Workspace, user and session come from verified Auth,
 * not from submitted card data; no pilot or shared-credential fallback. */
async function generatePersonalLinks(input:unknown,expectedWorkspaceId?:string):Promise<ShopeeBatchLinkResult> {
  if (!enabled()) return blocked;
  const parsed=garimpoLinkRequestSchema.safeParse(input);
  if (!parsed.success) return {status:"error",message:"Selecione de 1 a 50 produtos válidos e distintos."};
  try {
    const initial=await resolveShopeeEnrollmentAccess();
    if (!initial || !enabled()) return denied;
    const {workspaceId,userId,sessionId}=initial.identity;
    if (expectedWorkspaceId!==undefined && workspaceId!==expectedWorkspaceId) return denied;
    const authorize=async()=>{
      if (!enabled()) return null;
      const access=await resolveShopeeEnrollmentAccess();
      return access && enabled() && access.identity.workspaceId===workspaceId && access.identity.userId===userId &&
        access.identity.sessionId===sessionId ? {...access.identity,client:access.client} : null;
    };
    const request=parsed.data;
    let result:ShopeeBatchLinkResult;
    if (request.mode==="single") {
      const product=request.products[0];
      const single=await createPersonalShopeeLink({workspaceId,...product},authorize,recordShopeeLinkHistory);
      result=single.status==="success" ? {status:"success",total:1,successCount:1,
        items:[{...product,status:"success",url:single.url}],history:single.history??"unavailable"} : single;
    } else {
      result=await createPersonalShopeeBatchLinks({workspaceId,products:request.products},authorize,recordShopeeLinkHistory);
    }
    if (result.status==="error") return result;
    if (!await authorize()) return uncertain;
    return validateGarimpoLinkResult(request,result)??uncertain;
  } catch {return uncertain;}
}


export async function generateGarimpoAffiliateLinks(input:unknown):Promise<ShopeeBatchLinkResult> {
  return generatePersonalLinks(input);
}

// Legacy card payload retains its workspace selector as a mismatch check only.
// It cannot choose the signing account or bypass the verified-session pipeline.
export async function generateLegacyPersonalShopeeLink(input:unknown):Promise<ShopeeLinkResult> {
  if (!enabled()) return blocked;
  const parsed=shopeeLinkInputSchema.safeParse(input);
  if (!parsed.success) return {status:"error",message:"Identidade de produto inválida."};
  const {workspaceId,shopId,itemId}=parsed.data;
  const result=await generatePersonalLinks({mode:"single",products:[{shopId,itemId}]},workspaceId);
  if (result.status==="error") return result;
  const item=result.items[0];
  return item?.status==="success" ? {status:"success",url:item.url,history:result.history} : uncertain;
}

// Manual entry shares exactly the same personal generation, quota, history and
// reauthorization as a single Garimpo card. No arbitrary URL reaches the provider.
export async function generateManualShopeeAffiliateLink(input:unknown):Promise<ShopeeBatchLinkResult> {
  if (!enabled()) return blocked;
  const parsed=manualShopeeLinkInputSchema.safeParse(input);
  const product=parsed.success ? parseManualShopeeProductUrl(parsed.data.url) : null;
  if (!product) return {status:"error",message:manualShopeeInvalidUrlMessage};
  return generateGarimpoAffiliateLinks({mode:"single",products:[product]});
}
