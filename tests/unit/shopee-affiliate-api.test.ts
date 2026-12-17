import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import {
  generateShopeeAffiliateShortLink,
  searchShopeeAffiliateProducts,
  ShopeeAffiliateApiError
} from "@/lib/shopee-affiliate-api";

const originalAppId = process.env.SHOPEE_AFFILIATE_APP_ID;
const originalSecret = process.env.SHOPEE_AFFILIATE_APP_SECRET;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalAppId === undefined) delete process.env.SHOPEE_AFFILIATE_APP_ID;
  else process.env.SHOPEE_AFFILIATE_APP_ID = originalAppId;
  if (originalSecret === undefined) delete process.env.SHOPEE_AFFILIATE_APP_SECRET;
  else process.env.SHOPEE_AFFILIATE_APP_SECRET = originalSecret;
});

function configureCredentials() {
  process.env.SHOPEE_AFFILIATE_APP_ID = "test-app-id";
  process.env.SHOPEE_AFFILIATE_APP_SECRET = "test-secret";
}

describe("Shopee Affiliate API client", () => {
  it("fails closed when server credentials are missing", async () => {
    delete process.env.SHOPEE_AFFILIATE_APP_ID;
    delete process.env.SHOPEE_AFFILIATE_APP_SECRET;

    await expect(searchShopeeAffiliateProducts({ keyword: "fone" }))
      .rejects.toThrow("ainda não está configurada");
  });

  it("signs the exact JSON payload and requests product offers server-side", async () => {
    configureCredentials();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: {
        productOfferV2: {
          nodes: [],
          pageInfo: { page: 1, limit: 20, hasNextPage: false }
        }
      }
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const now = 1_800_000_000_000;
    vi.spyOn(Date, "now").mockReturnValue(now);

    await searchShopeeAffiliateProducts({ keyword: "  fone bluetooth  " });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const timestamp = String(Math.floor(now / 1000));
    const body = String(init.body);
    const expectedSignature = createHash("sha256")
      .update("test-app-id" + timestamp + body + "test-secret")
      .digest("hex");

    expect(url).toBe("https://open-api.affiliate.shopee.com.br/graphql");
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");
    expect(init.headers).toMatchObject({
      Authorization: `SHA256 Credential=test-app-id, Timestamp=${timestamp}, Signature=${expectedSignature}`
    });
    expect(JSON.parse(body).query).toContain("keyword: \"fone bluetooth\"");
    expect(body).not.toContain("test-secret");
  });

  it("validates search input before making a network request", async () => {
    configureCredentials();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchShopeeAffiliateProducts({ keyword: " " }))
      .rejects.toThrow("termo de busca");
    await expect(searchShopeeAffiliateProducts({ keyword: "fone", limit: 500 }))
      .rejects.toThrow("limite deve estar");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("only generates short links for Shopee HTTPS URLs", async () => {
    configureCredentials();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateShopeeAffiliateShortLink({
      originUrl: "https://example.com/item"
    })).rejects.toThrow("domínio oficial");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("generates a short link with bounded tracking identifiers", async () => {
    configureCredentials();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { generateShortLink: { shortLink: "https://s.shopee.com.br/example" } }
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await generateShopeeAffiliateShortLink({
      originUrl: "https://shopee.com.br/product.i.1.2",
      subIds: ["luminar", "garimpo"]
    });

    expect(result.generateShortLink.shortLink).toBe("https://s.shopee.com.br/example");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("surfaces GraphQL error codes without exposing credentials", async () => {
    configureCredentials();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      errors: [{ message: "Invalid Signature", extensions: { code: 10020 } }]
    }), { status: 200 })));

    try {
      await searchShopeeAffiliateProducts({ keyword: "fone" });
      throw new Error("Expected API request to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ShopeeAffiliateApiError);
      expect((error as ShopeeAffiliateApiError).code).toBe(10020);
      expect((error as Error).message).not.toContain("test-secret");
    }
  });
});
