import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { canonicalShopeeProductUrl, shopeeProductIdentitySchema } from "@/lib/affiliate/shopee-link-contract";

const timestamp = z.string().datetime();
const raw = z.string().max(200).nullable();
const numeric = z.object({raw, value:z.number().nullable(), sourceField:z.string().max(100), observedAt:timestamp});
const period = z.object({
  startAt:timestamp.nullable(), endAt:timestamp.nullable(), startRaw:raw, endRaw:raw,
  startSourceField:z.string().max(100), endSourceField:z.string().max(100)
});
const currency = z.literal("BRL");
const httpsImage = z.string().max(2048).refine(value => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash;
  } catch { return false; }
}).nullable();
const offer = z.object({
  marketplaceId:z.literal("shopee"), hub:z.literal("affiliate"), fetchedAt:timestamp,
  source:z.object({channel:z.literal("official_api"), api:z.literal("affiliate"), operation:z.literal("productOfferV2")}),
  product:z.object({externalId:z.string(), title:z.string().max(1000).nullable(), productUrl:z.string(), imageUrl:httpsImage}),
  shop:z.object({externalId:z.string(), name:z.string().max(500).nullable(), type:z.number().nullable()}),
  pricing:z.object({min:numeric,max:numeric,discountRate:numeric,currencyCode:currency}),
  commission:z.object({rate:numeric,sellerRate:numeric,marketplaceRate:numeric,perSale:numeric,currencyCode:currency}),
  offerPeriod:period,
  performance:z.object({reportedSales:numeric,salesPeriod:z.null(),rating:numeric,ratingScaleMax:z.null()}),
  attribution:z.object({affiliateUrl:z.null()}),
  competition:z.object({affiliatePublisherCount:z.null(),availability:z.literal("not_in_current_offer_query")})
}).refine(value => {
  const identity = shopeeProductIdentitySchema.safeParse({shopId:value.shop.externalId,itemId:value.product.externalId});
  return identity.success && value.product.productUrl === canonicalShopeeProductUrl(identity.data) &&
    [value.pricing.min,value.pricing.max,value.pricing.discountRate,value.commission.rate,value.commission.sellerRate,
      value.commission.marketplaceRate,value.commission.perSale,value.performance.reportedSales,value.performance.rating]
      .every(field => field.observedAt === value.fetchedAt);
});

const pageSchema = z.object({
  page:z.number().int().min(1).max(50), pageSize:z.union([z.literal(10),z.literal(50)]),
  searchSort:z.union([z.literal(1),z.literal(2)]).optional(), hasNextPage:z.boolean(),
  observedAt:timestamp, offers:z.array(offer).min(1).max(50)
}).refine(value => value.offers.length <= value.pageSize &&
  value.offers.every(item => item.fetchedAt === value.observedAt) &&
  (value.page < 50 || !value.hasNextPage));

export type PersistentGarimpoPage = z.infer<typeof pageSchema>;
export const GARIMPO_FRESH_MS = 5 * 60_000;
const MAX_AGE = 24 * 60 * 60_000;

export type GarimpoCacheScope = "pilot" | "public";
export function isPublicGarimpoPersistenceEnabled(): boolean {
  return process.env.LUMINAR_AFFILIATE_PUBLIC_CACHE_RELEASED === "true" &&
    process.env.LUMINAR_AFFILIATE_PUBLIC_CATALOG_RELEASED === "true" &&
    process.env.LUMINAR_AFFILIATE_SEARCH_RELEASED === "true" &&
    process.env.LUMINAR_SHOPEE_OWNER_PILOT !== "true" &&
    (process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview") &&
    !!process.env.SHOPEE_AFFILIATE_APP_ID?.trim();
}

export function persistentGarimpoKey(key: string, scope: GarimpoCacheScope = "pilot"): string | null {
  // Separate pilot/public, credential and deployment environment. The caller
  // supplies an account-scoped search key or a public, attribution-free featured key.
  // Never store raw search text, account/workspace identifiers or provider credentials.
  const appId = process.env.SHOPEE_AFFILIATE_APP_ID?.trim();
  if (!appId || (scope === "pilot" ? process.env.VERCEL_ENV !== "preview" : !isPublicGarimpoPersistenceEnabled())) return null;
  const namespace = scope === "pilot" ? "garimpo-v1" : "garimpo-public-v1";
  return createHash("sha256").update(JSON.stringify([namespace,appId,process.env.VERCEL_ENV,key])).digest("hex");
}

function validatedPage(value: unknown): PersistentGarimpoPage | null {
  const parsed = pageSchema.safeParse(value);
  if (!parsed.success) return null;
  const age = Date.now() - Date.parse(parsed.data.observedAt);
  return age >= 0 && age < MAX_AGE ? parsed.data : null;
}

export async function readPersistentGarimpoPage(key: string, scope: GarimpoCacheScope = "pilot"): Promise<PersistentGarimpoPage | null> {
  try {
    const digest = persistentGarimpoKey(key, scope);
    const client = digest ? createSupabaseAdminClient() : null;
    if (!client || !digest) return null;
    const {data,error} = await client.rpc("luminar_get_garimpo_cache",{p_key:digest});
    return error ? null : validatedPage(data);
  } catch { return null; }
}

export async function writePersistentGarimpoPage(key: string, page: unknown, scope: GarimpoCacheScope = "pilot"): Promise<void> {
  try {
    const digest = persistentGarimpoKey(key, scope);
    const value = validatedPage(page);
    const client = digest && value ? createSupabaseAdminClient() : null;
    if (!client || !digest || !value) return;
    await client.rpc("luminar_put_garimpo_cache",{p_key:digest,p_observed_at:value.observedAt,p_page:value});
  } catch { /* The live search remains available when cache storage is down. */ }
}
