import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { reserveShopeeAppRequest } from "@/lib/affiliate/shopee-app-quota";
import { canonicalShopeeProductUrl, shopeeProductIdentitySchema, shopeeShortLinkSchema, shopeeBatchProductsSchema, SHOPEE_MAX_BATCH_LINKS, type ShopeeBatchLinkItem } from "@/lib/affiliate/shopee-link-contract";

const SHOPEE_AFFILIATE_GRAPHQL_URL =
  "https://open-api.affiliate.shopee.com.br/graphql";

const scalarStringSchema = z
  .union([z.string(), z.number().finite()])
  .transform((value) => String(value));

// GraphQL Int64 can be returned as a string. Never convert an already rounded
// JavaScript number into a different product/shop identity.
const providerIdSchema = z.union([
  z.string().regex(/^[1-9][0-9]{0,18}$/).refine(value => value.length < 19 || value <= "9223372036854775807"),
  z.number().refine(value => Number.isSafeInteger(value) && value > 0)
]).transform(String);

const scalarNumberSchema = z
  .union([z.number().finite(), z.string().trim().min(1)])
  .transform((value) => (typeof value === "number" ? value : Number(value)))
  .refine(Number.isFinite, "Expected a finite numeric value");

const periodValueSchema = z
  .union([z.string(), z.number().finite()])
  .nullable()
  .optional();

const affiliateProductSchema = z.object({
  itemId: providerIdSchema,
  productName: z.string().trim().min(1),
  productLink: z.string(),
  offerLink: z.string().optional().default(""),
  imageUrl: z.string(),
  priceMin: scalarStringSchema,
  priceMax: scalarStringSchema,
  priceDiscountRate: scalarStringSchema.nullable(),
  sales: scalarNumberSchema.nullable(),
  periodStartTime: periodValueSchema,
  periodEndTime: periodValueSchema,
  ratingStar: scalarNumberSchema.nullable(),
  commissionRate: scalarStringSchema.nullable(),
  sellerCommissionRate: scalarStringSchema.nullable(),
  shopeeCommissionRate: scalarStringSchema.nullable(),
  commission: scalarStringSchema.nullable(),
  shopId: providerIdSchema,
  shopName: z.string(),
  shopType: z.union([scalarNumberSchema, z.array(scalarNumberSchema)]).nullable()
}).passthrough();

const productSearchResponseSchema = z.object({
  productOfferV2: z.object({
    nodes: z.array(z.unknown()).transform((rows, ctx) => {
      const parsed = rows.map(row => affiliateProductSchema.safeParse(row));
      const valid = parsed.flatMap(row => row.success ? [row.data] : []);
      // Keep valid offers even if another item is malformed. An entirely invalid
      // page is an error, not an empty search. Never round unsafe IDs.
      if (rows.length && !valid.length) {
        parsed.forEach((row, index) => {
          if (!row.success) row.error.issues.forEach(issue => ctx.addIssue({code:"custom",path:[index,...issue.path],message:"Oferta inválida"}));
        });
        return z.NEVER;
      }
      return valid;
    }),
    pageInfo: z.object({
      page: scalarNumberSchema,
      limit: scalarNumberSchema,
      hasNextPage: z.boolean()
    }).passthrough()
  }).passthrough()
}).passthrough();

const shortLinkResponseSchema = z.object({
  generateShortLink: z.object({
    shortLink: shopeeShortLinkSchema
  }).passthrough()
}).passthrough();

export type ShopeeAffiliateProduct = z.infer<typeof affiliateProductSchema>;
export type ShopeeAffiliateProductSearchResponse = z.infer<
  typeof productSearchResponseSchema
>;

export class ShopeeAffiliateApiError extends Error {
  constructor(
    message: string,
    readonly code?: number | string,
    readonly stage?: "configuration" | "quota" | "timeout" | "network" | "http" | "json" | "graphql" | "data" | "schema",
    readonly invalidFields: string[] = [],
    readonly retryAfterPresent = false
  ) {
    super(message);
    this.name = "ShopeeAffiliateApiError";
  }
}

