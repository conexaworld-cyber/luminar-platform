import {
  searchShopeeAffiliateProducts,
  ShopeeAffiliateApiError
} from "@/lib/shopee-affiliate-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DIAGNOSTIC_CONFIRMATION = "RUN_SINGLE_READ_ONLY_SHOPEE_TEST";

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export async function POST(request: Request): Promise<Response> {
  // Vercel SSO protects non-custom domains; this endpoint is preview-only.
  if (process.env.VERCEL_ENV !== "preview") {
    return jsonResponse({ status: "not_found" }, 404);
  }

  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    return jsonResponse({ status: "invalid_request" }, 400);
  }

  const origin = request.headers.get("origin");
  if (!origin || origin !== requestOrigin) {
    return jsonResponse({ status: "forbidden" }, 403);
  }

  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  ) {
    return jsonResponse({ status: "unsupported_media_type" }, 415);
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse({ status: "invalid_request" }, 400);
  }

  if (rawBody.length > 256) {
    return jsonResponse({ status: "payload_too_large" }, 413);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ status: "invalid_json" }, 400);
  }

  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload) ||
    !("confirm" in payload) ||
    payload.confirm !== DIAGNOSTIC_CONFIRMATION
  ) {
    return jsonResponse({ status: "confirmation_required" }, 400);
  }

  const startedAt = Date.now();
  try {
    const result = await searchShopeeAffiliateProducts({
      keyword: "fone bluetooth",
      page: 1,
      limit: 1,
      listType: 0,
      sortType: 5
    });
    const sample = result.productOfferV2.nodes[0];

    return jsonResponse({
      status: "success",
      elapsedMs: Math.max(0, Date.now() - startedAt),
      returnedProductCount: result.productOfferV2.nodes.length,
      page: result.productOfferV2.pageInfo.page,
      hasNextPage: result.productOfferV2.pageInfo.hasNextPage,
      sampleFields: sample ? Object.keys(sample).sort() : []
    }, 200);
  } catch (error) {
    const providerCode =
      error instanceof ShopeeAffiliateApiError ? error.code ?? null : null;

    return jsonResponse({
      status: "error",
      elapsedMs: Math.max(0, Date.now() - startedAt),
      message: "A consulta de diagnóstico não foi concluída. Verifique a configuração e o acesso no Open API Explorer.",
      providerCode,
      providerMessage: error instanceof ShopeeAffiliateApiError
        ? error.message.slice(0, 240)
        : null
    }, 502);
  }
}
