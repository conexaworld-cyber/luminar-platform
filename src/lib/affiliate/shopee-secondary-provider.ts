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
const lomadeeProduct = z.object({
  organizationId:z.string(), available:z.boolean(), name:z.string().trim().min(1).max(1000),
  url:z.string().max(2048), options:z.array(z.object({
    available:z.boolean(), pricing:z.array(z.object({price:z.number().int().nonnegative()})).max(50)
  })).max(100).optional()
});
const lomadeeEnvelope = z.object({data:z.array(z.unknown()).max(50)});

// Extract only genuine marketplace identities from direct Shopee Brasil product URLs.
// Never resolve affiliate shortlinks or guess shop/item identifiers from partner IDs.
function shopeeIdentityFromUrl(value:string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !["shopee.com.br","www.shopee.com.br"].includes(url.hostname)) return null;
    const match = /^\/product\/(\d+)\/(\d+)\/?$/.exec(url.pathname) ??
      /(?:^|[-/])i\.(\d+)\.(\d+)\/?$/.exec(url.pathname);
    if (!match) return null;
    const id = shopeeProductIdentitySchema.safeParse({shopId:match[1],itemId:match[2]});
    return id.success ? id.data : null;
  } catch { return null; }
}

function config() {
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.LUMINAR_SHOPEE_SECONDARY_APPROVED !== "true") return null;
  const endpoint = process.env.LUMINAR_SHOPEE_SECONDARY_API_URL?.trim();
  const apiKey = process.env.LUMINAR_SHOPEE_SECONDARY_API_KEY?.trim();
  const host = process.env.LUMINAR_SHOPEE_SECONDARY_APPROVED_HOST?.trim().toLowerCase();
  if (!apiKey || apiKey === process.env.SHOPEE_AFFILIATE_APP_SECRET?.trim()) return null;
  if (process.env.LUMINAR_SHOPEE_SECONDARY_PROVIDER === "lomadee") {
    const org = z.string().uuid().safeParse(process.env.LUMINAR_SHOPEE_SECONDARY_ORGANIZATION_ID);
    return org.success ? {mode:"lomadee" as const,url:new URL("https://api.lomadee.com.br/affiliate/products"),apiKey,organizationId:org.data} : null;
  }
  if (!endpoint || !host) return null;
  try {
    const url = new URL(endpoint);
    // Operator-reviewed fixed HTTPS origin, no redirects or browser-supplied URLs.
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        url.search || url.hash || url.hostname !== host ||
        !/^[a-z][a-z0-9.-]+\.[a-z]{2,}$/.test(host) ||
        /(?:^|\.)shopee\.(?:com(?:\.br)?|sg|co\.id)$/.test(host) ||
        /\.(?:local|internal|lan|test)$/.test(host)) return null;
    return {mode:"bridge" as const,url,apiKey};
  } catch { return null; }
}

export function isShopeeSecondaryConfigured(): boolean {
  return config() !== null;
}