function getCredentials() {
  const appId = process.env.SHOPEE_AFFILIATE_APP_ID?.trim();
  const secret = process.env.SHOPEE_AFFILIATE_APP_SECRET?.trim();

  if (!appId || !secret) {
    throw new ShopeeAffiliateApiError(
      "A integração Shopee Affiliate ainda não está configurada no servidor.", undefined, "configuration"
    );
  }

  return { appId, secret };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractGraphqlError(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.errors) || value.errors.length === 0) {
    return null;
  }

  const firstError = value.errors[0];
  if (!isRecord(firstError)) {
    return {
      message: "A Shopee Affiliate API rejeitou a consulta.",
      code: undefined as number | string | undefined
    };
  }

  const extensions = isRecord(firstError.extensions)
    ? firstError.extensions
    : undefined;
  const rawMessage =
    typeof extensions?.message === "string"
      ? extensions.message
      : firstError.message;
  const message =
    typeof rawMessage === "string" && rawMessage.trim().length > 0
      ? rawMessage.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 240)
      : "A Shopee Affiliate API rejeitou a consulta.";

  const rawCode = extensions?.code;
  const code =
    typeof rawCode === "number" || typeof rawCode === "string"
      ? rawCode
      : undefined;

  return { message, code };
}

/**
 * Shopee Affiliate Open API client.
 * Credentials stay on the server and are never returned or logged.
 */
type ShopeeCredentials = {appId:string; secret:string};

async function request<T>(query: string, dataSchema: z.ZodType<T>, credentials: ShopeeCredentials): Promise<T> {
  const { appId, secret } = credentials;
  if (!(await reserveShopeeAppRequest(appId))) {
    throw new ShopeeAffiliateApiError("Limite de consultas do catálogo indisponível ou atingido.", undefined, "quota");
  }
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const payload = JSON.stringify({ query });
  const signature = createHash("sha256")
    .update(appId + timestamp + payload + secret, "utf8")
    .digest("hex");

  let response: Response;
  try {
    response = await fetch(SHOPEE_AFFILIATE_GRAPHQL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        Authorization:
          "SHA256 Credential=" + appId +
          ", Timestamp=" + timestamp +
          ", Signature=" + signature
      },
      body: payload,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15_000)
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      throw new ShopeeAffiliateApiError(
        "A Shopee Affiliate API excedeu o tempo limite da consulta.", undefined, "timeout"
      );
    }
    throw new ShopeeAffiliateApiError(
      "Não foi possível estabelecer conexão com a Shopee Affiliate API.", undefined, "network"
    );
  }

  if (!response.ok) {
    throw new ShopeeAffiliateApiError(
      "A Shopee Affiliate API respondeu com HTTP " + response.status + ".",
      response.status, "http", [], response.headers.has("retry-after")
    );
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new ShopeeAffiliateApiError(
      "A Shopee Affiliate API retornou um JSON inválido.", undefined, "json"
    );
  }

  const graphqlError = extractGraphqlError(result);
  if (graphqlError) {
    throw new ShopeeAffiliateApiError(
      graphqlError.message,
      graphqlError.code, "graphql", [], response.headers.has("retry-after")
    );
  }

  if (!isRecord(result) || !("data" in result)) {
    throw new ShopeeAffiliateApiError(
      "A Shopee Affiliate API não retornou o campo data.", undefined, "data"
    );
  }

  const parsed = dataSchema.safeParse(result.data);
  if (!parsed.success) {
    throw new ShopeeAffiliateApiError(
      "A resposta da Shopee Affiliate API não corresponde ao contrato esperado.", undefined, "schema",
      [...new Set(parsed.error.issues.flatMap(issue => issue.path.filter((key): key is string =>
        typeof key === "string" && Object.hasOwn(affiliateProductSchema.shape, key)
      )))]
    );
  }

  return parsed.data;
}

