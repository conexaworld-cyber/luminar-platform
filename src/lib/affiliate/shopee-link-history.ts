import "server-only";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isAffiliateLinksLocalEnabled } from "@/lib/supabase/config";
import { resolveShopeeEnrollmentAccess } from "./shopee-enrollment-session";
import { shopeeProductIdentitySchema, shopeeShortLinkSchema } from "./shopee-link-contract";
import type { ShopeeHistoryRecorder } from "./shopee-personal-link";

const uuid=z.string().uuid();
const timestamp=z.string().datetime({offset:true});
const canonicalShortLink=shopeeShortLinkSchema.refine(url=>/^https:\/\/s\.shopee\.com\.br\/[A-Za-z0-9_-]{1,200}\/?$/.test(url));
const itemSchema=shopeeProductIdentitySchema.extend({url:canonicalShortLink}).strict();
const contextSchema=z.object({workspaceId:uuid,userId:uuid,sessionId:uuid,connectionId:uuid,verifiedAt:timestamp,operationId:uuid}).strict();
const pageSchema=z.object({limit:z.number().int().min(1).max(50).default(25),before:z.object({at:timestamp,id:uuid}).strict().optional()}).strict();
const rowSchema=z.object({id:uuid,shop_id:shopeeProductIdentitySchema.shape.shopId,item_id:shopeeProductIdentitySchema.shape.itemId,short_link:canonicalShortLink,created_at:timestamp}).strict();
type HistoryPage = {status:"success";items:{id:string;shopId:string;itemId:string;url:string;createdAt:string}[];next:{at:string;id:string}|null}|{status:"error";message:string};
const unavailable={status:"error",message:"Histórico indisponível."} as const;

/** Only receives the successfully validated mutation outcome from the server coordinator.
 * A storage failure is not a generation failure, and never causes a provider retry. */
export const recordShopeeLinkHistory:ShopeeHistoryRecorder=async(context,items)=>{
  if (!isAffiliateLinksLocalEnabled()) return "unavailable";
  const checked=contextSchema.safeParse(context);
  const rows=z.array(itemSchema).min(1).max(50).safeParse(items);
  if (!checked.success || !rows.success || new Set(rows.data.map(r=>r.shopId+"/"+r.itemId)).size!==rows.data.length) return "unavailable";
  try {
    const {workspaceId,userId,sessionId,connectionId,verifiedAt,operationId}=checked.data;
    const access=await resolveShopeeEnrollmentAccess();
    if (!access || access.identity.workspaceId!==workspaceId || access.identity.userId!==userId ||
        access.identity.sessionId!==sessionId || !isAffiliateLinksLocalEnabled()) return "unavailable";
    const admin=createSupabaseAdminClient();
    if (!admin) return "unavailable";
    const result=await admin.rpc("record_shopee_link_history",{p_workspace:workspaceId,p_actor:userId,p_session:sessionId,
      p_connection:connectionId,p_verified_at:verifiedAt,p_operation:operationId,p_items:rows.data});
    return !result.error && result.data===rows.data.length ? "saved" : "unavailable";
  } catch { return "unavailable"; }
};

/** Server-only listing; browser input cannot choose an account or workspace. */
export async function listShopeeLinkHistoryForSession(input:unknown={}):Promise<HistoryPage> {
  if (!isAffiliateLinksLocalEnabled()) return unavailable;
  const page=pageSchema.safeParse(input);
  if (!page.success) return unavailable;
  try {
    const access=await resolveShopeeEnrollmentAccess();
    if (!access || !isAffiliateLinksLocalEnabled()) return unavailable;
    const admin=createSupabaseAdminClient();
    if (!admin) return unavailable;
    const {workspaceId,userId,sessionId}=access.identity;
    const {limit,before}=page.data;
    const result=await admin.rpc("list_shopee_link_history",{p_workspace:workspaceId,p_actor:userId,p_session:sessionId,
      p_limit:limit+1,p_before_at:before?.at??null,p_before_id:before?.id??null});
    const rows=z.array(rowSchema).max(limit+1).safeParse(result.data);
    if (result.error || !rows.success || new Set(rows.data.map(r=>r.id)).size!==rows.data.length) return unavailable;
    const latest=await resolveShopeeEnrollmentAccess();
    if (!latest || latest.identity.workspaceId!==workspaceId || latest.identity.userId!==userId ||
        latest.identity.sessionId!==sessionId || !isAffiliateLinksLocalEnabled()) return unavailable;
    const items=rows.data.slice(0,limit).map(row=>({id:row.id,shopId:row.shop_id,itemId:row.item_id,url:row.short_link,createdAt:row.created_at}));
    const last=items.at(-1);
    return {status:"success",items,next:rows.data.length>limit && last ? {at:last.createdAt,id:last.id} : null};
  } catch { return unavailable; }
}
