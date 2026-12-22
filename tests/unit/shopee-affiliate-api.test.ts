import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  generateShopeeAffiliateShortLink,
  listFeaturedShopeeAffiliateProducts,
  searchShopeeAffiliateProducts,
  ShopeeAffiliateApiError
} from "@/lib/shopee-affiliate-api";

const validProduct = {
  itemId: 123,
  productName: "Fone Bluetooth",
  productLink: "https://shopee.com.br/product.i.1.123",
  offerLink: "https://shopee.com.br/product.i.1.123",
  imageUrl: "https://cf.shopee.com.br/file/image",
  priceMin: "49.90",
  priceMax: "59.90",
  priceDiscountRate: "20%",
  sales: 321,
  periodStartTime: 1_765_000_000,
  periodEndTime: 1_765_086_400,
  ratingStar: 4.8,
  commissionRate: "5%",
  sellerCommissionRate: "4%",
  shopeeCommissionRate: "1%",
  commission: "2.50",
  shopId: 456,
  shopName: "Loja teste",
  shopType: 1
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function configureCredentials() {
  vi.stubEnv("SHOPEE_AFFILIATE_APP_ID", "test-app-id");
  vi.stubEnv("SHOPEE_AFFILIATE_APP_SECRET", "test-secret");
}

function successfulResponse(product: Record<string, unknown> = validProduct) {
  return new Response(JSON.stringify({
    data: {
      productOfferV2: {
        nodes: [product],
        pageInfo: { page: 1, limit: 20, hasNextPage: false }
      }
    }
  }), { status: 200 });
}

describe("Shopee Affiliate API client", () => {
  it("fails closed when server credentials are missing", async () => {
    vi.stubEnv("SHOPEE_AFFILIATE_APP_ID", "");
    vi.stubEnv("SHOPEE_AFFILIATE_APP_SECRET", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchShopeeAffiliateProducts({ keyword: "fone" }))
      .rejects.toThrow("ainda não está configurada");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("signs the exact JSON payload and validates a successful product response", async () => {
    configureCredentials();
    const now = 1_765_432_100_000;
    vi.spyOn(Date, "now").mockReturnValue(now);
    const fetchMock = vi.fn().mockResolvedValue(successfulResponse());
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchShopeeAffiliateProducts({
      keyword: "  fone bluetooth  ",
      page: 1,
      limit: 20,
      sortType: 5
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = String(init.body);
    const timestamp = "1765432100";
    const expectedSignature = createHash("sha256")
      .update("test-app-id" + timestamp + body + "test-secret", "utf8")
      .digest("hex");

    expect(url).toBe("https://open-api.affiliate.shopee.com.br/graphql");
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");
    expect(init.headers).toMatchObject({
      "Accept": "application/json",
      Authorization:
        "SHA256 Credential=test-app-id, Timestamp=" +
        timestamp +
        ", Signature=" +
        expectedSignature
    });
    expect(JSON.parse(body).query).toContain('keyword: "fone bluetooth"');
    expect(JSON.parse(body).query).not.toContain("listType:");
    expect(JSON.parse(body).query).not.toContain("matchId:");
    expect(body).not.toContain("test-secret");
    expect(result.productOfferV2.nodes[0].itemId).toBe("123");
    expect(result.productOfferV2.nodes[0].sales).toBe(321);
  });

  it("rejects malformed search input before making a network request", async () => {
    configureCredentials();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchShopeeAffiliateProducts({ keyword: " " }))
      .rejects.toThrow("termo de busca");
    await expect(searchShopeeAffiliateProducts({ keyword: "fone", page: 0 }))
      .rejects.toThrow("Página de busca inválida");
    await expect(searchShopeeAffiliateProducts({ keyword: "fone", limit: 51 }))
      .rejects.toThrow("limite deve estar");
    await expect(searchShopeeAffiliateProducts({ keyword: "fone", sortType: 6 }))
      .rejects.toThrow("Ordenação de busca inválida");
    const incompatible = { keyword: "fone", listType: 0 };
    await expect(searchShopeeAffiliateProducts(incompatible)).rejects.toThrow("não aceita tipo de lista");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves large Int64 IDs given as strings but rejects precision-lost numbers", async () => {
    configureCredentials();
    const fetcher = vi.fn()
      .mockResolvedValueOnce(successfulResponse({...validProduct, itemId:"9223372036854775807", shopId:"12345678901234567"}))
      .mockResolvedValueOnce(successfulResponse({...validProduct, itemId:9007199254740992}))
      .mockResolvedValueOnce(successfulResponse({...validProduct, shopId:"9223372036854775808"}));
    vi.stubGlobal("fetch",fetcher);
    const result = await searchShopeeAffiliateProducts({keyword:"fone"});
    expect(result.productOfferV2.nodes[0]).toMatchObject({itemId:"9223372036854775807",shopId:"12345678901234567"});
    await expect(searchShopeeAffiliateProducts({keyword:"fone"})).rejects.toMatchObject({stage:"schema",invalidFields:["itemId"]});
    await expect(searchShopeeAffiliateProducts({keyword:"fone"})).rejects.toMatchObject({stage:"schema",invalidFields:["shopId"]});
  });

  it("rejects HTTP failures without exposing response bodies", async () => {
    configureCredentials();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("sensitive provider body", { status: 503 }))
    );

    await expect(searchShopeeAffiliateProducts({ keyword: "fone" }))
      .rejects.toMatchObject({ name: "ShopeeAffiliateApiError", code: 503 });
  });

  it("recovers from one temporary gateway failure", async () => {
    configureCredentials();
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(null, {status:502}))
      .mockResolvedValueOnce(successfulResponse());
    vi.stubGlobal("fetch", fetcher);
    const result = await searchShopeeAffiliateProducts({keyword:"fone"});
    expect(result.productOfferV2.nodes).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("leaves quota-controlled retry to the caller and preserves GraphQL Retry-After",async()=>{
    configureCredentials();
    const fetcher=vi.fn().mockResolvedValueOnce(new Response(null,{status:502}))
      .mockResolvedValueOnce(new Response(JSON.stringify({errors:[{message:"private",extensions:{code:10000}}]}),{headers:{"Retry-After":"60"}}));
    vi.stubGlobal("fetch",fetcher);
    await expect(searchShopeeAffiliateProducts({keyword:"fone"},false)).rejects.toMatchObject({code:502});
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(listFeaturedShopeeAffiliateProducts({page:2,limit:50},false)).rejects.toMatchObject({code:10000,retryAfterPresent:true});
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it.each([401,403,429,503])("does not replay refusals or Retry-After (%s)", async status => {
    configureCredentials();
    const fetcher = vi.fn().mockResolvedValue(new Response(null, {
      status, headers: status === 503 ? {"Retry-After":"60"} : {}
    }));
    vi.stubGlobal("fetch", fetcher);
    await expect(searchShopeeAffiliateProducts({keyword:"fone"})).rejects.toMatchObject({code:status});
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects non-JSON responses", async () => {
    configureCredentials();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("not-json", { status: 200 }))
    );

    await expect(searchShopeeAffiliateProducts({ keyword: "fone" }))
      .rejects.toThrow("JSON inválido");
  });

  it("normalizes connection and timeout failures", async () => {
    configureCredentials();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(
      Object.assign(new Error("aborted"), { name: "TimeoutError" })
    ));

    await expect(searchShopeeAffiliateProducts({ keyword: "fone" }))
      .rejects.toThrow("tempo limite");
  });

  it("preserves GraphQL error codes and bounds provider messages", async () => {
    configureCredentials();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({
        errors: [{ message: "X".repeat(500), extensions: { code: 10020 } }]
      }), { status: 200 }))
    );

    try {
      await searchShopeeAffiliateProducts({ keyword: "fone" });
      throw new Error("Expected GraphQL failure");
    } catch (error) {
      expect(error).toBeInstanceOf(ShopeeAffiliateApiError);
      expect((error as ShopeeAffiliateApiError).code).toBe(10020);
      expect((error as Error).message.length).toBeLessThanOrEqual(240);
    }
  });

  it("rejects data that does not match the runtime product contract", async () => {
    configureCredentials();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(successfulResponse({ ...validProduct, sales: "many" }))
    );

    await expect(searchShopeeAffiliateProducts({ keyword: "fone" }))
      .rejects.toThrow("não corresponde ao contrato");
  });

  it("preserves missing optional metrics without inventing zero values", async () => {
    configureCredentials();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(successfulResponse({
      ...validProduct, ratingStar: null, sales: null, shopType: null
    })));
    const result = await searchShopeeAffiliateProducts({ keyword: "cadeira de escritório" });
    expect(result.productOfferV2.nodes[0]).toMatchObject({ ratingStar: null, sales: null, shopType: null });
  });

  it("normalizes provider numeric and text scalar representations", async () => {
    configureCredentials();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(successfulResponse({
        ...validProduct,
        itemId: "123",
        sales: "321",
        ratingStar: "4.8"
      }))
    );

    const result = await searchShopeeAffiliateProducts({ keyword: "fone" });
    expect(result.productOfferV2.nodes[0].sales).toBe(321);
    expect(result.productOfferV2.nodes[0].ratingStar).toBe(4.8);
    expect(result.productOfferV2.nodes[0].itemId).toBe("123");
  });

  it("requires explicit individual credentials and a numeric product identity", async () => {
    configureCredentials();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const credentials = {appId:"individual-app",secret:"test-secret"};
    await expect(generateShopeeAffiliateShortLink({shopId:"../evil",itemId:"2"},credentials)).rejects.toThrow("Identidade");
    await expect(generateShopeeAffiliateShortLink({shopId:"1",itemId:"2"},{appId:"",secret:""})).rejects.toThrow("Credencial");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["","https://evil.example/abc","https://s.shopee.com.br/abc?ref=other"])("rejects unsafe link response %s", async shortLink => {
    vi.stubGlobal("fetch",vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data:{generateShortLink:{shortLink}}
    }),{status:200})));
    await expect(generateShopeeAffiliateShortLink({shopId:"1",itemId:"2"},{appId:"individual-app",secret:"test-secret"})).rejects.toThrow("não corresponde ao contrato");
  });

  it("does not replay the link mutation on temporary provider failures", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null,{status:503}));
    vi.stubGlobal("fetch",fetcher);
    await expect(generateShopeeAffiliateShortLink({shopId:"1",itemId:"2"},{appId:"individual-app",secret:"test-secret"})).rejects.toMatchObject({code:503});
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