export async function searchShopeeAffiliateProducts(input: {
  keyword: string;
  page?: number;
  limit?: number;
  sortType?: number;
}, retryGateway = true): Promise<ShopeeAffiliateProductSearchResponse> {
  // The official keyword query is incompatible with listType/matchId.
  // Do not silently accept a legacy caller combining the two modes.
  if (Object.hasOwn(input, "listType") || Object.hasOwn(input, "matchId")) {
    throw new ShopeeAffiliateApiError("Busca por palavra-chave não aceita tipo de lista ou matchId.");
  }
  const keyword = input.keyword.trim();
  if (!keyword || keyword.length > 120) {
    throw new ShopeeAffiliateApiError(
      "Informe um termo de busca entre 1 e 120 caracteres."
    );
  }

  const page = input.page ?? 1;
  const limit = input.limit ?? 20;
  const sortType = input.sortType ?? 1;

  if (!Number.isInteger(page) || page < 1 || page > 10_000) {
    throw new ShopeeAffiliateApiError("Página de busca inválida.");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new ShopeeAffiliateApiError("O limite deve estar entre 1 e 50.");
  }
  if (![1, 2, 3, 4, 5].includes(sortType)) {
    throw new ShopeeAffiliateApiError("Ordenação de busca inválida.");
  }

  return requestProductOffers(["    keyword: " + JSON.stringify(keyword) + ",", "    sortType: " + sortType + ","], page, limit, retryGateway);
}

/** Official TOP_PERFORMING list. Keyword and sortType cannot be combined with listType. */
export async function listFeaturedShopeeAffiliateProducts(input: {page?:number; limit?:number} = {}, retryGateway = true): Promise<ShopeeAffiliateProductSearchResponse> {
  const page = input.page ?? 1;
  const limit = input.limit ?? 50;
  if (Object.keys(input).some(key => key !== "page" && key !== "limit") ||
      !Number.isInteger(page) || page < 1 || page > 10_000 ||
      !Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new ShopeeAffiliateApiError("Consulta de destaques inválida.");
  }
  return requestProductOffers(["    listType: 2,"], page, limit, retryGateway);
}

async function requestProductOffers(filters: string[], page: number, limit: number, retryGateway: boolean): Promise<ShopeeAffiliateProductSearchResponse> {
  const query = [
    "{",
    "  productOfferV2(",
    ...filters,
    "    page: " + page + ",",
    "    limit: " + limit,
    "  ) {",
    "    nodes {",
    "      itemId",
    "      productName",
    "      productLink",
    "      imageUrl",
    "      priceMin",
    "      priceMax",
    "      priceDiscountRate",
    "      sales",
    "      periodStartTime",
    "      periodEndTime",
    "      ratingStar",
    "      commissionRate",
    "      sellerCommissionRate",
    "      shopeeCommissionRate",
    "      commission",
    "      shopId",
    "      shopName",
    "      shopType",
    "    }",
    "    pageInfo { page limit hasNextPage }",
    "  }",
    "}"
  ].join("\n");

  // Diagnostic callers may retry a gateway error once. Authenticated Garimpo
  // disables this so every attempted request is accounted for by its quota.
  if (!retryGateway) return request(query, productSearchResponseSchema, getCredentials());
  // Do not replay mutations.
  const started = Date.now();
  try {
    return await request(query, productSearchResponseSchema, getCredentials());
  } catch (error) {
    if (!(error instanceof ShopeeAffiliateApiError) || error.stage !== "http" ||
        typeof error.code !== "number" || ![502, 503, 504].includes(error.code) ||
        error.retryAfterPresent || Date.now() - started > 5000) throw error;
    await new Promise(resolve => setTimeout(resolve, 650));
    return request(query, productSearchResponseSchema, getCredentials());
  }
}

