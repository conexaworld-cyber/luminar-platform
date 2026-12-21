import "server-only";
import { z } from "zod";
import type { NormalizedAffiliateOffer } from "@/lib/affiliate/offer-contract";
import { canonicalShopeeProductUrl, shopeeProductIdentitySchema } from "@/lib/affiliate/shopee-link-contract";
import { isRelevantShopeeOffer } from "@/lib/affiliate/shopee-search-relevance";

// A deliberately provider-neutral contract for an independently licensed catalog
// feed. Never use a reverse-engineered Shopee endpoint or the Affiliate key.
const product = z.object({
  shopId:z.string(), itemId:z.string(), title:z.string().trim().min(1).max(1000),
  shopName:z.string().max(500).nullable(), priceMin:z.number().nonnegative().nullable(),
  priceMax:z.number().nonnegative().nullable(), currency:z.literal("BRL")
}).strict().refine(p => p.priceMin === null || p.priceMax === null || p.priceMax >= p.priceMin);
const envelope = z.object({page:z.literal(1), products:z.array(product).max(50)}).strict();

function config() {
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.LUMINAR_SHOPEE_SECONDARY_APPROVED !== "true") return null;
  const endpoint = process.env.LUMINAR_SHOPEE_SECONDARY_API_URL?.trim();
  const apiKey = process.env.LUMINAR_SHOPEE_SECONDARY_API_KEY?.trim();
  const host = process.env.LUMINAR_SHOPEE_SECONDARY_APPROVED_HOST?.trim().toLowerCase();
  if (!endpoint || !apiKey || !host || apiKey === process.env.SHOPEE_AFFILIATE_APP_SECRET?.trim()) return null;
  try {
    const url = new URL(endpoint);
    // Operator-reviewed fixed HTTPS origin, no redirects or browser-supplied URLs.
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        url.search || url.hash || url.hostname !== host ||
        !/^[a-z][a-z0-9.-]+\.[a-z]{2,}$/.test(host) ||
        /(?:^|\.)shopee\.(?:com(?:\.br)?|sg|co\.id)$/.test(host) ||
        /\.(?:local|internal|lan|test)$/.test(host)) return null;
    return {url,apiKey};
  } catch { return null; }
}

export function isShopeeSecondaryConfigured(): boolean {
  return config() !== null;
}

async function boundedJson(response: Response): Promise<unknown> {
  const max = 256 * 1024;
  if (Number(response.headers.get("content-length")) > max || !response.body) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > max) { await reader.cancel(); return null; }
      text += decoder.decode(chunk.value,{stream:true});
    }
    return JSON.parse(text + decoder.decode());
  } finally { reader.releaseLock(); }
}

export async function fetchSecondaryShopeeOffers(keyword: string, limit: 10 | 50): Promise<NormalizedAffiliateOffer[] | null> {
  const settings = config();
  if (!settings || !keyword.trim() || keyword.length > 120) return null;
  try {
    const response = await fetch(settings.url, {
      method:"POST", redirect:"error", cache:"no-store", signal:AbortSignal.timeout(7000),
      headers:{"Authorization":"Bearer " + settings.apiKey,"Content-Type":"application/json","Accept":"application/json"},
      body:JSON.stringify({keyword,page:1,limit})
    });
    if (!response.ok) return null;
    const parsed = envelope.safeParse(await boundedJson(response));
    if (!parsed.success || parsed.data.products.length > limit) return null;
    const fetchedAt = new Date().toISOString();
    const seen = new Set<string>();
    const offers: NormalizedAffiliateOffer[] = [];
    const numeric = (value:number|null,field:string) => ({
      raw:value === null ? null : String(value),value,sourceField:field,observedAt:fetchedAt
    });
    for (const p of parsed.data.products) {
      const id = shopeeProductIdentitySchema.safeParse({shopId:p.shopId,itemId:p.itemId});
      if (!id.success || !isRelevantShopeeOffer(keyword,p.title,p.shopName ?? "")) continue;
      const key = p.shopId + ":" + p.itemId;
      if (seen.has(key)) continue;
      seen.add(key);
      offers.push({
        marketplaceId:"shopee",hub:"affiliate",fetchedAt,
        source:{channel:"approved_partner_api",api:"affiliate",operation:"catalogSearch"},
        product:{externalId:p.itemId,title:p.title,productUrl:canonicalShopeeProductUrl(id.data),imageUrl:null},
        shop:{externalId:p.shopId,name:p.shopName,type:null},
        pricing:{min:numeric(p.priceMin,"catalogSearch.priceMin"),max:numeric(p.priceMax,"catalogSearch.priceMax"),discountRate:numeric(null,"unavailable"),currencyCode:"BRL"},
        commission:{rate:numeric(null,"unavailable"),sellerRate:numeric(null,"unavailable"),marketplaceRate:numeric(null,"unavailable"),perSale:numeric(null,"unavailable"),currencyCode:null},
        offerPeriod:{startAt:null,endAt:null,startRaw:null,endRaw:null,startSourceField:"unavailable",endSourceField:"unavailable"},
        performance:{reportedSales:numeric(null,"unavailable"),salesPeriod:null,rating:numeric(null,"unavailable"),ratingScaleMax:null},
        attribution:{affiliateUrl:null},competition:{affiliatePublisherCount:null,availability:"not_in_current_offer_query"}
      });
    }
    return offers;
  } catch { return null; }
}
