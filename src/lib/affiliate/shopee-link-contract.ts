import { z } from "zod";

const numericId = z.string().regex(/^[1-9][0-9]{0,29}$/);
export const shopeeProductIdentitySchema = z.object({shopId:numericId,itemId:numericId}).strict();
export const shopeeLinkInputSchema = shopeeProductIdentitySchema.extend({workspaceId:z.string().uuid()}).strict();

export function canonicalShopeeProductUrl(identity: z.infer<typeof shopeeProductIdentitySchema>): string {
  const parsed = shopeeProductIdentitySchema.parse(identity);
  return "https://shopee.com.br/product/" + parsed.shopId + "/" + parsed.itemId;
}

// No arbitrary redirect, embedded credentials, alternate port, or attribution
// from an input link. Only a validated product identity constructs the URL.
export const shopeeShortLinkSchema = z.string().max(2048).refine(value => {
  try {
    const url = new URL(value);
    return url.origin === "https://s.shopee.com.br" && !url.username && !url.password &&
      !url.search && !url.hash && /^\/[A-Za-z0-9_-]{1,200}\/?$/.test(url.pathname);
  } catch { return false; }
}, "Unexpected Shopee short-link URL");

export type ShopeeHistoryStatus = "saved" | "unavailable" | "empty";

export type ShopeeLinkResult =
  | {status:"success"; url:string; history?:ShopeeHistoryStatus}
  | {status:"error"; message:string};

// Official Explorer V2: generateBatchShortLink accepts up to 50 inputs.
// Reject duplicates rather than silently changing the requested quantities;
// each response must correlate exactly with a distinct canonical product.
export const SHOPEE_MAX_BATCH_LINKS = 50;
export const shopeeBatchProductsSchema = z.array(shopeeProductIdentitySchema)
  .min(1).max(SHOPEE_MAX_BATCH_LINKS)
  .refine(items=>new Set(items.map(item=>item.shopId+"/"+item.itemId)).size===items.length,"Duplicate products");
export const shopeeBatchLinkInputSchema = z.object({
  workspaceId:z.string().uuid(),products:shopeeBatchProductsSchema
}).strict();
type ProductIdentity = z.infer<typeof shopeeProductIdentitySchema>;
export type ShopeeBatchLinkItem =
  | (ProductIdentity & {status:"success";url:string})
  | (ProductIdentity & {status:"error";message:string});
export type ShopeeBatchLinkResult =
  | {status:"success";items:ShopeeBatchLinkItem[];total:number;successCount:number;history?:ShopeeHistoryStatus}
  | {status:"error";message:string};
