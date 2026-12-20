import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  searchShopeeAffiliateProducts: vi.fn()
}));

vi.mock("@/lib/shopee-affiliate-api", () => ({
  searchShopeeAffiliateProducts: mocks.searchShopeeAffiliateProducts,
  ShopeeAffiliateApiError: class ShopeeAffiliateApiError extends Error {
    code?: number | string;
    constructor(message: string, code?: number | string) {
      super(message);
      this.code = code;
      this.name = "ShopeeAffiliateApiError";
    }
  }
}));

import { POST } from "@/app/api/internal/shopee-affiliate/diagnostic/route";

const origin = "https://luminar-preview.vercel.app";
const path = "/api/internal/shopee-affiliate/diagnostic";

function makeRequest(
  body: string,
  options: { origin?: string | null; contentType?: string } = {}
) {
  const headers = new Headers();
  if (options.origin !== null) headers.set("origin", options.origin ?? origin);
  headers.set("content-type", options.contentType ?? "application/json");

  return new Request(origin + path, {
    method: "POST",
    headers,
    body
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("preview-only Shopee Affiliate diagnostic", () => {
  it("is unavailable outside a Vercel preview deployment", async () => {
    vi.stubEnv("VERCEL_ENV", "production");

    const response = await POST(makeRequest(JSON.stringify({
      confirm: "RUN_SINGLE_READ_ONLY_SHOPEE_TEST"
    })));

    expect(response.status).toBe(404);
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("rejects cross-origin requests before calling the provider", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");

    const response = await POST(makeRequest(JSON.stringify({
      confirm: "RUN_SINGLE_READ_ONLY_SHOPEE_TEST"
    }), { origin: "https://attacker.example" }));

    expect(response.status).toBe(403);
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("requires an explicit confirmation token in a small JSON body", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");

    const invalid = await POST(makeRequest(JSON.stringify({ confirm: "yes" })));
    const oversized = await POST(makeRequest(JSON.stringify({
      confirm: "RUN_SINGLE_READ_ONLY_SHOPEE_TEST",
      extra: "x".repeat(400)
    })));

    expect(invalid.status).toBe(400);
    expect(oversized.status).toBe(413);
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("runs one read-only product query and returns sanitized metadata only", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    mocks.searchShopeeAffiliateProducts.mockResolvedValue({
      productOfferV2: {
        nodes: [{
          itemId: "secret-item-id",
          productName: "Produto que não deve ser retornado",
          offerLink: "https://shopee.com.br/sensitive-link"
        }],
        pageInfo: { page: 1, limit: 1, hasNextPage: false }
      }
    });

    const response = await POST(makeRequest(JSON.stringify({
      confirm: "RUN_SINGLE_READ_ONLY_SHOPEE_TEST"
    })));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      status: "success",
      returnedProductCount: 1,
      page: 1,
      hasNextPage: false,
      sampleFields: ["itemId", "offerLink", "productName"]
    });
    expect(JSON.stringify(body)).not.toContain("secret-item-id");
    expect(JSON.stringify(body)).not.toContain("Produto que não deve ser retornado");
    expect(JSON.stringify(body)).not.toContain("sensitive-link");
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledOnce();
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledWith({
      keyword: "fone bluetooth",
      page: 1,
      limit: 1,
      listType: 0,
      sortType: 5
    });
  });

  it("returns a sanitized provider error without leaking the raw message", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const ErrorClass = (await import("@/lib/shopee-affiliate-api")).ShopeeAffiliateApiError;
    mocks.searchShopeeAffiliateProducts.mockRejectedValue(
      new ErrorClass("secret app or token details", 10020)
    );

    const response = await POST(makeRequest(JSON.stringify({
      confirm: "RUN_SINGLE_READ_ONLY_SHOPEE_TEST"
    })));
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toMatchObject({ status: "error", providerCode: 10020 });
    expect(body).not.toHaveProperty("providerMessage");
    expect(JSON.stringify(body)).not.toContain("secret app or token details");
  });
  it("discards free-form provider codes", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const ErrorClass = (await import("@/lib/shopee-affiliate-api")).ShopeeAffiliateApiError;
    mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ErrorClass("private", "private-code"));
    const response = await POST(makeRequest(JSON.stringify({
      confirm: "RUN_SINGLE_READ_ONLY_SHOPEE_TEST"
    })));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      status: "error", elapsedMs: expect.any(Number),
      message: expect.any(String), providerCode: null
    });
  });
  it.each([["schema","formato"], ["graphql","GraphQL"], ["network","conexão"], ["timeout","15 segundos"]])(
    "reports %s without forwarding private data", async (stage, expected) => {
      vi.stubEnv("VERCEL_ENV", "preview");
      const ApiError = (await import("@/lib/shopee-affiliate-api")).ShopeeAffiliateApiError;
      mocks.searchShopeeAffiliateProducts.mockRejectedValue(Object.assign(new ApiError("private-test"), {stage}));
      const response = await POST(makeRequest(JSON.stringify({confirm:"RUN_SINGLE_READ_ONLY_SHOPEE_TEST"})));
      expect(response.status).toBe(502);
      const body = await response.json();
      expect(body.message).toContain(expected);
      expect(JSON.stringify(body)).not.toContain("private-test");
    }
  );
});
