import {
  searchShopeeAffiliateProducts,
  ShopeeAffiliateApiError
} from "@/lib/shopee-affiliate-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const messages = {
  configuration: "As credenciais da Shopee estão incompletas neste ambiente.",
  quota: "O orçamento de consultas do catálogo está indisponível ou atingido.",
  timeout: "A Shopee não respondeu dentro de 15 segundos.",
  network: "Não foi possível estabelecer conexão com a Shopee.",
  http: "A Shopee devolveu um erro HTTP.",
  json: "A resposta da Shopee não é um JSON válido.",
  graphql: "A Shopee retornou um erro GraphQL. Confira os campos e as permissões no Open API Explorer.",
  data: "A resposta GraphQL veio sem o campo data.",
  schema: "A resposta da Shopee não corresponde ao formato de produtos esperado."
} as const;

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
      error instanceof ShopeeAffiliateApiError &&
      typeof error.code === "number" && Number.isSafeInteger(error.code)
        ? error.code
        : null;

    return jsonResponse({
      status: "error",
      elapsedMs: Math.max(0, Date.now() - startedAt),
      message: error instanceof ShopeeAffiliateApiError && error.stage && Object.hasOwn(messages, error.stage)
        ? messages[error.stage] + (error.stage === "schema" && error.invalidFields?.length
          ? " Campos: " + error.invalidFields.join(", ") + "." : "")
        : "Não foi possível concluir o diagnóstico da Shopee.",
      providerCode
    }, 502);
  }
}
