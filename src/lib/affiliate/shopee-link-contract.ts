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

export type ShopeeLinkResult =
  | {status:"success"; url:string}
  | {status:"error"; message:string};