it("preserves multiple numeric shop types and rejects invalid entries", async () => {
  configureCredentials();
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(successfulResponse({...validProduct, shopType:[1,"2"]}))
    .mockResolvedValueOnce(successfulResponse({...validProduct, shopType:["invalid"]})));
  const result = await searchShopeeAffiliateProducts({keyword:"fone"});
  expect(result.productOfferV2.nodes[0].shopType).toEqual([1,2]);
  await expect(searchShopeeAffiliateProducts({keyword:"fone"})).rejects.toMatchObject({
    stage:"schema", invalidFields:["shopType"]
  });
});

it("uses relevance by default and the official top-performing list without incompatible parameters", async()=>{
  configureCredentials();
  const fetcher=vi.fn<typeof fetch>().mockImplementation(()=>Promise.resolve(successfulResponse()));
  vi.stubGlobal("fetch",fetcher);
  await searchShopeeAffiliateProducts({keyword:"teclado",page:2,limit:50});
  await listFeaturedShopeeAffiliateProducts({page:2,limit:50});
  const [search,featured]=fetcher.mock.calls.map((call)=>JSON.parse(String(call[1]?.body)).query);
  expect(search).toContain('keyword: "teclado"');
  expect(search).toContain("sortType: 1");
  expect(search).not.toContain("listType:");
  expect(featured).toContain("listType: 2");
  expect(featured).toContain("limit: 50");
  expect(featured).toContain("page: 2");
  expect(featured).not.toContain("keyword:");
  expect(featured).not.toContain("sortType:");
  expect(featured).not.toContain("matchId:");
  expect(search).not.toContain("offerLink");
  expect(featured).not.toContain("offerLink");
});

it("keeps valid offers on a mixed page and never rounds invalid identifiers",async()=>{
  configureCredentials();
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue(new Response(JSON.stringify({data:{productOfferV2:{
    nodes:[{...validProduct,itemId:9007199254740992},validProduct,{...validProduct,itemId:456,sales:"invalid"}],
    pageInfo:{page:1,limit:50,hasNextPage:true}
  }}}),{status:200})));
  const result=await searchShopeeAffiliateProducts({keyword:"fone",limit:50});
  expect(result.productOfferV2.nodes.map(x=>x.itemId)).toEqual(["123"]);
  expect(result.productOfferV2.pageInfo.hasNextPage).toBe(true);
});