async function boundedJson(response: Response): Promise<unknown> {
  const max = 1024 * 1024; // 50 offers may include detailed descriptions/options.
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

export async function fetchSecondaryShopeeOffers(keyword: string | null, limit: 10 | 50): Promise<NormalizedAffiliateOffer[] | null> {
  const settings = config();
  if (!settings || (keyword !== null && (!keyword.trim() || keyword.length > 120)) ||
      (keyword === null && settings.mode !== "lomadee")) return null;
  try {
    let response: Response;
    if (settings.mode === "lomadee") {
      const url = new URL(settings.url);
      url.search = new URLSearchParams({...(keyword !== null ? {search:keyword} : {}),page:"1",limit:String(limit),organizationIds:settings.organizationId,isAvailable:"true"}).toString();
      response = await fetch(url,{method:"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(7000),
        headers:{"x-api-key":settings.apiKey,"Accept":"application/json"}});
    } else {
      response = await fetch(settings.url, {
        method:"POST", redirect:"error", cache:"no-store", signal:AbortSignal.timeout(7000),
        headers:{"Authorization":"Bearer " + settings.apiKey,"Content-Type":"application/json","Accept":"application/json"},
        body:JSON.stringify({keyword,page:1,limit})
      });
    }
    if (!response.ok) return null;
    const payload = await boundedJson(response);
    let products: z.infer<typeof product>[];
    if (settings.mode === "lomadee") {
      const parsed = lomadeeEnvelope.safeParse(payload);
      if (!parsed.success || parsed.data.data.length > limit) return null;
      products = parsed.data.data.flatMap(row => {
        const parsedItem = lomadeeProduct.safeParse(row);
        if (!parsedItem.success) return [];
        const item = parsedItem.data;
        if (!item.available || item.organizationId !== settings.organizationId) return [];
        const id = shopeeIdentityFromUrl(item.url);
        if (!id) return [];
        const prices = item.options?.filter(option=>option.available).flatMap(option=>option.pricing.map(price=>price.price/100)) ?? [];
        return [{...id,title:item.name,shopName:null,priceMin:prices.length ? Math.min(...prices) : null,priceMax:prices.length ? Math.max(...prices) : null,currency:"BRL" as const}];
      });
    } else {
      const parsed = envelope.safeParse(payload);
      if (!parsed.success || parsed.data.products.length > limit) return null;
      products = parsed.data.products;
    }
    return normalizeProducts(products,keyword,settings.mode === "lomadee" ? "lomadeeProductSearch" : "catalogSearch");
  } catch { return null; }
}

function normalizeProducts(products: z.infer<typeof product>[], keyword:string|null, operation:string): NormalizedAffiliateOffer[] {
  const fetchedAt = new Date().toISOString();
  const seen = new Set<string>();
  const offers: NormalizedAffiliateOffer[] = [];
  const numeric = (value:number|null,field:string) => ({
    raw:value === null ? null : String(value),value,sourceField:field,observedAt:fetchedAt
  });
  for (const p of products) {
    const id = shopeeProductIdentitySchema.safeParse({shopId:p.shopId,itemId:p.itemId});
    if (!id.success || (keyword !== null && !isRelevantShopeeOffer(keyword,p.title,p.shopName ?? ""))) continue;
    const key = p.shopId + ":" + p.itemId;
    if (seen.has(key)) continue;
    seen.add(key);
    offers.push({
      marketplaceId:"shopee",hub:"affiliate",fetchedAt,
      source:{channel:"approved_partner_api",api:"affiliate",operation},
      product:{externalId:p.itemId,title:p.title,productUrl:canonicalShopeeProductUrl(id.data),imageUrl:null},
      shop:{externalId:p.shopId,name:p.shopName,type:null},
      pricing:{min:numeric(p.priceMin,operation === "lomadeeCampaignOffer" ? "unavailable" : "catalogSearch.priceMin"),max:numeric(p.priceMax,operation === "lomadeeCampaignOffer" ? "unavailable" : "catalogSearch.priceMax"),discountRate:numeric(null,"unavailable"),currencyCode:"BRL"},
      commission:{rate:numeric(null,"unavailable"),sellerRate:numeric(null,"unavailable"),marketplaceRate:numeric(null,"unavailable"),perSale:numeric(null,"unavailable"),currencyCode:null},
      offerPeriod:{startAt:null,endAt:null,startRaw:null,endRaw:null,startSourceField:"unavailable",endSourceField:"unavailable"},
      performance:{reportedSales:numeric(null,"unavailable"),salesPeriod:null,rating:numeric(null,"unavailable"),ratingScaleMax:null},
      attribution:{affiliateUrl:null},competition:{affiliatePublisherCount:null,availability:"not_in_current_offer_query"}
    });
  }
  return offers;
}

export function isLomadeeCampaignConfigured(): boolean {
  return config()?.mode === "lomadee";
}

const campaign = z.object({
  organizationId:z.string(), status:z.literal("onTime"), type:z.literal("Offer"),
  offerType:z.literal("Url"), name:z.string().trim().min(1).max(1000), url:z.string().max(2048),
  period:z.object({startAt:z.string(),endAt:z.string()}).nullable()
});

// Campaign status is not proof of product stock or current price.
export async function fetchSecondaryShopeeCampaignOffers(keyword:string|null): Promise<NormalizedAffiliateOffer[]|null> {
  const settings = config();
  if (settings?.mode !== "lomadee" || (keyword !== null && (!keyword.trim() || keyword.length > 120))) return null;
  try {
    const url = new URL("https://api.lomadee.com.br/affiliate/campaigns");
    url.search = new URLSearchParams({organizationId:settings.organizationId,status:"onTime",types:"Offer",offerType:"Url",limit:"20",...(keyword !== null ? {name:keyword} : {})}).toString();
    const response = await fetch(url,{method:"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(7000),
      headers:{"x-api-key":settings.apiKey,"Accept":"application/json"}});
    if (!response.ok) return null;
    const parsed = lomadeeEnvelope.safeParse(await boundedJson(response));
    if (!parsed.success || parsed.data.data.length > 20) return null;
    const now = Date.now();
    const products = parsed.data.data.flatMap(row => {
      const result = campaign.safeParse(row);
      if (!result.success || result.data.organizationId !== settings.organizationId) return [];
      const item = result.data;
      if (item.period) {
        const start = Date.parse(item.period.startAt), end = Date.parse(item.period.endAt);
        if (!Number.isFinite(start) || !Number.isFinite(end) || start > now || end <= now) return [];
      }
      const id = shopeeIdentityFromUrl(item.url);
      if (!id) return [];
      // Marketing copy may include historical prices. Don't present them as current.
      const title = item.name.replace(/\s*\([^)]*R\$[^)]*\)\s*$/i,"").trim();
      if (!title || /R\$/i.test(title)) return [];
      return [{...id,title,shopName:null,priceMin:null,priceMax:null,currency:"BRL" as const}];
    });
    return normalizeProducts(products,keyword,"lomadeeCampaignOffer");
  } catch { return null; }
}
