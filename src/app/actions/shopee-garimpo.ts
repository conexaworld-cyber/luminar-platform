"use server";

import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { canPreviewGarimpo, canUseHostedShopeeOwnerPilot } from "@/lib/affiliate/garimpo-preview";
import { cookies } from "next/headers";
import { isAuthFeatureEnabled, isAffiliateFavoritesLocalEnabled, isAffiliateLinksLocalEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";
import { generateShopeeAffiliateShortLink, searchShopeeAffiliateProducts, listFeaturedShopeeAffiliateProducts, ShopeeAffiliateApiError } from "@/lib/shopee-affiliate-api";
import {
  scoreShopeeAffiliateOpportunity,
  type ShopeeOpportunityScore
} from "@/lib/affiliate/opportunity-score";
import { normalizeShopeeAffiliateOffer } from "@/lib/affiliate/shopee-offer-adapter";
import { mergeShopeeCatalog } from "@/lib/affiliate/shopee-catalog-merge";
import { fetchSecondaryShopeeOffers, isShopeeSecondaryConfigured, fetchSecondaryShopeeCampaignOffers, isLomadeeCampaignConfigured } from "@/lib/affiliate/shopee-secondary-provider";
import { isRelevantShopeeOffer } from "@/lib/affiliate/shopee-search-relevance";
import { getGarimpoPage, putGarimpoPage } from "@/lib/affiliate/garimpo-page-cache";
import { GARIMPO_FRESH_MS, isPublicGarimpoPersistenceEnabled, readPersistentGarimpoPage, writePersistentGarimpoPage, type PersistentGarimpoPage } from "@/lib/affiliate/garimpo-persistent-cache";
import type { NormalizedAffiliateOffer } from "@/lib/affiliate/offer-contract";

import { favoriteChangeSchema, favoriteRowsSchema, type FavoritesListResult, type FavoriteChangeResult } from "@/lib/affiliate/favorites-contract";

import { generateLegacyPersonalShopeeLink } from "@/app/actions/shopee-garimpo-links";
import { shopeeLinkInputSchema, shopeeProductIdentitySchema, canonicalShopeeProductUrl, type ShopeeLinkResult } from "@/lib/affiliate/shopee-link-contract";

const searchSchema = z.object({
  keyword: z.string().trim().min(1).max(120),
  page: z.number().int().min(1).max(10_000).optional()
}).strict();

const pageSizeSchema = z.union([z.literal(50), z.literal(10)]);
const browseSchema = z.union([
  searchSchema.extend({ pageSize: pageSizeSchema.optional(), searchSort: z.union([z.literal(1), z.literal(2)]).optional() }),
  z.object({featured: z.literal(true), page: z.number().int().min(1).max(10_000).optional(), pageSize: pageSizeSchema.optional()}).strict()
]);

const previewSearchSchema = searchSchema.extend({
  pageSize: z.union([z.literal(1), z.literal(12)]).optional()
}).strict();

type ProductResult = {
  itemId: string;
  productName: string;
  productLink: string;
  offerLink: string;
  imageUrl: string;
  priceMin: string;
  priceMax: string;
  priceDiscountRate: string;
  sales: number | null;
  ratingStar: number | null;
  commissionRate: string;
  commission: string;
  periodStartTime: string | number | null;
  periodEndTime: string | number | null;
  opportunityScore: ShopeeOpportunityScore["score"];
  opportunityScoreCoverage: number;
  opportunityScoreConfidence: ShopeeOpportunityScore["confidence"];
  opportunityScoreReasons: ShopeeOpportunityScore["reasons"];
  normalizedOffer: NormalizedAffiliateOffer;
};

export type ShopeeGarimpoSearchResult =
  | { status: "success"; products: ProductResult[]; page: number; hasNextPage: boolean; previewPageSize?: 1 | 12; pageSize?: 50 | 10; searchSort?: 1 | 2; linkWorkspaceId?: string; cacheStatus?: "saved" | "stale" }
  | { status: "error"; message: string; retrySmallerPage?: true };

async function authorizeAffiliateWorkspace(ownerPilot = false, publicCatalog = false): Promise<
  | { status: "ready"; workspaceId: string; userId: string; client: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>> }
  | { status: "error"; message: string }
> {
  if (!isAuthFeatureEnabled()) {
    return { status: "error", message: "A área Afiliado ainda não está habilitada para operações autenticadas." };
  }

  try {
    const client = await createSupabaseServerClient();
    if (!client) return { status: "error", message: "O serviço de autenticação está indisponível." };
    const { data: authData, error: authError } = await client.auth.getUser();
    const user = authData.user;
    if (authError || !user || !user.email_confirmed_at || user.is_anonymous === true) {
      return { status: "error", message: "Entre com uma conta confirmada para pesquisar." };
    }

    const documents = await getCurrentLegalDocuments(client);
    if (!documents) return { status: "error", message: "O aceite dos documentos legais vigentes é necessário." };
    const { data: acceptances, error: acceptanceError } = await client
      .from("user_legal_acceptances")
      .select("document_version_id, action_type")
      .eq("user_id", user.id)
      .in("document_version_id", documents.map((document) => document.id));

    if (acceptanceError || !acceptances || !documents.every((document) => {
      const expected = document.document_type === "terms_of_use" ? "accepted_terms" : "acknowledged_privacy";
      return acceptances.some((item) => item.document_version_id === document.id && item.action_type === expected);
    })) {
      return { status: "error", message: "O aceite dos documentos legais vigentes é necessário." };
    }

    const cookieStore = await cookies();
    const workspaceId = cookieStore.get("luminar_affiliate_workspace")?.value
      ?? cookieStore.get("luminar_workspace")?.value;

    const { data: memberships, error: membershipError } = await client
      .from("workspace_members")
      .select("workspace_id, role")
      .eq("user_id", user.id)
      .eq("status", "active");

    if (membershipError || !memberships) return { status: "error", message: "Não foi possível validar seu workspace." };
    if (!workspaceId && memberships.length > 1) return { status: "error", message: "Selecione um workspace para continuar." };

    const selectedId = workspaceId ?? memberships[0]?.workspace_id;
    const membership = memberships.find((item) => item.workspace_id === selectedId);
    if (!membership || !["owner", "admin", "member"].includes(membership.role)) {
      return { status: "error", message: "Você não tem permissão para pesquisar neste workspace." };
    }

    if (publicCatalog) {
      // Public catalog discovery is not a paid hub entitlement. It is
      // available only inside the confirmed user's own personal workspace.
      // No wallet, subscription, provider connection or credit is provisioned.
      if (membership.role !== "owner") return { status: "error", message: "Use seu workspace pessoal para pesquisar." };
      const { data: owned, error: ownerError } = await client.from("workspaces")
        .select("id").eq("id", selectedId).eq("created_by", user.id).eq("workspace_type", "personal");
      if (ownerError || owned?.length !== 1 || owned[0]?.id !== selectedId) {
        return { status: "error", message: "Workspace pessoal não confirmado." };
      }
      const { data: suspended, error: suspensionError } = await client.from("workspace_hub_entitlements")
        .select("status").eq("workspace_id", selectedId).eq("hub_key", "affiliate").eq("status", "suspended");
      if (suspensionError || !suspended || suspended.length !== 0) {
        return { status: "error", message: "O acesso ao hub Afiliado está indisponível neste workspace." };
      }
      return { status: "ready", workspaceId: selectedId, userId: user.id, client };
    }

    const { data: plans, error: planError } = await client
      .from("workspace_hub_entitlements")
      .select("plan_code, starts_at, ends_at")
      .eq("workspace_id", selectedId)
      .eq("hub_key", "affiliate")
      .eq("status", "active");
    const plan = plans?.[0];
    const now = Date.now();
    if (planError || !plan?.plan_code ||
        (plan.starts_at != null && !(Date.parse(plan.starts_at) <= now)) ||
        (plan.ends_at != null && !(Date.parse(plan.ends_at) > now))) {
      return { status: "error", message: "O acesso ao hub Afiliado não está ativo neste workspace." };
    }
    if (ownerPilot) {
      // No team, administrator, second workspace or indefinite entitlement may use this key.
      if (membership.role !== "owner" || selectedId !== process.env.LUMINAR_SHOPEE_PILOT_WORKSPACE_ID ||
          plan.plan_code !== "pilot-shopee-owner" || !plan.ends_at || !process.env.LUMINAR_AUTH_PILOT_EMAIL?.trim() ||
          user.email?.trim().toLowerCase() !== process.env.LUMINAR_AUTH_PILOT_EMAIL?.trim().toLowerCase()) {
        return { status: "error", message: "Acesso restrito ao titular do piloto Shopee." };
      }
      const { data: owned, error: ownerError } = await client.from("workspaces")
        .select("id").eq("id", selectedId).eq("created_by", user.id).eq("workspace_type", "personal").maybeSingle();
      if (ownerError || owned?.id !== selectedId) return { status: "error", message: "Workspace pessoal não confirmado." };
    }
    return { status: "ready", workspaceId: selectedId, userId: user.id, client };
  } catch {
    return { status: "error", message: "Não foi possível validar sua autorização." };
  }
}

export async function searchShopeeGarimpo(input: unknown): Promise<ShopeeGarimpoSearchResult> {
  const parsed = browseSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Informe um termo de busca válido." };

  // External calls remain disabled until release approval and the provider contract are verified.
  const ownerPilot = await canUseHostedShopeeOwnerPilot();
  if (!ownerPilot && (process.env.LUMINAR_SHOPEE_OWNER_PILOT === "true" ||
      process.env.LUMINAR_AFFILIATE_SEARCH_RELEASED !== "true")) {
    return {
      status: "error",
      message: "A busca oficial será liberada após a validação final dos controles do hub Afiliado."
    };
  }

  // Independent opt-in for catalog-only access by ordinary registered accounts.
  // The existing official release gate above and a server-owned active rate
  // policy both remain mandatory. The owner pilot always keeps its old scope.
  const publicCatalog = !ownerPilot && process.env.LUMINAR_AFFILIATE_PUBLIC_CATALOG_RELEASED === "true";
  if ((ownerPilot || publicCatalog) && (parsed.data.page ?? 1) > 50) {
    return { status: "error", message: ownerPilot ? "Limite de páginas do piloto atingido." : "Limite de páginas atingido. Refine a busca." };
  }
  const access = await authorizeAffiliateWorkspace(ownerPilot, publicCatalog);
  if (access.status !== "ready") return access;
  const original = access;

  // Bind every retry and successful response to the original authorized
  // account and catalog scope. A revocation while waiting on I/O must not
  // expose a cached result or dispatch another provider request.
  const changed = {status:"error",message:"A autorização da busca mudou. Atualize sua sessão."} as const;
  async function currentSearchAccess() {
    try {
      const pilot = await canUseHostedShopeeOwnerPilot();
      if (pilot !== ownerPilot || (!pilot && (process.env.LUMINAR_SHOPEE_OWNER_PILOT === "true" ||
          process.env.LUMINAR_AFFILIATE_SEARCH_RELEASED !== "true" ||
          (process.env.LUMINAR_AFFILIATE_PUBLIC_CATALOG_RELEASED === "true") !== publicCatalog))) return null;
      const current = await authorizeAffiliateWorkspace(ownerPilot,publicCatalog);
      return current.status === "ready" && current.userId === original.userId &&
        current.workspaceId === original.workspaceId ? current : null;
    } catch {return null;}
  }

  // Each explicitly attempted page-size request gets its own quota. There is
  // no credit/wallet access and no unbounded fan-out to fill a failed page.
  async function consumeSearchQuota(recheck = false): Promise<string | null> {
    const current = recheck ? await currentSearchAccess() : access;
    if (!current || current.status !== "ready") return changed.message;
    const unavailable = "A busca ainda não está liberada para este workspace. Os controles de uso precisam estar configurados.";
    try {
      const { data: rateAllowed, error: rateLimitError } = await current.client.rpc(
        "consume_hub_action_rate_limit",
        {
          p_workspace_id: current.workspaceId, p_hub_key: "affiliate",
          p_action_key: publicCatalog ? "affiliate.shopee.garimpo.public_search" : "affiliate.shopee.garimpo.search", p_request_id: randomUUID()
        }
      );
      return rateLimitError ? unavailable : rateAllowed !== true ? "Limite de buscas atingido. Aguarde antes de tentar novamente." : null;
    } catch {return unavailable;}
  }

  const quotaError = await consumeSearchQuota();
  if (quotaError) return {status:"error",message:quotaError};

  const page = parsed.data.page ?? 1;
  const keyword = "keyword" in parsed.data ? parsed.data.keyword : null;
  let pageSize: 50 | 10 = parsed.data.pageSize ?? 50;
  let searchSort: 1 | 2 = "searchSort" in parsed.data ? parsed.data.searchSort ?? 1 : 1;
  const fresh = page === 1 && parsed.data.pageSize === undefined &&
    (!("searchSort" in parsed.data) || parsed.data.searchSort === undefined);
  const cacheKey = (size: 50 | 10, sort: 1 | 2, initial: boolean) => JSON.stringify([
    publicCatalog ? "relevance-v2-public" : "relevance-v2", access.userId, access.workspaceId, ownerPilot, process.env.LUMINAR_AFFILIATE_OPPORTUNITY_SCORE_RELEASED === "true",
    keyword, page, size, sort, initial
  ]);
  // Shared durable featured pages contain only public catalog data. Search
  // keywords stay isolated per verified account/workspace to avoid disclosing
  // another account's search activity. All calls have already passed quota/auth.
  const durableScope = ownerPilot ? "pilot" : publicCatalog && isPublicGarimpoPersistenceEnabled() ? "public" : null;
  const durableKey = (size: 50 | 10, sort: 1 | 2, initial: boolean) =>
    durableScope === "public"
      ? JSON.stringify(["relevance-v2-public", keyword === null ? ["featured"] : ["search", access.userId, access.workspaceId], keyword, page, size, sort, initial])
      : cacheKey(size, sort, initial);
  // A resolved cache entry must match the requested pagination contract. Only
  // a fresh first page can reuse a previously negotiated size/order.
  function matchesRequestedPage(value: {page:number;pageSize?:50|10;searchSort?:1|2}): boolean {
    if (value.page !== page) return false;
    if (keyword === null) return value.searchSort === undefined &&
      (value.pageSize === pageSize || (fresh && value.pageSize === 10));
    if (!fresh) return value.pageSize === pageSize && value.searchSort === searchSort;
    return (value.pageSize === 50 && (value.searchSort === 1 || value.searchSort === 2)) ||
      (value.pageSize === 10 && value.searchSort === 2);
  }
  // Cache only the official page, before joining. At most one product and one
  // campaign lookup, each separately quota-checked; never discard a valid page.
  type SuccessfulPage = Extract<ShopeeGarimpoSearchResult,{status:"success"}>;
  function maySupplement(primary:SuccessfulPage) {
    return ownerPilot && page===1 && isShopeeSecondaryConfigured() &&
      primary.products.length < (primary.pageSize ?? pageSize);
  }
  async function supplement(primary: SuccessfulPage): Promise<SuccessfulPage> {
    if (!maySupplement(primary)) return primary;
    try {
      if (await consumeSearchQuota(true)) return primary;
      let offers = await fetchSecondaryShopeeOffers(keyword,primary.pageSize ?? pageSize);
      if (offers?.length === 0 && isLomadeeCampaignConfigured() && !(await consumeSearchQuota(true))) {
        offers = await fetchSecondaryShopeeCampaignOffers(keyword);
      }
      if (!offers?.length) return primary;
      return {...primary,products:mergeShopeeCatalog(primary.products,formatNormalizedProducts(offers),primary.pageSize ?? pageSize)};
    } catch { return primary; }
  }
  async function finish(primary: SuccessfulPage): Promise<ShopeeGarimpoSearchResult> {
    if (!await currentSearchAccess()) return changed;
    if (!maySupplement(primary)) return primary;
    const result = await supplement(primary);
    return await currentSearchAccess() ? result : changed;
  }
  const initialKey = cacheKey(pageSize, searchSort, fresh);
  const initialDurableKey = durableKey(pageSize, searchSort, fresh);
  const cached = getGarimpoPage(initialKey);
  if (cached && matchesRequestedPage(cached)) return finish({ ...cached, products:cached.products.filter(p=>keyword === null || isRelevantShopeeOffer(keyword,p.productName,p.normalizedOffer.shop.name ?? "")), cacheStatus:"saved", linkWorkspaceId: !publicCatalog && (ownerPilot || isAffiliateLinksLocalEnabled()) ? access.workspaceId : undefined });

  const stored = durableScope ? await readPersistentGarimpoPage(initialDurableKey, durableScope) : null;
  const saved = stored && matchesRequestedPage(stored) ? stored : null;
  function savedResult(value: PersistentGarimpoPage, stale: boolean): SuccessfulPage {
    return {status:"success", products:formatNormalizedProducts(value.offers.filter(p=>keyword === null || isRelevantShopeeOffer(keyword,p.product.title ?? "",p.shop.name ?? ""))), page:value.page,
      pageSize:value.pageSize, searchSort:value.searchSort, hasNextPage:value.hasNextPage,
      cacheStatus:stale ? "stale" : "saved", ...(access.status === "ready" && !publicCatalog && (ownerPilot || isAffiliateLinksLocalEnabled()) ? {linkWorkspaceId:access.workspaceId} : {})};
  }
  if (saved && Date.now() - Date.parse(saved.observedAt) < GARIMPO_FRESH_MS) return finish(savedResult(saved,false));

  if (!await currentSearchAccess()) return changed;
  const query = () => keyword === null
    ? listFeaturedShopeeAffiliateProducts({page,limit:pageSize}, false)
    : searchShopeeAffiliateProducts({keyword,page,limit:pageSize,...(searchSort === 2 ? {sortType: 2} : {})}, false);
  const isInternalError = (error: unknown) => error instanceof ShopeeAffiliateApiError &&
    error.stage === "graphql" && String(error.code) === "10000";
  let response: Awaited<ReturnType<typeof searchShopeeAffiliateProducts>>;
  try {
    try {
      response = await query();
    } catch (error) {
      // Each attempt must consume its own quota. The authenticated client has
      // no hidden gateway retry. Never change offset or sort mid-session.
      const recoverableTransport = error instanceof ShopeeAffiliateApiError &&
        !error.retryAfterPresent && (error.stage === "network" ||
          (error.stage === "http" && [502,503,504].includes(Number(error.code))));
      const recoverableInternal = isInternalError(error) &&
        error instanceof ShopeeAffiliateApiError && !error.retryAfterPresent;
      if (!recoverableInternal && !recoverableTransport) throw error;
      // If the exact page was already saved, prefer it to repeated calls.
      if (saved && Date.now() - Date.parse(saved.observedAt) < 24 * 60 * 60_000) throw error;
      const retryQuotaError = await consumeSearchQuota(true);
      if (retryQuotaError) return {status:"error",message:retryQuotaError};
      if (recoverableTransport || !fresh) {
        // One same-page retry, including page 2+. A refusal on the retry is
        // terminal; a different page size must begin a new navigation.
        response = await query();
      } else if (keyword !== null) {
        searchSort = 2;
        try {
          response = await query();
        } catch (alternateError) {
          if (!isInternalError(alternateError) || !(alternateError instanceof ShopeeAffiliateApiError) || alternateError.retryAfterPresent) throw alternateError;
          const smallerQuotaError = await consumeSearchQuota(true);
          if (smallerQuotaError) return {status:"error",message:smallerQuotaError};
          pageSize = 10;
          response = await query();
        }
      } else {
        pageSize = 10;
        response = await query();
      }
    }
  } catch (error) {
    if (error instanceof ShopeeAffiliateApiError) {
      // Allowlisted metadata only. Never log provider messages, query or secret.
      console.warn("Shopee Garimpo query failed", {stage:error.stage,code: /^\d{3,6}$/.test(String(error.code)) ? String(error.code) : undefined, pageSize, searchSort, page});
      if (error.stage === "quota") return {status:"error",message:"O catálogo está temporariamente no limite de consultas. Tente novamente mais tarde."};
      if (error.stage === "configuration") return {status:"error",message:"A conexão oficial da Shopee ainda não está configurada no servidor."};
      if (String(error.code) === "10030" || error.code === 429 || error.retryAfterPresent) return {status:"error",message:"A Shopee limitou as consultas. Aguarde antes de tentar novamente."};
      const transient = !error.retryAfterPresent && (isInternalError(error) || error.stage === "timeout" || error.stage === "network" ||
        (error.stage === "http" && [502,503,504].includes(Number(error.code))));
      if (transient && saved && Date.now() - Date.parse(saved.observedAt) < 24 * 60 * 60_000) return finish(savedResult(saved,true));
      // No fallback after authorization, throttling or malformed requests.
      // A partner-only first page is terminal rather than inventing pagination.
      if (transient && ownerPilot && page === 1 && isShopeeSecondaryConfigured()) {
        const fallback = await finish({status:"success",products:[],page:1,pageSize,hasNextPage:false});
        if (fallback.status==="error" || fallback.products.length) return fallback;
      }
      if (isInternalError(error)) return {status:"error",message:"A Shopee não conseguiu carregar esta consulta. Tente novamente em instantes.",...(pageSize === 50 && page > 1 ? { retrySmallerPage: true as const } : {})};
    }
    return { status: "error", message: "A Shopee não conseguiu concluir a busca agora. Tente novamente em instantes." };
  }

  if (response.productOfferV2.pageInfo.page !== page ||
      response.productOfferV2.pageInfo.limit !== pageSize ||
      response.productOfferV2.nodes.length > pageSize) {
    return { status: "error", message: "A Shopee retornou uma página inesperada. Reinicie a busca." };
  }
  // Deduplicate within the page, preserve provider order, and don't pad with
  // unrelated offers. Keep pagination even when a page has no relevant matches.
  const seen = new Set<string>();
  const nodes = response.productOfferV2.nodes.filter(offer => {
    const identity = offer.shopId + ":" + offer.itemId;
    if (seen.has(identity) || (keyword !== null && !isRelevantShopeeOffer(keyword, offer.productName, offer.shopName ?? ""))) return false;
    seen.add(identity);
    return true;
  });
  const result = formatResults({...response,productOfferV2:{...response.productOfferV2,nodes}});
  if (result.status === "success") {
    if (!await currentSearchAccess()) return changed;
    result.pageSize = pageSize;
    if (keyword !== null) result.searchSort = searchSort;
    if (ownerPilot || publicCatalog) result.hasNextPage = result.hasNextPage && result.page < 50;
    // Only normalized, attribution-free successful results. Never cache errors or empty pages.
    if (result.products.length) {
      putGarimpoPage(initialKey, result);
      const resolvedKey = cacheKey(pageSize, searchSort, false);
      putGarimpoPage(resolvedKey, result);
      if (durableScope) {
        const value = {page:result.page,pageSize,searchSort:result.searchSort,hasNextPage:result.hasNextPage,
          observedAt:result.products[0].normalizedOffer.fetchedAt,offers:result.products.map(p => p.normalizedOffer)};
        await Promise.all([...new Set([initialDurableKey,durableKey(pageSize, searchSort, false)])].map(key => writePersistentGarimpoPage(key,value,durableScope)));
      }
    }
    if (!publicCatalog && (ownerPilot || isAffiliateLinksLocalEnabled())) result.linkWorkspaceId = access.workspaceId;
    // Without an asynchronous durable write or secondary lookup the last
    // authorization above is still current; avoid another round trip.
    return (!durableScope || !result.products.length) && !maySupplement(result) ? result : finish(result);
  }
  return result;
}

function formatResults(response: Awaited<ReturnType<typeof searchShopeeAffiliateProducts>>): ShopeeGarimpoSearchResult {
  const fetchedAt = new Date().toISOString();
  const offers = response.productOfferV2.nodes.map((product) => {
    const normalizedOffer = normalizeShopeeAffiliateOffer(product, fetchedAt);
    // The global API credential is read-only; never distribute its referral links.
    normalizedOffer.attribution.affiliateUrl = null;
    const identity = shopeeProductIdentitySchema.safeParse({shopId: normalizedOffer.shop.externalId, itemId: normalizedOffer.product.externalId});
    normalizedOffer.product.productUrl = identity.success ? canonicalShopeeProductUrl(identity.data) : null;
    return normalizedOffer;
  });
  return {status:"success",products:formatNormalizedProducts(offers),
    page:response.productOfferV2.pageInfo.page,hasNextPage:response.productOfferV2.pageInfo.hasNextPage};
}

function formatNormalizedProducts(offers: NormalizedAffiliateOffer[]): ProductResult[] {
  const scoringReleased = process.env.LUMINAR_AFFILIATE_OPPORTUNITY_SCORE_RELEASED === "true";
  const products = offers.map(normalizedOffer => {
    const sales = normalizedOffer.performance.reportedSales.value;
    const ratingStar = normalizedOffer.performance.rating.value;
    const opportunity = scoringReleased && normalizedOffer.source.channel === "official_api" ? scoreShopeeAffiliateOpportunity({
      sales,
      ratingStar,
      commissionRate: normalizedOffer.commission.rate.value,
      priceDiscountRate: normalizedOffer.pricing.discountRate.raw
    }) : null;

    return {
      itemId: normalizedOffer.product.externalId ?? "",
      productName: normalizedOffer.product.title ?? "",
      productLink: normalizedOffer.product.productUrl ?? "",
      offerLink: normalizedOffer.attribution.affiliateUrl ?? "",
      imageUrl: normalizedOffer.product.imageUrl ?? "",
      priceMin: normalizedOffer.pricing.min.raw ?? "",
      priceMax: normalizedOffer.pricing.max.raw ?? "",
      priceDiscountRate: normalizedOffer.pricing.discountRate.raw ?? "",
      sales,
      ratingStar,
      commissionRate: normalizedOffer.commission.rate.raw ?? "",
      commission: normalizedOffer.commission.perSale.raw ?? "",
      periodStartTime: normalizedOffer.offerPeriod.startRaw,
      periodEndTime: normalizedOffer.offerPeriod.endRaw,
      opportunityScore: opportunity?.score ?? null,
      opportunityScoreCoverage: opportunity?.coverage ?? 0,
      opportunityScoreConfidence: opportunity?.confidence ?? "insufficient",
      opportunityScoreReasons: opportunity?.reasons ?? [],
      normalizedOffer
    };
  });

  // The score has its own release gate while field semantics are being validated.
  if (scoringReleased) {
    products.sort((left, right) =>
      (right.opportunityScore ?? -1) - (left.opportunityScore ?? -1)
    );
  }

  return products;
}

let nextPreviewRequest = 0;

// Internal, read-only integration check. Never accept an environment or workspace from the browser.
export async function previewShopeeOffers(input: unknown): Promise<ShopeeGarimpoSearchResult> {
  const parsed = previewSearchSchema.safeParse(input);
  if (!parsed.success || (parsed.data.page ?? 1) > 50 || !(await canPreviewGarimpo())) {
    return { status: "error", message: "Consulta interna indisponível." };
  }
  // Per-instance debounce in addition to preview deployment access control.
  if (Date.now() < nextPreviewRequest) {
    return { status: "error", message: "Aguarde um instante antes da próxima busca." };
  }
  nextPreviewRequest = Date.now() + 1000;
  const page = parsed.data.page ?? 1;
  let pageSize = parsed.data.pageSize ?? 12;
  const query = () => searchShopeeAffiliateProducts({
    keyword: parsed.data.keyword, page, limit: pageSize
  });
  try {
    let response: Awaited<ReturnType<typeof searchShopeeAffiliateProducts>>;
    try {
      response = await query();
    } catch (error) {
      // The one-item diagnostic succeeded when larger queries returned 10000.
      // Only negotiate size on a fresh first page; changing size on later
      // pages would cause skipped/duplicate products. Never retry auth/limits.
      if (page !== 1 || parsed.data.pageSize !== undefined ||
          !(error instanceof ShopeeAffiliateApiError) ||
          error.stage !== "graphql" || String(error.code) !== "10000" || error.retryAfterPresent) throw error;
      pageSize = 1;
      nextPreviewRequest = Date.now() + 2000;
      await new Promise(resolve => setTimeout(resolve, 1000));
      nextPreviewRequest = Date.now() + 1000;
      response = await query();
    }
    if (response.productOfferV2.pageInfo.page !== page ||
        response.productOfferV2.pageInfo.limit !== pageSize ||
        response.productOfferV2.nodes.length > pageSize) {
      return { status: "error", message: "A Shopee retornou uma página diferente da solicitada. Reinicie a busca." };
    }
    const result = formatResults(response);
    if (result.status === "success") {
      result.previewPageSize = pageSize;
      result.hasNextPage = result.hasNextPage && result.page < 50;
      for (const product of result.products) {
        product.offerLink = "";
        product.normalizedOffer.attribution.affiliateUrl = null;
      }
    }
    return result;
  } catch (error) {
    const stage = error instanceof ShopeeAffiliateApiError ? error.stage : undefined;
    const fields = error instanceof ShopeeAffiliateApiError && error.invalidFields.length
      ? " (" + error.invalidFields.join(", ") + ")" : "";
    const code = error instanceof ShopeeAffiliateApiError && /^\d{3,6}$/.test(String(error.code))
      ? " (código " + error.code + ")" : "";
    const detail = stage === "schema" ? "Formato de oferta inesperado" + fields :
      stage === "timeout" ? "Tempo esgotado" :
      stage === "graphql" ? "A Shopee recusou a consulta" + code :
      stage === "http" ? "Erro HTTP do provedor" + code :
      stage === "network" ? "Falha de conexão" :
      stage === "quota" ? "Orçamento de consultas temporariamente indisponível" : "Falha ao consultar a Shopee";
    return { status: "error", message: detail + ". Tente novamente em instantes." };
  }
}

const favoritesUnavailable = "Os favoritos da conta ainda não estão liberados neste ambiente.";

export async function listShopeeFavorites(): Promise<FavoritesListResult> {
  if (!isAffiliateFavoritesLocalEnabled()) return { status: "error", message: favoritesUnavailable };
  const access = await authorizeAffiliateWorkspace();
  if (access.status !== "ready") return access;
  try {
    const { data, error } = await access.client.from("affiliate_favorites")
      .select("shop_id,item_id,created_at")
      .eq("workspace_id", access.workspaceId).eq("user_id", access.userId)
      .eq("marketplace_id", "shopee").order("created_at", { ascending: false })
      .order("shop_id").order("item_id").limit(21);
    const rows = favoriteRowsSchema.safeParse(data);
    if (error || !rows.success) return { status: "error", message: "Não foi possível carregar os favoritos." };
    return { status: "success", workspaceId: access.workspaceId, rows: rows.data };
  } catch {
    return { status: "error", message: "Não foi possível carregar os favoritos." };
  }
}

export async function setShopeeFavorite(input: unknown): Promise<FavoriteChangeResult> {
  if (!isAffiliateFavoritesLocalEnabled()) return { status: "error", message: favoritesUnavailable };
  const parsed = favoriteChangeSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Produto inválido." };
  const access = await authorizeAffiliateWorkspace();
  if (access.status !== "ready") return access;
  if (parsed.data.workspaceId !== access.workspaceId) {
    return { status: "error", message: "O workspace mudou. Atualize a página antes de continuar." };
  }
  try {
    const { data, error } = await access.client.rpc("set_shopee_affiliate_favorite", {
      p_workspace_id: access.workspaceId,
      p_shop_id: parsed.data.shopId, p_item_id: parsed.data.itemId, p_saved: parsed.data.saved
    });
    if (error || data !== parsed.data.saved) return {
      status: "error",
      message: error?.code === "22023" ? "O limite de 20 favoritos pode ter sido atingido. Atualize a lista." : "Não foi possível alterar o favorito."
    };
    return { status: "success", saved: data };
  } catch {
    return { status: "error", message: "Não foi possível alterar o favorito." };
  }
}

// The pilot uses the existing server-only key ONLY if its App ID matches the
// operator-attested official portal account. Not an enrollment or global fallback.
function verifiedPilotCredentials() {
  const appId = process.env.SHOPEE_AFFILIATE_APP_ID?.trim();
  const secret = process.env.SHOPEE_AFFILIATE_APP_SECRET?.trim();
  const expected = process.env.LUMINAR_SHOPEE_PILOT_APP_FINGERPRINT;
  if (!appId || !secret || !expected || !/^[a-f0-9]{64}$/.test(expected) ||
      createHash("sha256").update(appId, "utf8").digest("hex") !== expected) return null;
  return { appId, secret };
}

async function generateOwnerPilotLink(input: unknown): Promise<ShopeeLinkResult> {
  const parsed = shopeeLinkInputSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Identidade de produto inválida." };
  try {
    const access = await authorizeAffiliateWorkspace(true);
    if (access.status !== "ready" || access.workspaceId !== parsed.data.workspaceId) {
      return { status: "error", message: "Acesso restrito ao titular do piloto Shopee." };
    }
    const credentials = verifiedPilotCredentials();
    if (!credentials) return { status: "error", message: "A credencial existente não corresponde à conta Shopee validada. Nenhum link foi gerado." };
    const { data: allowed, error } = await access.client.rpc("consume_hub_action_rate_limit", {
      p_workspace_id: access.workspaceId, p_hub_key: "affiliate",
      p_action_key: "affiliate.shopee.link.generate", p_request_id: randomUUID()
    });
    if (error || allowed !== true) return { status: "error", message: "Limite de geração de links atingido ou indisponível. Tente novamente mais tarde." };
    const current = await authorizeAffiliateWorkspace(true);
    const latest = verifiedPilotCredentials();
    if (!(await canUseHostedShopeeOwnerPilot()) || current.status !== "ready" ||
        current.workspaceId !== access.workspaceId || current.userId !== access.userId ||
        !latest || latest.appId !== credentials.appId || latest.secret !== credentials.secret) {
      return { status: "error", message: "A autorização do piloto mudou. Nenhum link foi gerado." };
    }
    const response = await generateShopeeAffiliateShortLink(
      { shopId: parsed.data.shopId, itemId: parsed.data.itemId }, latest
    );
    return { status: "success", url: response.generateShortLink.shortLink };
  } catch {
    return { status: "error", message: "A Shopee não conseguiu gerar o link oficial. Tente novamente mais tarde." };
  }
}

export async function generateShopeeProductLink(input: unknown): Promise<ShopeeLinkResult> {
  if (await canUseHostedShopeeOwnerPilot()) return generateOwnerPilotLink(input);
  if (!isAffiliateLinksLocalEnabled()) return {status:"error",message:"Links individuais ainda não estão liberados neste ambiente."};
  return generateLegacyPersonalShopeeLink(input);
}