// Mutation deliberately has no shared-environment fallback. Only a verified
// account-scoped server resolver may supply credentials.
export async function generateShopeeAffiliateShortLink(
  identity: {shopId:string; itemId:string},
  credentials: ShopeeCredentials
) {
  const parsed = shopeeProductIdentitySchema.safeParse(identity);
  if (!parsed.success) throw new ShopeeAffiliateApiError("Identidade de produto inválida.");
  if (!credentials || !/^[A-Za-z0-9_-]{1,100}$/.test(credentials.appId) ||
      typeof credentials.secret !== "string" || !/^[!-~]{8,512}$/.test(credentials.secret)) {
    throw new ShopeeAffiliateApiError("Credencial individual indisponível.", undefined, "configuration");
  }
  const query = [
    "mutation {",
    "  generateShortLink(",
    "    input: {",
    "      originUrl: " + JSON.stringify(canonicalShopeeProductUrl(parsed.data)) + ",",
    '      subIds: []',
    "    }",
    "  ) {",
    "    shortLink",
    "  }",
    "}"
  ].join("\n");
  return request(query, shortLinkResponseSchema, credentials);
}


// The official Explorer V2 describes one batch mutation and identifies each
// response item by originUrl. We intentionally omit longLink/errorMessage:
// neither unsanitized tracking URLs nor provider diagnostics leave this layer.
export async function generateShopeeAffiliateBatchShortLinks(
  identities: unknown,
  credentials: ShopeeCredentials
): Promise<{items:ShopeeBatchLinkItem[];total:number;successCount:number}> {
  const parsed=shopeeBatchProductsSchema.safeParse(identities);
  if (!parsed.success) throw new ShopeeAffiliateApiError("Lote de produtos inválido.");
  if (!credentials || typeof credentials.appId!=="string" ||
      !/^[A-Za-z0-9_-]{1,100}$/.test(credentials.appId) ||
      typeof credentials.secret!=="string" || !/^[!-~]{8,512}$/.test(credentials.secret)) {
    throw new ShopeeAffiliateApiError("Credencial individual indisponível.",undefined,"configuration");
  }
  const urls=parsed.data.map(canonicalShopeeProductUrl);
  const query=[
    "mutation {",
    "  generateBatchShortLink(input: { links: [",
    ...urls.map(url=>"    { originUrl: "+JSON.stringify(url)+", subIds: [] },"),
    "  ] }) {",
    "    total successCount links { originUrl shortLink success }",
    "  }",
    "}"
  ].join("\n");

  const responseSchema=z.object({
    generateBatchShortLink:z.object({
      total:z.number().int().min(1).max(SHOPEE_MAX_BATCH_LINKS),
      successCount:z.number().int().min(0).max(SHOPEE_MAX_BATCH_LINKS),
      links:z.array(z.object({
        originUrl:z.string().max(2048),shortLink:z.string().max(2048),success:z.boolean()
      })).min(1).max(SHOPEE_MAX_BATCH_LINKS)
    }).superRefine((batch,ctx)=>{
      const expected=new Set(urls);
      const seen=new Set<string>(), successful=new Set<string>();
      let count=0;
      const invalid=()=>ctx.addIssue({code:"custom",message:"Unexpected batch result"});
      if (batch.total!==urls.length || batch.links.length!==urls.length) invalid();
      for (const item of batch.links) {
        if (!expected.has(item.originUrl) || seen.has(item.originUrl)) invalid();
        seen.add(item.originUrl);
        if (item.success) {
          count++;
          if (item.shortLink.trim()!==item.shortLink ||
              !shopeeShortLinkSchema.safeParse(item.shortLink).success) invalid();
          else {
            const normalized=new URL(item.shortLink).pathname.replace(/\/$/,"");
            if (successful.has(normalized)) invalid();
            successful.add(normalized);
          }
        } else if (item.shortLink!=="") invalid();
      }
      if (seen.size!==expected.size || count!==batch.successCount) invalid();
    })
  });
  // No retry, per-item fallback, or shared discovery key. A timeout/invalid
  // response is uncertain and must not silently repeat a mutation.
  const {generateBatchShortLink:batch}=await request(query,responseSchema,credentials);
  const byOrigin=new Map(batch.links.map(item=>[item.originUrl,item]));
  const items=parsed.data.map((product,index):ShopeeBatchLinkItem=>{
    const item=byOrigin.get(urls[index])!;
    return item.success
      ? {...product,status:"success",url:item.shortLink}
      : {...product,status:"error",message:"Não foi possível gerar o link deste produto."};
  });
  return {items,total:batch.total,successCount:batch.successCount};
}
