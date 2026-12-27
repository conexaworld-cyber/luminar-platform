import { z } from "zod";
import { shopeeProductIdentitySchema } from "./shopee-link-contract";

/** Parse only direct Brazilian product URLs. Never resolve redirects or fetch input.
 * Discard tracking parameters and derive identity only from the original path. */
export function parseManualShopeeProductUrl(value: string) {
  if (value.length > 2048 || /[\x00-\x1f\x7f\\]/.test(value)) return null;
  const url = value.trim();
  const match = /^https:\/\/(?:www\.)?shopee\.com\.br(\/[^?#\s]*)(?:[?#][^\s]*)?$/i.exec(url);
  if (!match) return null;
  const path = match[1];
  const identity = /^\/product\/([0-9]+)\/([0-9]+)\/?$/.exec(path)
    ?? /^\/[A-Za-z0-9_-]{1,500}-i\.([0-9]+)\.([0-9]+)\/?$/.exec(path);
  if (!identity) return null;
  const parsed = shopeeProductIdentitySchema.safeParse({shopId:identity[1],itemId:identity[2]});
  return parsed.success ? parsed.data : null;
}

export const manualShopeeLinkInputSchema = z.object({
  marketplace:z.literal("shopee"),
  url:z.string().max(2048)
}).strict();

export const manualShopeeInvalidUrlMessage = "Cole o endereço direto de um produto da Shopee Brasil. Links encurtados não são aceitos.";
