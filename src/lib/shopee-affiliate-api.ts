import "server-only";
import { createHash } from "node:crypto";

const SHOPEE_AFFILIATE_GRAPHQL_URL =
  "https://open-api.affiliate.shopee.com.br/graphql";

export type ShopeeAffiliateProduct = {
  itemId: string | number;
  productName: string;
  productLink: string;
  offerLink: string;
  imageUrl: string;
  priceMin: string;
  priceMax: string;
  priceDiscountRate: string;
  sales: number;
  ratingStar: number;
  periodStartTime?: string | number;
  periodEndTime?: string | number;
  commissionRate: string;
  sellerCommissionRate: string;
  shopeeCommissionRate: string;
  commission: string;
  shopId: string | number;
  shopName: string;
  shopType: number;
};

type GraphqlResponse<T> = {
  data?: T;
  errors?: Array<{
    message?: string;
    extensions?: { code?: number | string };
  }>;
};

export class ShopeeAffiliateApiError extends Error {
  constructor(
    message: string,
    readonly code?: number | string
  ) {
    super(message);
    this.name = "ShopeeAffiliateApiError";
  }
}

function getCredentials() {
  const appId = process.env.SHOPEE_AFFILIATE_APP_ID?.trim();
  const secret = process.env.SHOPEE_AFFILIATE_APP_SECRET;

  if (!appId || !secret) {
    throw new ShopeeAffiliateApiError(
      "A integração Shopee Affiliate ainda não está configurada no servidor."
    );
  }

  return { appId, secret };
}

/**
 * Shopee Affiliate Open API client.
 * The secret is read only from server environment variables and is never
 * returned, logged, or sent in the request body.
 */
async function request<T>(query: string): Promise<T> {
  const { appId, secret } = getCredentials();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const payload = JSON.stringify({ query });
  const signature = createHash("sha256")
    .update(appId + timestamp + payload + secret, "utf8")
    .digest("hex");

  const response = await fetch(SHOPEE_AFFILIATE_GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`
    },
    body: payload,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });

  if (!response.ok) {
    throw new ShopeeAffiliateApiError(
      `A Shopee Affiliate API respondeu com HTTP ${response.status}.`,
      response.status
    );
  }

  let result: GraphqlResponse<T>;
  try {
    result = (await response.json()) as GraphqlResponse<T>;
  } catch {
    throw new ShopeeAffiliateApiError(
      "A Shopee Affiliate API retornou uma resposta inválida."
    );
  }

  if (result.errors?.length) {
    const firstError = result.errors[0];
    throw new ShopeeAffiliateApiError(
      firstError.message || "A Shopee Affiliate API rejeitou a consulta.",
      firstError.extensions?.code
    );
  }

  if (!result.data) {
    throw new ShopeeAffiliateApiError(
      "A Shopee Affiliate API não retornou dados."
    );
  }

  return result.data;
}

export async function searchShopeeAffiliateProducts(input: {
  keyword: string;
  page?: number;
  limit?: number;
  sortType?: number;
}) {
  const keyword = input.keyword.trim();
  if (!keyword || keyword.length > 120) {
    throw new ShopeeAffiliateApiError(
      "Informe um termo de busca entre 1 e 120 caracteres."
    );
  }

  const page = input.page ?? 1;
  const limit = input.limit ?? 20;
  const sortType = input.sortType ?? 5;

  if (!Number.isInteger(page) || page < 1 || page > 10_000) {
    throw new ShopeeAffiliateApiError("Página de busca inválida.");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new ShopeeAffiliateApiError("O limite deve estar entre 1 e 50.");
  }
  if (![1, 2, 3, 4, 5].includes(sortType)) {
    throw new ShopeeAffiliateApiError("Ordenação de busca inválida.");
  }

  const query = `{
    productOfferV2(
      keyword: ${JSON.stringify(keyword)},
      sortType: ${sortType},
      page: ${page},
      limit: ${limit}
    ) {
      nodes {
        itemId
        productName
        productLink
        offerLink
        imageUrl
        priceMin
        priceMax
        priceDiscountRate
        sales
        periodStartTime
        periodEndTime
        ratingStar
        commissionRate
        sellerCommissionRate
        shopeeCommissionRate
        commission
        shopId
        shopName
        shopType
      }
      pageInfo { page limit hasNextPage }
    }
  }`;

  return request<{
    productOfferV2: {
      nodes: ShopeeAffiliateProduct[];
      pageInfo: { page: number; limit: number; hasNextPage: boolean };
    };
  }>(query);
}

export async function generateShopeeAffiliateShortLink(input: {
  originUrl: string;
  subIds?: string[];
}) {
  let url: URL;
  try {
    url = new URL(input.originUrl);
  } catch {
    throw new ShopeeAffiliateApiError("Informe uma URL válida de produto ou loja.");
  }

  if (
    url.protocol !== "https:" ||
    (url.hostname !== "shopee.com.br" && !url.hostname.endsWith(".shopee.com.br"))
  ) {
    throw new ShopeeAffiliateApiError(
      "A URL precisa pertencer ao domínio oficial shopee.com.br."
    );
  }

  const subIds = input.subIds ?? [];
  if (
    subIds.length > 5 ||
    subIds.some((value) => typeof value !== "string" || value.length > 50)
  ) {
    throw new ShopeeAffiliateApiError(
      "Use no máximo 5 identificadores de rastreamento, com até 50 caracteres cada."
    );
  }

  const query = `mutation {
    generateShortLink(
      input: {
        originUrl: ${JSON.stringify(url.toString())}
        subIds: ${JSON.stringify(subIds)}
      }
    ) {
      shortLink
    }
  }`;

  return request<{ generateShortLink: { shortLink: string } }>(query);
}
