import { z } from "zod";
import { shopeeBatchProductsSchema,shopeeProductIdentitySchema,shopeeShortLinkSchema,SHOPEE_MAX_BATCH_LINKS,type ShopeeBatchLinkResult } from "./shopee-link-contract";

export const garimpoLinkRequestSchema=z.object({mode:z.enum(["single","batch"]),products:shopeeBatchProductsSchema}).strict()
  .refine(request=>request.mode==="batch" || request.products.length===1);
export type GarimpoLinkRequest=z.infer<typeof garimpoLinkRequestSchema>;
const safeShortLink=shopeeShortLinkSchema.refine(url=>url===url.trim() && /^https:\/\/s\.shopee\.com\.br\/[A-Za-z0-9_-]{1,200}\/?$/.test(url));
const resultItemSchema=z.discriminatedUnion("status",[
  shopeeProductIdentitySchema.extend({status:z.literal("success"),url:safeShortLink}).strict(),
  shopeeProductIdentitySchema.extend({status:z.literal("error"),message:z.string().min(1).max(200)}).strict()
]);
const resultSchema=z.object({status:z.literal("success"),items:z.array(resultItemSchema).min(1).max(SHOPEE_MAX_BATCH_LINKS),total:z.number().int(),
  successCount:z.number().int(),history:z.enum(["saved","unavailable","empty"]).optional()}).strict();

/** Validate again at the action/UI boundary; preserve submitted order, never
 * copy content when the result lacks the requested identity or totals. */
export function validateGarimpoLinkResult(request:GarimpoLinkRequest,result:unknown):Extract<ShopeeBatchLinkResult,{status:"success"}>|null {
  const parsed=resultSchema.safeParse(result);
  if (!parsed.success) return null;
  const data=parsed.data;
  if (data.total!==request.products.length || data.items.length!==data.total ||
      data.items.some((item,index)=>item.shopId!==request.products[index].shopId || item.itemId!==request.products[index].itemId)) return null;
  const urls=data.items.flatMap(item=>item.status==="success" ? [item.url] : []);
  if (urls.length!==data.successCount || new Set(urls.map(url=>url.replace(/\/$/,""))).size!==urls.length) return null;
  return data;
}

/** Copy only successful provider URLs. No generated placeholders or automatic retry. */
export function garimpoLinkFeedback(request:GarimpoLinkRequest,result:unknown) {
  const checked=validateGarimpoLinkResult(request,result);
  if (!checked) return null;
  const text=checked.items.flatMap(item=>item.status==="success" ? [item.url] : []).join("\n");
  const failed=checked.total-checked.successCount;
  const message=checked.successCount===0 ? "Nenhum link foi gerado." :
    checked.successCount+" "+(checked.successCount===1?"link gerado":"links gerados")+(failed ? " · "+failed+" "+(failed===1?"falha":"falhas"):"")+
    (checked.history!=="saved" ? " · Histórico indisponível." : ".");
  return {text,message,successCount:checked.successCount,failed};
}
