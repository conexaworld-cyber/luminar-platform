import "server-only";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isAffiliateLinksLocalEnabled } from "@/lib/supabase/config";
import { resolveShopeeEnrollmentAccess } from "./shopee-enrollment-session";
import { shopeeProductIdentitySchema,shopeeShortLinkSchema } from "./shopee-link-contract";

const uuid=z.string().uuid();
const timestamp=z.string().datetime({offset:true});
const storedText=z.string().min(1).max(80).refine(value=>value===value.trim() &&
  !Array.from(value).some(char=>{const code=char.charCodeAt(0);return code<32 || (code>=127 && code<=159);}));
const safeText=z.string().trim().pipe(storedText);
const identityFields=shopeeProductIdentitySchema.shape;
const filterSchema=z.object({
  shopId:identityFields.shopId.optional(),
  itemId:identityFields.itemId.optional(),
  favoritesOnly:z.boolean().default(false),
  query:safeText.optional()
}).strict();
const cursorSchema=z.object({at:timestamp,id:uuid}).strict();
const pageSchema=z.object({limit:z.number().int().min(1).max(50).default(25),before:cursorSchema.optional(),
  filters:filterSchema.default({favoritesOnly:false})}).strict();
const rowSchema=z.object({
  id:uuid,shop_id:identityFields.shopId,item_id:identityFields.itemId,
  short_link:shopeeShortLinkSchema.refine(value=>value===value.trim() && /^https:\/\/s\.shopee\.com\.br\/[A-Za-z0-9_-]{1,200}\/?$/.test(value)),
  created_at:timestamp,label:storedText.nullable(),is_favorite:z.boolean()
}).strict();
const updateSchema=z.object({action:z.literal("update"),id:uuid,label:safeText.nullable().optional(),favorite:z.boolean().optional()}).strict()
  .refine(change=>change.label!==undefined || change.favorite!==undefined);
const deleteSchema=z.object({action:z.literal("delete"),id:uuid}).strict();
const changeSchema=z.union([updateSchema,deleteSchema]);
const unavailable={status:"error",message:"Gerenciamento de links indisponível."} as const;
const notFound={status:"not_found",message:"Registro indisponível."} as const;

type ManagedRow={id:string;shopId:string;itemId:string;url:string;createdAt:string;label:string|null;favorite:boolean};
type ManagedPage={status:"success";items:ManagedRow[];next:z.infer<typeof cursorSchema>|null}|typeof unavailable;
type ChangeResult={status:"success";action:"update"|"delete"}|typeof unavailable|typeof notFound;
type Identity=NonNullable<Awaited<ReturnType<typeof resolveShopeeEnrollmentAccess>>>["identity"];
async function sameSession(identity:Identity) {
  const latest=await resolveShopeeEnrollmentAccess();
  return Boolean(latest && latest.identity.workspaceId===identity.workspaceId && latest.identity.userId===identity.userId &&
    latest.identity.sessionId===identity.sessionId && isAffiliateLinksLocalEnabled());
}

/** Filter the personal history without contacting Shopee or accepting a
 * browser-selected account. Restart the cursor when changing filters. */
export async function listManagedShopeeLinksForSession(input:unknown={}):Promise<ManagedPage> {
  if (!isAffiliateLinksLocalEnabled()) return unavailable;
  const parsed=pageSchema.safeParse(input);
  if (!parsed.success) return unavailable;
  try {
    const access=await resolveShopeeEnrollmentAccess();
    if (!access || !isAffiliateLinksLocalEnabled()) return unavailable;
    const admin=createSupabaseAdminClient();
    if (!admin) return unavailable;
    const {workspaceId,userId,sessionId}=access.identity;
    const {limit,before,filters}=parsed.data;
    const result=await admin.rpc("list_managed_shopee_links",{p_workspace:workspaceId,p_actor:userId,p_session:sessionId,
      p_limit:limit+1,p_before_at:before?.at??null,p_before_id:before?.id??null,p_shop_id:filters.shopId??null,
      p_item_id:filters.itemId??null,p_favorites_only:filters.favoritesOnly,p_query:filters.query??null});
    const rows=z.array(rowSchema).max(limit+1).safeParse(result.data);
    if (result.error || !rows.success || new Set(rows.data.map(row=>row.id)).size!==rows.data.length ||
      rows.data.some(row=>(filters.shopId!==undefined && row.shop_id!==filters.shopId) ||
        (filters.itemId!==undefined && row.item_id!==filters.itemId) || (filters.favoritesOnly && !row.is_favorite))) return unavailable;
    if (!await sameSession(access.identity)) return unavailable;
    const items=rows.data.slice(0,limit).map(row=>({id:row.id,shopId:row.shop_id,itemId:row.item_id,url:row.short_link,
      createdAt:row.created_at,label:row.label,favorite:row.is_favorite}));
    const last=items.at(-1);
    return {status:"success",items,next:rows.data.length>limit && last ? {at:last.createdAt,id:last.id}:null};
  } catch {return unavailable;}
}

/** Change only organization metadata or remove a saved record. This never
 * modifies or revokes the Shopee link itself, or regenerates it. */
export async function manageShopeeLinkForSession(input:unknown):Promise<ChangeResult> {
  if (!isAffiliateLinksLocalEnabled()) return unavailable;
  const parsed=changeSchema.safeParse(input);
  if (!parsed.success) return unavailable;
  try {
    const access=await resolveShopeeEnrollmentAccess();
    if (!access || !isAffiliateLinksLocalEnabled()) return unavailable;
    const admin=createSupabaseAdminClient();
    if (!admin) return unavailable;
    const {workspaceId,userId,sessionId}=access.identity;
    const change=parsed.data;
    const result=await admin.rpc("manage_shopee_link_history",{p_workspace:workspaceId,p_actor:userId,p_session:sessionId,
      p_id:change.id,p_action:change.action,p_set_label:change.action==="update" && change.label!==undefined,
      p_label:change.action==="update" ? change.label??null : null,
      p_favorite:change.action==="update" ? change.favorite??null : null});
    if (result.error || typeof result.data!=="boolean" || !await sameSession(access.identity)) return unavailable;
    return result.data ? {status:"success",action:change.action}:notFound;
  } catch {return unavailable;}
}
