import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  searchShopeeAffiliateProducts: vi.fn(),
  listFeaturedShopeeAffiliateProducts: vi.fn(),
  generateShopeeAffiliateShortLink: vi.fn(),
  createSupabaseServerClient: vi.fn(),
  createSupabaseAdminClient: vi.fn(),
  adminRpc: vi.fn(),
  isAuthFeatureEnabled: vi.fn(),
  isAffiliateFavoritesLocalEnabled: vi.fn(),
  isAffiliateLinksLocalEnabled: vi.fn(),
  getCurrentLegalDocuments: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  host: vi.fn(),
  cookieGet: vi.fn()
}));

vi.mock("@/lib/shopee-affiliate-api", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/shopee-affiliate-api")>(),
  searchShopeeAffiliateProducts: mocks.searchShopeeAffiliateProducts,
  listFeaturedShopeeAffiliateProducts: mocks.listFeaturedShopeeAffiliateProducts,
  generateShopeeAffiliateShortLink: mocks.generateShopeeAffiliateShortLink
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: mocks.createSupabaseAdminClient
}));

vi.mock("@/lib/supabase/config", () => ({
  isAuthFeatureEnabled: mocks.isAuthFeatureEnabled,
  isAffiliateFavoritesLocalEnabled: mocks.isAffiliateFavoritesLocalEnabled,
  isAffiliateLinksLocalEnabled: mocks.isAffiliateLinksLocalEnabled
}));

vi.mock("@/lib/legal/legal-documents", () => ({
  getCurrentLegalDocuments: mocks.getCurrentLegalDocuments
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => ({ get: mocks.host })),
  cookies: vi.fn(async () => ({ get: mocks.cookieGet }))
}));

import { ShopeeAffiliateApiError } from "@/lib/shopee-affiliate-api";
import { clearGarimpoPages } from "@/lib/affiliate/garimpo-page-cache";
afterEach(clearGarimpoPages);
import { previewShopeeOffers, searchShopeeGarimpo, listShopeeFavorites, setShopeeFavorite, generateShopeeProductLink } from "@/app/actions/shopee-garimpo";

const legalDocuments = [
  { id: "terms-v1", document_type: "terms_of_use" },
  { id: "privacy-v1", document_type: "privacy_notice" }
];

type Membership = {
  workspace_id: string;
  role: string;
  status: string;
};

type WorkspaceOptions = {
  userId?: string;
  workspaceId?: string;
  memberships?: Membership[];
  inactive?: boolean;
  suspended?: boolean;
  foreignPersonal?: boolean;
  selectedWorkspaceId?: string | null;
};

function prepareAuthorizedWorkspace(role: string, options: WorkspaceOptions = {}) {
  const userId = options.userId ?? "user-1";
  const workspaceId = options.workspaceId ?? "workspace-1";
  const user = { id: userId, email_confirmed_at: "2026-01-01T00:00:00.000Z" };
  const acceptances = [
    { user_id: userId, document_version_id: "terms-v1", action_type: "accepted_terms" },
    { user_id: userId, document_version_id: "privacy-v1", action_type: "acknowledged_privacy" }
  ];
  const memberships = (options.memberships ?? [
    { workspace_id: workspaceId, role, status: "active" }
  ]).map((membership) => ({ user_id: userId, ...membership }));

  mocks.isAuthFeatureEnabled.mockReturnValue(true);
  mocks.getCurrentLegalDocuments.mockResolvedValue(legalDocuments);
  mocks.getUser.mockResolvedValue({ data: { user }, error: null });
  mocks.cookieGet.mockImplementation((name: string) => {
    if (name !== "luminar_affiliate_workspace") return undefined;
    const selectedWorkspaceId = options.selectedWorkspaceId === undefined
      ? workspaceId
      : options.selectedWorkspaceId;
    return selectedWorkspaceId ? { value: selectedWorkspaceId } : undefined;
  });
  mocks.from.mockImplementation((table: string) => {
    const data = (table === "user_legal_acceptances" ? acceptances :
      table === "workspaces" ? [{id:workspaceId,created_by:options.foreignPersonal ? "another-user" : userId,workspace_type:"personal"}] :
      table === "workspace_hub_entitlements" ? (options.inactive ? [] : [{
        workspace_id: workspaceId, hub_key: "affiliate", status: options.suspended ? "suspended" : "active", plan_code: "test"
      }]) : memberships) as Array<Record<string, unknown>>;
    const filters: Array<{
      column: string;
      operator: "eq" | "in";
      value: unknown;
    }> = [];
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn((column: string, value: unknown) => {
        filters.push({ column, operator: "eq", value });
        return query;
      }),
      in: vi.fn((column: string, value: unknown[]) => {
        filters.push({ column, operator: "in", value });
        return query;
      }),
      then: (resolve: (value: unknown) => unknown) => {
        const filtered = data.filter((row) => filters.every((filter) => {
          if (filter.operator === "in") {
            return Array.isArray(filter.value) && filter.value.includes(row[filter.column]);
          }
          return row[filter.column] === filter.value;
        }));
        return Promise.resolve({ data: filtered, error: null }).then(resolve);
      }
    };
    return query;
  });
  mocks.createSupabaseAdminClient.mockReturnValue({ rpc: mocks.adminRpc });
  mocks.adminRpc.mockResolvedValue({ data: "captured", error: null });
  mocks.createSupabaseServerClient.mockResolvedValue({
    auth: { getUser: mocks.getUser },
    from: mocks.from,
    rpc: mocks.rpc
  });
}

describe("Shopee Garimpo release gate and authorization", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("blocks external and database calls until access controls are ready", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "");

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "A busca oficial será liberada após a validação final dos controles do hub Afiliado."
    });
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("blocks individual link generation at the hosted gate", async () => {
    mocks.isAffiliateLinksLocalEnabled.mockReturnValue(false);
    expect((await generateShopeeProductLink({})).status).toBe("error");
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("rejects malformed input before checking the release gate", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");

    const result = await searchShopeeGarimpo({ keyword: " " });

    expect(result).toEqual({ status: "error", message: "Informe um termo de busca válido." });
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("denies analyst before any rate-limit, credit, settlement, or provider call", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace("analyst");

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "Você não tem permissão para pesquisar neste workspace."
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it.each([
    ["membership ausente", []],
    ["membership suspensa", [{ workspace_id: "workspace-1", role: "member", status: "suspended" }]]
  ])("fails closed when %s", async (_description, memberships) => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace("member", { memberships });

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "Você não tem permissão para pesquisar neste workspace."
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("fails closed when the selected workspace does not match an active membership", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace("member", { selectedWorkspaceId: "workspace-2" });

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "Você não tem permissão para pesquisar neste workspace."
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it.each(["owner", "admin", "member"])("keeps %s authorized for the existing rate-limit flow", async (role) => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace(role);
    mocks.rpc.mockResolvedValue({ data: false, error: null });

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "Limite de buscas atingido. Aguarde antes de tentar novamente."
    });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith("consume_hub_action_rate_limit", expect.objectContaining({
      p_workspace_id: "workspace-1",
      p_hub_key: "affiliate",
      p_action_key: "affiliate.shopee.garimpo.search"
    }));
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("blocks inactive plans before any API call", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace("member", {inactive:true});
    expect((await searchShopeeGarimpo({keyword:"fone"})).status).toBe("error");
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("searches with no wallet or settlement credentials", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace("member");
    mocks.createSupabaseAdminClient.mockReturnValue(null);
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "consume_hub_action_rate_limit") return { data: true, error: null };
      return { data: null, error: { message: "Unexpected user RPC" } };
    });
    mocks.searchShopeeAffiliateProducts.mockResolvedValue({
      productOfferV2: {
        nodes: [{
          itemId: 123,
          productName: "Fone Bluetooth teste",
          productLink: "https://shopee.com.br/product.i.1.2",
          offerLink: "https://shopee.com.br/product.i.1.2",
          imageUrl: "https://cf.shopee.com.br/file/image",
          priceMin: "10",
          priceMax: "12",
          sales: 3,
          ratingStar: 4.8,
          commissionRate: "0.05",
          commission: "0.60",
          sellerCommissionRate: "4%",
          shopeeCommissionRate: "1%",
          shopId: "123",
          shopName: "Loja teste",
          shopType: 1,
          priceDiscountRate: "10%",
          periodStartTime: null,
          periodEndTime: null
        }],
        pageInfo: { page: 1, limit: 50, hasNextPage: false }
      }
    });

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toMatchObject({ status: "success", page: 1, hasNextPage: false });
    if (result.status !== "success") throw new Error("Expected successful search");
    expect(result.products[0]).toMatchObject({offerLink:"",productLink:"https://shopee.com.br/product/123/123"});
    expect(result.products[0].normalizedOffer.attribution.affiliateUrl).toBeNull();
    expect(result.products[0].normalizedOffer).toMatchObject({
      marketplaceId: "shopee",
      hub: "affiliate",
      source: { api: "affiliate", operation: "productOfferV2" },
      pricing: { currencyCode: "BRL" },
      commission: { currencyCode: "BRL",rate:{raw:"0.05",value:5} },
      performance: { ratingScaleMax: null, salesPeriod: null },
      competition: {
        affiliatePublisherCount: null,
        availability: "not_in_current_offer_query"
      }
    });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.createSupabaseAdminClient).not.toHaveBeenCalled();
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });


  it("keeps provider order and hides score data until the separate score gate is released", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace("member");
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "consume_hub_action_rate_limit") return { data: true, error: null };
      return { data: null, error: { message: "Unexpected user RPC" } };
    });
    mocks.searchShopeeAffiliateProducts.mockResolvedValue({
      productOfferV2: {
        nodes: [
          {
            itemId: 1, productName: "Fone Bluetooth Primeiro", productLink: "", offerLink: "",
            imageUrl: "", priceMin: "10", priceMax: "10", priceDiscountRate: "5",
            sales: 10, ratingStar: 3, commissionRate: "0.02", commission: "0.20",
            periodStartTime: null, periodEndTime: null
          },
          {
            itemId: 2, productName: "Fone Bluetooth Segundo", productLink: "", offerLink: "",
            imageUrl: "", priceMin: "20", priceMax: "20", priceDiscountRate: "40",
            sales: 900, ratingStar: 5, commissionRate: "0.15", commission: "3.00",
            periodStartTime: null, periodEndTime: null
          }
        ],
        pageInfo: { page: 1, limit: 50, hasNextPage: false }
      }
    });

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result.status).toBe("success");
    if (result.status !== "success") throw new Error("Expected successful search");
    expect(result.products.map((product) => product.productName)).toEqual(["Fone Bluetooth Primeiro", "Fone Bluetooth Segundo"]);
    expect(result.products.every((product) => product.opportunityScore === null)).toBe(true);
  });

  it("scores and sorts results only when the separate opportunity score gate is enabled", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    vi.stubEnv("LUMINAR_AFFILIATE_OPPORTUNITY_SCORE_RELEASED", "true");
    prepareAuthorizedWorkspace("member");
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "consume_hub_action_rate_limit") return { data: true, error: null };
      return { data: null, error: { message: "Unexpected user RPC" } };
    });
    mocks.searchShopeeAffiliateProducts.mockResolvedValue({
      productOfferV2: {
        nodes: [
          {
            itemId: 1, productName: "Fone Bluetooth oportunidade menor", productLink: "", offerLink: "",
            imageUrl: "", priceMin: "10", priceMax: "10", priceDiscountRate: "5",
            sales: 10, ratingStar: 3, commissionRate: "0.02", commission: "0.20",
            periodStartTime: null, periodEndTime: null
          },
          {
            itemId: 2, productName: "Fone Bluetooth oportunidade maior", productLink: "", offerLink: "",
            imageUrl: "", priceMin: "20", priceMax: "20", priceDiscountRate: "40",
            sales: 900, ratingStar: 5, commissionRate: "0.15", commission: "3.00",
            periodStartTime: null, periodEndTime: null
          }
        ],
        pageInfo: { page: 1, limit: 50, hasNextPage: false }
      }
    });

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result.status).toBe("success");
    if (result.status !== "success") throw new Error("Expected successful search");
    expect(result.products[0].productName).toBe("Fone Bluetooth oportunidade maior");
    expect(result.products[0].opportunityScore).toBeGreaterThan(
      result.products[1].opportunityScore ?? -1
    );
    expect(result.products[0].opportunityScoreReasons.length).toBeGreaterThan(0);
  });

  it("never touches credits when the provider fails", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace("member");
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "consume_hub_action_rate_limit") return { data: true, error: null };
      return { data: null, error: { message: "Unexpected user RPC" } };
    });
    mocks.searchShopeeAffiliateProducts.mockRejectedValue(new Error("provider unavailable"));

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toMatchObject({ status: "error" });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.createSupabaseAdminClient).not.toHaveBeenCalled();
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  describe("public catalog for ordinary registered accounts", () => {
    function releaseCatalog() {
      vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
      vi.stubEnv("LUMINAR_AFFILIATE_PUBLIC_CATALOG_RELEASED", "true");
      vi.stubEnv("LUMINAR_SHOPEE_OWNER_PILOT", "false");
    }
    it("admits a confirmed owner without an entitlement or wallet, using only its own search allowance", async () => {
      releaseCatalog();
      prepareAuthorizedWorkspace("owner", {inactive:true});
      mocks.isAffiliateLinksLocalEnabled.mockReturnValue(true);
      mocks.rpc.mockResolvedValue({data:true,error:null});
      mocks.searchShopeeAffiliateProducts.mockResolvedValue({productOfferV2:{nodes:[{
        itemId:123,shopId:456,productName:"Fone Bluetooth teste",
        productLink:"https://shopee.com.br/product/456/123",offerLink:"https://shopee.com.br/attributed",
        imageUrl:"",priceMin:"10",priceMax:"12",priceDiscountRate:"",sales:null,ratingStar:null,
        commissionRate:"0.05",commission:"0.60",periodStartTime:null,periodEndTime:null
      }],pageInfo:{page:1,limit:50,hasNextPage:false}}});
      const result=await searchShopeeGarimpo({keyword:"fone bluetooth"});
      expect(result.status).toBe("success");
      if(result.status!=="success") throw new Error("Expected success");
      expect(result.linkWorkspaceId).toBeUndefined();
      expect(result.products[0]).toMatchObject({offerLink:"",productLink:"https://shopee.com.br/product/456/123"});
      expect(result.products[0].normalizedOffer.attribution.affiliateUrl).toBeNull();
      expect(mocks.rpc).toHaveBeenCalledTimes(1);
      expect(mocks.rpc).toHaveBeenCalledWith("consume_hub_action_rate_limit",expect.objectContaining({
        p_workspace_id:"workspace-1",p_hub_key:"affiliate",p_action_key:"affiliate.shopee.garimpo.public_search"
      }));
      expect(mocks.createSupabaseAdminClient).not.toHaveBeenCalled();
      expect(mocks.generateShopeeAffiliateShortLink).not.toHaveBeenCalled();
    });
    function persistentPublic() {
      releaseCatalog();
      vi.stubEnv("VERCEL_ENV","production");
      vi.stubEnv("SHOPEE_AFFILIATE_APP_ID","synthetic-public");
      vi.stubEnv("LUMINAR_AFFILIATE_PUBLIC_CACHE_RELEASED","true");
      prepareAuthorizedWorkspace("owner",{inactive:true});
      mocks.isAffiliateLinksLocalEnabled.mockReturnValue(true);
      mocks.rpc.mockResolvedValue({data:true,error:null});
      const pages=new Map<string,unknown>();
      mocks.adminRpc.mockImplementation(async(name:string,args:{p_key:string,p_page?:unknown})=>{
        if(name==="luminar_put_garimpo_cache"){pages.set(args.p_key,args.p_page);return {data:true,error:null};}
        return {data:pages.get(args.p_key)??null,error:null};
      });
      const response={productOfferV2:{nodes:[{
        itemId:"501",shopId:"777",productName:"Teclado Gamer",productLink:"",offerLink:"https://s.shopee.com.br/synthetic-referral",
        imageUrl:"https://cf.shopee.com.br/file/image",shopName:"Loja",shopType:1,priceMin:"30",priceMax:"30",sales:20
      }],pageInfo:{page:1,limit:50,hasNextPage:true}}};
      mocks.searchShopeeAffiliateProducts.mockResolvedValue(response);
      mocks.listFeaturedShopeeAffiliateProducts.mockResolvedValue(response);
      return pages;
    }
    it("shares only the attribution-free featured catalog after independent auth and quota",async()=>{
      const pages=persistentPublic();
      const first=await searchShopeeGarimpo({featured:true});
      expect(first).toMatchObject({status:"success",products:[{offerLink:""}]});
      expect(first).not.toHaveProperty("linkWorkspaceId");
      expect(pages.size).toBe(2);
      expect([...pages.keys()].every(key=>/^[a-f0-9]{64}$/.test(key))).toBe(true);
      expect(JSON.stringify([...pages.values()])).not.toMatch(/synthetic-referral|workspace-1|user-1|linkWorkspaceId/);
      clearGarimpoPages();
      prepareAuthorizedWorkspace("owner",{inactive:true,userId:"user-2",workspaceId:"workspace-2"});
      mocks.adminRpc.mockImplementation(async(name:string,args:{p_key:string,p_page?:unknown})=>{
        if(name==="luminar_put_garimpo_cache"){pages.set(args.p_key,args.p_page);return {data:true,error:null};}
        return {data:pages.get(args.p_key)??null,error:null};
      });
      const repeat=await searchShopeeGarimpo({featured:true});
      expect(repeat).toEqual({...first,cacheStatus:"saved"});
      expect(repeat).not.toHaveProperty("linkWorkspaceId");
      expect(mocks.listFeaturedShopeeAffiliateProducts).toHaveBeenCalledTimes(1);
      expect(mocks.rpc).toHaveBeenCalledTimes(2);
      expect(mocks.rpc).toHaveBeenLastCalledWith("consume_hub_action_rate_limit",expect.objectContaining({p_workspace_id:"workspace-2"}));
      const reads=mocks.adminRpc.mock.calls.length;
      mocks.rpc.mockResolvedValueOnce({data:false,error:null});
      expect((await searchShopeeGarimpo({featured:true})).status).toBe("error");
      expect(mocks.adminRpc).toHaveBeenCalledTimes(reads);
    });
    it("persists keyword pages per account instead of revealing search activity",async()=>{
      const pages=persistentPublic();
      const input={keyword:"teclado"};
      const first=await searchShopeeGarimpo(input);
      expect(first.status).toBe("success");
      clearGarimpoPages();
      expect(await searchShopeeGarimpo(input)).toEqual({...first,cacheStatus:"saved"});
      expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(1);
      prepareAuthorizedWorkspace("owner",{inactive:true,userId:"user-2",workspaceId:"workspace-2"});
      mocks.adminRpc.mockImplementation(async(name:string,args:{p_key:string,p_page?:unknown})=>{
        if(name==="luminar_put_garimpo_cache"){pages.set(args.p_key,args.p_page);return {data:true,error:null};}
        return {data:pages.get(args.p_key)??null,error:null};
      });
      clearGarimpoPages();
      expect(await searchShopeeGarimpo(input)).toMatchObject({status:"success"});
      expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(2);
      expect(pages.size).toBe(4);
    });
    it("retains true observation time and uses stale public data only on transient failures",async()=>{
      persistentPublic();
      const input={keyword:"teclado"};
      const first=await searchShopeeGarimpo(input);
      expect(first.status).toBe("success");
      clearGarimpoPages();
      const now=Date.now();
      vi.spyOn(Date,"now").mockReturnValue(now+6*60_000);
      try{
        mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ShopeeAffiliateApiError("private",10000,"graphql"));
        expect(await searchShopeeGarimpo(input)).toEqual({...first,cacheStatus:"stale"});
        mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ShopeeAffiliateApiError("private",10030,"graphql"));
        expect((await searchShopeeGarimpo(input)).status).toBe("error");
        vi.mocked(Date.now).mockReturnValue(now+24*60*60_000);
        mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ShopeeAffiliateApiError("private",10000,"graphql"));
        expect((await searchShopeeGarimpo(input)).status).toBe("error");
      } finally {vi.mocked(Date.now).mockRestore();}
    });
    it.each([["LUMINAR_AFFILIATE_PUBLIC_CACHE_RELEASED","false"],["VERCEL_ENV","development"],["SHOPEE_AFFILIATE_APP_ID",""]])("does not use a durable public cache when %s is not enabled",async(key,value)=>{
      persistentPublic();
      vi.stubEnv(key,value);
      expect((await searchShopeeGarimpo({keyword:"teclado"})).status).toBe("success");
      expect(mocks.createSupabaseAdminClient).not.toHaveBeenCalled();
    });
    it("separates deployed environments and provider credentials even for shared featured pages",async()=>{
      const pages=persistentPublic();
      expect((await searchShopeeGarimpo({featured:true})).status).toBe("success");
      clearGarimpoPages();
      vi.stubEnv("VERCEL_ENV","preview");
      expect((await searchShopeeGarimpo({featured:true})).status).toBe("success");
      clearGarimpoPages();
      vi.stubEnv("SHOPEE_AFFILIATE_APP_ID","synthetic-different-app");
      expect((await searchShopeeGarimpo({featured:true})).status).toBe("success");
      expect(mocks.listFeaturedShopeeAffiliateProducts).toHaveBeenCalledTimes(3);
      expect(pages.size).toBe(6);
    });
    it("discards a late provider result after account switch without caching it",async()=>{
      const pages=persistentPublic();
      const provider=mocks.searchShopeeAffiliateProducts.getMockImplementation()!;
      mocks.searchShopeeAffiliateProducts.mockImplementationOnce(async(...args:unknown[])=>{
        const response=await provider(...args);
        prepareAuthorizedWorkspace("owner",{inactive:true,userId:"user-2",workspaceId:"workspace-2"});
        return response;
      });
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"error",message:expect.stringContaining("autorização")});
      expect(pages.size).toBe(0);
      expect(mocks.adminRpc.mock.calls.filter(([name])=>name==="luminar_put_garimpo_cache")).toHaveLength(0);
      // A new explicitly authorized request by account B is independent.
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"success"});
      expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(2);
    });
    it("does not disclose a durable cache hit after account switch during read",async()=>{
      const pages=persistentPublic();
      expect((await searchShopeeGarimpo({keyword:"teclado"})).status).toBe("success");
      clearGarimpoPages();
      mocks.adminRpc.mockImplementationOnce(async(_name:string,args:{p_key:string})=>{
        const data=pages.get(args.p_key);
        prepareAuthorizedWorkspace("owner",{inactive:true,userId:"user-2",workspaceId:"workspace-2"});
        return {data,error:null};
      });
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"error",message:expect.stringContaining("autorização")});
      expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(1);
    });
    it("fails closed when authentication infrastructure throws",async()=>{
      persistentPublic();
      mocks.createSupabaseServerClient.mockRejectedValueOnce(new Error("private diagnostics"));
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"error",message:expect.not.stringContaining("private diagnostics")});
      expect(mocks.rpc).not.toHaveBeenCalled();
      expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
    });
    it("fails closed when the quota service throws before cache or provider access",async()=>{
      persistentPublic();
      mocks.rpc.mockRejectedValueOnce(new Error("private diagnostics"));
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"error",message:expect.not.stringContaining("private diagnostics")});
      expect(mocks.adminRpc).not.toHaveBeenCalled();
      expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
    });
    it("does not dispatch a provider request after a cache miss with revoked consent",async()=>{
      persistentPublic();
      mocks.adminRpc.mockImplementationOnce(async()=>{
        mocks.getCurrentLegalDocuments.mockResolvedValue(null);
        return {data:null,error:null};
      });
      expect((await searchShopeeGarimpo({keyword:"teclado"})).status).toBe("error");
      expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
    });
    it("does not reattempt a transient provider failure after revocation",async()=>{
      persistentPublic();
      mocks.searchShopeeAffiliateProducts.mockImplementationOnce(async()=>{
        mocks.getCurrentLegalDocuments.mockResolvedValue(null);
        throw new ShopeeAffiliateApiError("private",10000,"graphql");
      });
      expect((await searchShopeeGarimpo({keyword:"teclado"})).status).toBe("error");
      expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(1);
      expect(mocks.rpc).toHaveBeenCalledTimes(1);
    });
    it("does not return a cached page when release scope closes during read",async()=>{
      const pages=persistentPublic();
      expect((await searchShopeeGarimpo({featured:true})).status).toBe("success");
      clearGarimpoPages();
      mocks.adminRpc.mockImplementationOnce(async(_name:string,args:{p_key:string})=>{
        vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED","false");
        return {data:pages.get(args.p_key),error:null};
      });
      expect((await searchShopeeGarimpo({featured:true})).status).toBe("error");
      expect(mocks.listFeaturedShopeeAffiliateProducts).toHaveBeenCalledTimes(1);
    });
    it("continues official search if the cache RPC fails",async()=>{
      persistentPublic();
      mocks.adminRpc.mockRejectedValue(new Error("cache offline"));
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"success",products:[{itemId:"501"}]});
      expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(1);
    });
    it("requires the independent official release flag", async()=>{
      releaseCatalog();
      vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED","false");
      expect((await searchShopeeGarimpo({keyword:"fone"})).status).toBe("error");
      expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    });
    it.each([
      ["member", {inactive:true}], ["owner",{foreignPersonal:true}], ["owner",{suspended:true}],
      ["owner",{selectedWorkspaceId:"workspace-2"}]
    ] as const)("denies unauthorized scope or suspended access (%s)",async(role,options)=>{
      releaseCatalog();
      prepareAuthorizedWorkspace(role,options);
      expect((await searchShopeeGarimpo({keyword:"fone"})).status).toBe("error");
      expect(mocks.rpc).not.toHaveBeenCalled();
      expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
    });
    it("denies missing legal consent",async()=>{
      releaseCatalog();
      prepareAuthorizedWorkspace("owner",{inactive:true});
      mocks.getCurrentLegalDocuments.mockResolvedValue(null);
      expect((await searchShopeeGarimpo({keyword:"fone"})).status).toBe("error");
      expect(mocks.rpc).not.toHaveBeenCalled();
      expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
    });
    it("denies an unconfirmed account",async()=>{
      releaseCatalog();
      prepareAuthorizedWorkspace("owner",{inactive:true});
      mocks.getUser.mockResolvedValue({data:{user:{id:"user-1",email_confirmed_at:null}},error:null});
      expect((await searchShopeeGarimpo({keyword:"fone"})).status).toBe("error");
      expect(mocks.rpc).not.toHaveBeenCalled();
      expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
    });
    it.each([{data:false,error:null},{data:null,error:{message:"missing policy"}}])("does not call the provider if quota is rejected",async(quota)=>{
      releaseCatalog();
      prepareAuthorizedWorkspace("owner",{inactive:true});
      mocks.rpc.mockResolvedValue(quota);
      expect((await searchShopeeGarimpo({keyword:"fone"})).status).toBe("error");
      expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
    });
    it("caps catalog browsing at page fifty",async()=>{
      releaseCatalog();
      prepareAuthorizedWorkspace("owner",{inactive:true});
      expect((await searchShopeeGarimpo({keyword:"fone",page:51})).status).toBe("error");
      expect(mocks.rpc).not.toHaveBeenCalled();
      expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
      mocks.rpc.mockResolvedValue({data:true,error:null});
      mocks.searchShopeeAffiliateProducts.mockResolvedValue({productOfferV2:{nodes:[],pageInfo:{page:50,limit:50,hasNextPage:true}}});
      expect(await searchShopeeGarimpo({keyword:"fone",page:50})).toMatchObject({status:"success",hasNextPage:false});
    });
  });

});

describe("internal Garimpo preview", () => {
  afterEach(() => {
    vi.useRealTimers();
    mocks.searchShopeeAffiliateProducts.mockReset();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  let clock = 2_000_000_000_000;
  function setup() {
    vi.useFakeTimers();
    clock += 60_000;
    vi.setSystemTime(clock);
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", "integration/shopee-workspaces");
    vi.stubEnv("VERCEL_BRANCH_URL", "test.vercel.app");
    vi.stubEnv("LUMINAR_GARIMPO_INTERNAL_PREVIEW", "true");
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "false");
    mocks.host.mockReturnValue("test.vercel.app");
  }

  it.each([
    ["VERCEL_ENV", "production"], ["VERCEL_GIT_COMMIT_REF", "main"],
    ["LUMINAR_GARIMPO_INTERNAL_PREVIEW", ""], ["LUMINAR_AFFILIATE_SEARCH_RELEASED", "true"],
    ["VERCEL_BRANCH_URL", "other.vercel.app"]
  ])("blocks preview when %s differs", async (key, value) => {
    setup();
    vi.stubEnv(key, value);
    expect((await previewShopeeOffers({keyword:"fone"})).status).toBe("error");
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("limits preview queries and excludes attributed links and workspace operations", async () => {
    setup();
    expect((await previewShopeeOffers({ keyword:"fone", page:51 })).status).toBe("error");
    mocks.searchShopeeAffiliateProducts.mockResolvedValue({
      productOfferV2: {
        nodes: [{itemId:1, productName:"Fone", productLink:"https://shopee.com.br/p", offerLink:"https://s.shopee.com.br/demo", imageUrl:"", priceMin:"12", priceMax:"12", shopType:[]}],
        pageInfo:{page:2, limit:12, hasNextPage:true}
      }
    });
    const result = await previewShopeeOffers({keyword:" fone ", page:2});
    expect(result).toMatchObject({status:"success", page:2, products:[{
      offerLink:"", normalizedOffer:{attribution:{affiliateUrl:null}}
    }]});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledWith({keyword:"fone",page:2,limit:12});
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  const providerPage = (page: number, limit: number) => ({
    productOfferV2: {nodes: [], pageInfo: {page, limit, hasNextPage: true}}
  });

  it("negotiates a one-item page once for GraphQL 10000 and preserves the size on next pages", async () => {
    setup();
    mocks.searchShopeeAffiliateProducts
      .mockRejectedValueOnce(new ShopeeAffiliateApiError("private detail", 10000, "graphql"))
      .mockResolvedValueOnce(providerPage(1, 1))
      .mockResolvedValueOnce(providerPage(2, 1));
    const pending = previewShopeeOffers({keyword: "fone", page: 1});
    await vi.advanceTimersByTimeAsync(1000);
    expect(await pending).toMatchObject({status:"success", page:1, previewPageSize:1});
    expect(mocks.searchShopeeAffiliateProducts.mock.calls).toEqual([
      [{keyword:"fone", page:1, limit:12}],
      [{keyword:"fone", page:1, limit:1}]
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await previewShopeeOffers({keyword:"fone", page:2, pageSize:1})).toMatchObject({
      status:"success", page:2, previewPageSize:1
    });
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenLastCalledWith({keyword:"fone",page:2,limit:1});
  });

  it.each([10020, 10030, 10035])("never retries provider refusal %s", async code => {
    setup();
    mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ShopeeAffiliateApiError("private detail", code, "graphql"));
    expect(await previewShopeeOffers({keyword:"fone"})).toMatchObject({status:"error"});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledOnce();
  });

  it("does not renegotiate a later page or an explicit page size", async () => {
    setup();
    mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ShopeeAffiliateApiError("private detail", "10000", "graphql"));
    expect(await previewShopeeOffers({keyword:"fone", page:2, pageSize:12})).toMatchObject({status:"error"});
    await vi.advanceTimersByTimeAsync(1000);
    expect(await previewShopeeOffers({keyword:"fone", page:1, pageSize:1})).toMatchObject({status:"error"});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(2);
  });

  it("rejects a page size outside the allowlist and a mismatched response", async () => {
    setup();
    expect(await previewShopeeOffers({keyword:"fone", pageSize:50})).toMatchObject({status:"error"});
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
    mocks.searchShopeeAffiliateProducts.mockResolvedValue(providerPage(1, 12));
    expect(await previewShopeeOffers({keyword:"fone", page:1, pageSize:1})).toMatchObject({status:"error"});
  });
});

describe("local-only favorites actions", () => {
  const ws = "f2000000-0000-4000-8000-000000000001";
  const other = "f2000000-0000-4000-8000-000000000002";
  const input = {workspaceId:ws,shopId:"777",itemId:"501",saved:true};
  afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); });
  it("does not contact Supabase or the provider while local gate is closed", async () => {
    mocks.isAffiliateFavoritesLocalEnabled.mockReturnValue(false);
    expect(await listShopeeFavorites()).toMatchObject({status:"error"});
    expect(await setShopeeFavorite(input)).toMatchObject({status:"error"});
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });
  it("rejects stale workspace and sends only verified identity to the checked RPC", async () => {
    mocks.isAffiliateFavoritesLocalEnabled.mockReturnValue(true);
    prepareAuthorizedWorkspace("owner",{selectedWorkspaceId:ws,memberships:[{workspace_id:ws,role:"owner",status:"active"}]});
    // Existing fixture assumes workspace-1 for entitlements; use a matching row.
    const original=mocks.from.getMockImplementation()!;
    mocks.from.mockImplementation((table:string)=>{
      if(table!=="workspace_hub_entitlements") return original(table);
      const q={select:vi.fn(()=>q),eq:vi.fn(()=>q),then:(resolve:(x:unknown)=>unknown)=>Promise.resolve({data:[{plan_code:"test"}],error:null}).then(resolve)};
      return q;
    });
    mocks.rpc.mockResolvedValue({data:true,error:null});
    expect(await setShopeeFavorite({...input,workspaceId:other})).toMatchObject({status:"error"});
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(await setShopeeFavorite(input)).toEqual({status:"success",saved:true});
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("set_shopee_affiliate_favorite",{
      p_workspace_id:ws,p_shop_id:"777",p_item_id:"501",p_saved:true
    });
    expect(mocks.createSupabaseAdminClient).not.toHaveBeenCalled();
  });
});

describe("single-owner hosted Shopee pilot", () => {
  const ws = "f2000000-0000-4000-8000-000000000001";
  const input = {workspaceId:ws,shopId:"777",itemId:"501"};
  function setup(role = "owner", plan = "pilot-shopee-owner") {
    const env = {
      VERCEL_ENV:"preview", VERCEL_GIT_COMMIT_REF:"integration/shopee-workspaces",
      VERCEL_BRANCH_URL:"test.vercel.app", NEXT_PUBLIC_SITE_URL:"https://test.vercel.app",
      LUMINAR_SHOPEE_OWNER_PILOT:"true", LUMINAR_AUTH_PILOT_EMAIL:"pilot@example.invalid",
      LUMINAR_SHOPEE_PILOT_WORKSPACE_ID:ws, LUMINAR_AFFILIATE_SEARCH_RELEASED:"false",
      LUMINAR_GARIMPO_INTERNAL_PREVIEW:"true", SHOPEE_AFFILIATE_APP_ID:"synthetic",
      SHOPEE_AFFILIATE_APP_SECRET:"synthetic-test-secret",
      LUMINAR_SHOPEE_PILOT_APP_FINGERPRINT:createHash("sha256").update("synthetic").digest("hex")
    };
    for (const [key,value] of Object.entries(env)) vi.stubEnv(key,value);
    mocks.host.mockReturnValue("test.vercel.app");
    mocks.isAffiliateLinksLocalEnabled.mockReturnValue(false);
    prepareAuthorizedWorkspace(role,{selectedWorkspaceId:ws,memberships:[{workspace_id:ws,role,status:"active"}]});
    mocks.getUser.mockResolvedValue({data:{user:{id:"user-1",email:"pilot@example.invalid",email_confirmed_at:"2026-01-01T00:00:00.000Z"}},error:null});
    const original = mocks.from.getMockImplementation()!;
    mocks.from.mockImplementation((table:string)=>{
      if(table==="workspaces") {
        const q={select:vi.fn(()=>q),eq:vi.fn(()=>q),maybeSingle:vi.fn(async()=>({data:{id:ws},error:null}))};
        return q;
      }
      if(table==="workspace_hub_entitlements") {
        const q={select:vi.fn(()=>q),eq:vi.fn(()=>q),then:(resolve:(x:unknown)=>unknown)=>Promise.resolve({data:[{plan_code:plan,ends_at:"2099-01-01T00:00:00Z"}],error:null}).then(resolve)};
        return q;
      }
      return original(table);
    });
    mocks.rpc.mockResolvedValue({data:true,error:null});
    mocks.generateShopeeAffiliateShortLink.mockResolvedValue({generateShortLink:{shortLink:"https://s.shopee.com.br/test123"}});
    mocks.searchShopeeAffiliateProducts.mockResolvedValue({productOfferV2:{nodes:[],pageInfo:{page:1,limit:50,hasNextPage:true}}});
    mocks.listFeaturedShopeeAffiliateProducts.mockResolvedValue({productOfferV2:{nodes:[],pageInfo:{page:1,limit:50,hasNextPage:true}}});
  }
  afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks();});
  it("uses authenticated quota and never the former unauthenticated preview path", async()=>{
    setup();
    expect(await previewShopeeOffers({keyword:"fone"})).toMatchObject({status:"error"});
    expect(await searchShopeeGarimpo({keyword:"fone"})).toMatchObject({status:"success",linkWorkspaceId:ws});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledExactlyOnceWith({keyword:"fone",page:1,limit:50},false);
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("consume_hub_action_rate_limit",expect.objectContaining({p_action_key:"affiliate.shopee.garimpo.search",p_workspace_id:ws}));
  });
  it("reuses an authorized fresh page without a second provider query or bypassing quota",async()=>{
    setup();
    const nodes = [{itemId:"1",shopId:"777",productName:"Teclado Gamer",productLink:"",offerLink:"https://s.shopee.com.br/test123",imageUrl:"",shopName:"Loja",priceMin:"30",priceMax:"30",sales:20}];
    mocks.searchShopeeAffiliateProducts.mockResolvedValue({productOfferV2:{nodes,pageInfo:{page:1,limit:50,hasNextPage:true}}});
    const first = await searchShopeeGarimpo({keyword:"teclado"});
    const repeat = await searchShopeeGarimpo({keyword:"teclado"});
    expect(first).toMatchObject({status:"success",products:[{offerLink:""}]});
    expect(repeat).toEqual({...first,cacheStatus:"saved"});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    mocks.rpc.mockResolvedValueOnce({data:false,error:null});
    expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"error"});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(1);
  });
  it("reuses durable pages across instances and serves stale data only during transient failures", async()=>{
    setup();
    const pages = new Map<string, unknown>();
    mocks.adminRpc.mockImplementation(async (name:string, args:{p_key:string,p_page?:unknown})=>{
      if(name==="luminar_put_garimpo_cache") { pages.set(args.p_key,args.p_page); return {data:true,error:null}; }
      return {data:pages.get(args.p_key) ?? null,error:null};
    });
    mocks.searchShopeeAffiliateProducts.mockResolvedValueOnce({productOfferV2:{
      nodes:[{itemId:"501",shopId:"777",productName:"Teclado Gamer",productLink:"",offerLink:"https://s.shopee.com.br/test123",
        imageUrl:"https://cf.shopee.com.br/file/image",shopName:"Loja",shopType:1,priceMin:"30",priceMax:"30",sales:20}],
      pageInfo:{page:1,limit:50,hasNextPage:true}
    }});
    const first = await searchShopeeGarimpo({keyword:"teclado"});
    expect(first.status).toBe("success");
    expect(pages.size).toBe(2);
    expect([...pages.keys()].every(key=>/^[a-f0-9]{64}$/.test(key))).toBe(true);
    expect(JSON.stringify([...pages.values()])).not.toContain("test123");
    expect(JSON.stringify([...pages.values()])).not.toContain("linkWorkspaceId");
    clearGarimpoPages();
    expect(await searchShopeeGarimpo({keyword:"teclado"})).toEqual({...first,cacheStatus:"saved"});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(1);
    const now = Date.now();
    vi.spyOn(Date,"now").mockReturnValue(now + 6*60_000);
    try {
      mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ShopeeAffiliateApiError("private",10000,"graphql"));
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toEqual({...first,cacheStatus:"stale"});
      expect(await searchShopeeGarimpo({keyword:"ventilador"})).toMatchObject({status:"error"});
      mocks.rpc.mockResolvedValueOnce({data:false,error:null});
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"error"});
      mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ShopeeAffiliateApiError("private",10030,"graphql"));
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"error"});
      vi.mocked(Date.now).mockReturnValue(now+24*60*60_000);
      mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ShopeeAffiliateApiError("private",10000,"graphql"));
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"error"});
    } finally { vi.mocked(Date.now).mockRestore(); }
  });
  it("prefers the exact stale page on transient failure but not on provider refusal",async()=>{
    setup();
    const pages=new Map<string,unknown>();
    mocks.adminRpc.mockImplementation(async (name:string,args:{p_key:string,p_page?:unknown})=>{
      if(name==="luminar_put_garimpo_cache"){pages.set(args.p_key,args.p_page);return {data:true,error:null};}
      return {data:pages.get(args.p_key)??null,error:null};
    });
    mocks.searchShopeeAffiliateProducts.mockResolvedValueOnce({productOfferV2:{
      nodes:[{itemId:"501",shopId:"777",productName:"Teclado Gamer",productLink:"",imageUrl:"https://cf.shopee.com.br/file/image",shopName:"Loja",shopType:1,priceMin:"30",priceMax:"30",sales:20}],
      pageInfo:{page:2,limit:50,hasNextPage:true}
    }});
    const input={keyword:"teclado",page:2,pageSize:50,searchSort:2};
    const first=await searchShopeeGarimpo(input);
    expect(first).toMatchObject({status:"success",page:2,searchSort:2});
    clearGarimpoPages();
    const now=Date.now();
    vi.spyOn(Date,"now").mockReturnValue(now+6*60_000);
    try{
      mocks.searchShopeeAffiliateProducts.mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql"))
        .mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10030,"graphql"));
      expect(await searchShopeeGarimpo(input)).toEqual({...first,cacheStatus:"stale"});
      expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(2);
      expect(mocks.rpc).toHaveBeenCalledTimes(2);
      expect(await searchShopeeGarimpo(input)).toMatchObject({status:"error"});
      expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(3);
    } finally {vi.mocked(Date.now).mockRestore();}
  });
  it.each([{page:3},{pageSize:50},{searchSort:1}])("rejects a mismatched persistent page contract %j",async override=>{
    setup();
    const pages=new Map<string,Record<string,unknown>>();
    mocks.adminRpc.mockImplementation(async(name:string,args:{p_key:string,p_page?:Record<string,unknown>})=>{
      if(name==="luminar_put_garimpo_cache" && args.p_page){pages.set(args.p_key,args.p_page);return {data:true,error:null};}
      return {data:pages.get(args.p_key)??null,error:null};
    });
    const response={productOfferV2:{
      nodes:[{itemId:"501",shopId:"777",productName:"Teclado Gamer",productLink:"",imageUrl:"https://cf.shopee.com.br/file/image",shopName:"Loja",shopType:1,priceMin:"30",priceMax:"30",sales:20}],
      pageInfo:{page:2,limit:10,hasNextPage:true}
    }};
    const input={keyword:"teclado",page:2,pageSize:10,searchSort:2};
    mocks.searchShopeeAffiliateProducts.mockResolvedValue(response);
    const first=await searchShopeeGarimpo(input);
    expect(first).toMatchObject({status:"success",page:2,pageSize:10,searchSort:2});
    expect(pages.size).toBe(1);
    for(const [key,value] of pages) pages.set(key,{...value,...override});
    clearGarimpoPages();
    expect(await searchShopeeGarimpo(input)).toMatchObject({status:"success",page:2,pageSize:10,searchSort:2});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(2);
  });
  it("reuses a negotiated initial page across instances without changing subsequent page size or sort",async()=>{
    setup();
    const pages=new Map<string,unknown>();
    mocks.adminRpc.mockImplementation(async(name:string,args:{p_key:string,p_page?:unknown})=>{
      if(name==="luminar_put_garimpo_cache"){pages.set(args.p_key,args.p_page);return {data:true,error:null};}
      return {data:pages.get(args.p_key)??null,error:null};
    });
    const nodes=[{itemId:"501",shopId:"777",productName:"Teclado Gamer",productLink:"",imageUrl:"https://cf.shopee.com.br/file/image",shopName:"Loja",shopType:1,priceMin:"30",priceMax:"30",sales:20}];
    mocks.searchShopeeAffiliateProducts.mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql"))
      .mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql"))
      .mockResolvedValueOnce({productOfferV2:{nodes,pageInfo:{page:1,limit:10,hasNextPage:true}}})
      .mockResolvedValueOnce({productOfferV2:{nodes,pageInfo:{page:2,limit:10,hasNextPage:false}}});
    const first=await searchShopeeGarimpo({keyword:"teclado"});
    expect(first).toMatchObject({status:"success",page:1,pageSize:10,searchSort:2});
    clearGarimpoPages();
    expect(await searchShopeeGarimpo({keyword:"teclado"})).toEqual({...first,cacheStatus:"saved"});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(3);
    expect(await searchShopeeGarimpo({keyword:"teclado",page:2,pageSize:10,searchSort:2})).toMatchObject({status:"success",page:2,pageSize:10,searchSort:2});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenLastCalledWith({keyword:"teclado",page:2,limit:10,sortType:2},false);
  });
  it("allows one separately authorized secondary lookup only after transient initial search failure", async()=>{
    setup();
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_APPROVED","true");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_APPROVED_HOST","catalog.example.com");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_URL","https://catalog.example.com/search");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_KEY","secondary-key");
    const fetch=vi.fn(async(_url:URL, _init:RequestInit)=>{ void _url; void _init; return new Response(JSON.stringify({page:1,products:[{shopId:"777",itemId:"501",title:"Caixa de som Bluetooth",shopName:"Loja",priceMin:100,priceMax:100,currency:"BRL"}]})); });
    vi.stubGlobal("fetch",fetch);
    try {
      mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ShopeeAffiliateApiError("private",10000,"graphql"));
      const result=await searchShopeeGarimpo({keyword:"caixa de som"});
      expect(result).toMatchObject({status:"success",page:1,pageSize:10,hasNextPage:false,products:[{offerLink:"",normalizedOffer:{source:{channel:"approved_partner_api"}}}]});
      expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({keyword:"caixa de som",page:1,limit:10});
      expect(result).not.toHaveProperty("linkWorkspaceId");
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(mocks.rpc).toHaveBeenCalledTimes(4);
      expect(await searchShopeeGarimpo({keyword:"caixa de som",page:2,pageSize:50})).toMatchObject({status:"error"});
      mocks.searchShopeeAffiliateProducts.mockRejectedValue(new ShopeeAffiliateApiError("private",10030,"graphql"));
      expect(await searchShopeeGarimpo({keyword:"caixa de som"})).toMatchObject({status:"error"});
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });
  it("supplements a short official page once, preserves official metadata, and never caches partner data",async()=>{
    setup();
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_APPROVED","true");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_APPROVED_HOST","catalog.example.com");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_URL","https://catalog.example.com/search");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_KEY","secondary-key");
    const official={itemId:"501",shopId:"777",productName:"Teclado oficial",productLink:"",imageUrl:"",shopName:"Loja",shopType:1,priceMin:"30",priceMax:"30",sales:20};
    const duplicate={shopId:"777",itemId:"501",title:"Teclado duplicado",shopName:"Loja",priceMin:10,priceMax:10,currency:"BRL"};
    const extra={...duplicate,itemId:"502",title:"Teclado novo"};
    const fetch=vi.fn(async()=>new Response(JSON.stringify({page:1,products:[duplicate,extra,extra]})));
    vi.stubGlobal("fetch",fetch);
    try {
      mocks.searchShopeeAffiliateProducts.mockResolvedValue({productOfferV2:{nodes:[official],pageInfo:{page:1,limit:50,hasNextPage:true}}});
      const mixed=await searchShopeeGarimpo({keyword:"teclado"});
      expect(mixed).toMatchObject({status:"success",hasNextPage:true,products:[
        {itemId:"501",productName:"Teclado oficial",normalizedOffer:{source:{channel:"official_api"}}},
        {itemId:"502",productName:"Teclado novo",normalizedOffer:{source:{channel:"approved_partner_api"}}}
      ]});
      expect(fetch).toHaveBeenCalledOnce();
      expect(mocks.rpc).toHaveBeenCalledTimes(2);
      expect(JSON.stringify(mocks.adminRpc.mock.calls)).not.toContain("Teclado novo");
      // Reuse official cache; a failed secondary never replaces a good result.
      fetch.mockRejectedValueOnce(new Error("partner offline"));
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"success",cacheStatus:"saved",products:[{itemId:"501"}]});
      expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledOnce();
      mocks.searchShopeeAffiliateProducts.mockResolvedValue({productOfferV2:{nodes:[official],pageInfo:{page:2,limit:50,hasNextPage:true}}});
      expect(await searchShopeeGarimpo({keyword:"teclado",page:2,pageSize:50})).toMatchObject({status:"success",page:2});
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {vi.unstubAllGlobals();}
  });
  it("uses separately quota-checked active campaigns only after an empty Lomadee catalog",async()=>{
    setup();
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_APPROVED","true");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_PROVIDER","lomadee");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_KEY","secondary-key");
    const org="f2000000-0000-4000-8000-000000000001";
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_ORGANIZATION_ID",org);
    const official={itemId:"501",shopId:"777",productName:"Teclado oficial",productLink:"",imageUrl:"",shopName:"Loja",shopType:1,priceMin:"30",priceMax:"30",sales:20};
    const campaign={organizationId:org,status:"onTime",type:"Offer",offerType:"Url",name:"Teclado mecânico",url:"https://shopee.com.br/product/777/501",period:null};
    const fetch=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({data:[]})))
      .mockResolvedValueOnce(new Response(JSON.stringify({data:[campaign,{...campaign,url:"https://shopee.com.br/product/777/502"}]})));
    vi.stubGlobal("fetch",fetch);
    try {
      mocks.searchShopeeAffiliateProducts.mockResolvedValue({productOfferV2:{nodes:[official],pageInfo:{page:1,limit:50,hasNextPage:true}}});
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"success",hasNextPage:true,products:[
        {itemId:"501",productName:"Teclado oficial",normalizedOffer:{source:{channel:"official_api"}}},
        {itemId:"502",normalizedOffer:{source:{operation:"lomadeeCampaignOffer"},pricing:{min:{value:null}}}}
      ]});
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(mocks.rpc).toHaveBeenCalledTimes(3);
      expect(JSON.stringify(mocks.adminRpc.mock.calls)).not.toContain("Teclado mecânico");
      fetch.mockResolvedValueOnce(new Response("",{status:403}));
      expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"success",products:[{itemId:"501"}]});
      expect(fetch).toHaveBeenCalledTimes(3);
    } finally {vi.unstubAllGlobals();}
  });
  it("retries a temporary primary transport failure once with quota and preserves the result",async()=>{
    setup();
    mocks.searchShopeeAffiliateProducts.mockRejectedValueOnce(new ShopeeAffiliateApiError("private",503,"http"))
      .mockResolvedValueOnce({productOfferV2:{nodes:[],pageInfo:{page:1,limit:50,hasNextPage:false}}});
    expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"success"});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(2);
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
  });
  it("loads a full featured page with quota, no keyword or global referral link", async()=>{
    setup();
    const nodes = Array.from({length:50},(_,i)=>({itemId:String(i+1),shopId:"777",productName:"Oferta " + i,productLink:"",offerLink:"https://s.shopee.com.br/test123",imageUrl:"",shopName:"Loja",priceMin:"30",priceMax:"30",sales:20}));
    mocks.listFeaturedShopeeAffiliateProducts.mockResolvedValue({productOfferV2:{nodes,pageInfo:{page:1,limit:50,hasNextPage:true}}});
    const result = await searchShopeeGarimpo({featured:true,page:1});
    expect(result).toMatchObject({status:"success",page:1,pageSize:50,hasNextPage:true,linkWorkspaceId:ws});
    if(result.status!=="success") throw new Error("Expected page");
    expect(result.products).toHaveLength(50);
    expect(result.products.every(x=>x.offerLink==="")).toBe(true);
    expect(mocks.listFeaturedShopeeAffiliateProducts).toHaveBeenCalledExactlyOnceWith({page:1,limit:50},false);
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
  it("keeps featured feed closed to other roles",async()=>{
    setup("member");
    expect(await searchShopeeGarimpo({featured:true})).toMatchObject({status:"error"});
    expect(mocks.listFeaturedShopeeAffiliateProducts).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("negotiates 10 only on an initial 10000 and preserves page size with independent quotas",async()=>{
    setup();
    mocks.searchShopeeAffiliateProducts.mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql"))
      .mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql"))
      .mockResolvedValueOnce({productOfferV2:{nodes:[],pageInfo:{page:1,limit:10,hasNextPage:true}}})
      .mockResolvedValueOnce({productOfferV2:{nodes:[],pageInfo:{page:2,limit:10,hasNextPage:true}}});
    expect(await searchShopeeGarimpo({keyword:"ventilador"})).toMatchObject({status:"success",pageSize:10,searchSort:2,hasNextPage:true});
    expect(await searchShopeeGarimpo({keyword:"ventilador",page:2,pageSize:10,searchSort:2})).toMatchObject({status:"success",page:2,pageSize:10});
    expect(mocks.searchShopeeAffiliateProducts.mock.calls).toEqual([
      [{keyword:"ventilador",page:1,limit:50},false], [{keyword:"ventilador",page:1,limit:50,sortType:2},false], [{keyword:"ventilador",page:1,limit:10,sortType:2},false], [{keyword:"ventilador",page:2,limit:10,sortType:2},false]
    ]);
    expect(mocks.rpc).toHaveBeenCalledTimes(4);
  });
  it("uses sales fallback at 50 and preserves order on the next page",async()=>{
    setup();
    mocks.searchShopeeAffiliateProducts.mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql"))
      .mockResolvedValueOnce({productOfferV2:{nodes:[],pageInfo:{page:1,limit:50,hasNextPage:true}}})
      .mockResolvedValueOnce({productOfferV2:{nodes:[],pageInfo:{page:2,limit:50,hasNextPage:true}}});
    expect(await searchShopeeGarimpo({keyword:"caixa de som"})).toMatchObject({status:"success",pageSize:50,searchSort:2});
    expect(await searchShopeeGarimpo({keyword:"caixa de som",page:2,pageSize:50,searchSort:2})).toMatchObject({status:"success",page:2,searchSort:2});
    expect(mocks.searchShopeeAffiliateProducts.mock.calls).toEqual([
      [{keyword:"caixa de som",page:1,limit:50},false], [{keyword:"caixa de som",page:1,limit:50,sortType:2},false], [{keyword:"caixa de som",page:2,limit:50,sortType:2},false]
    ]);
    expect(mocks.rpc).toHaveBeenCalledTimes(3);
  });
  it("does not substitute unrelated products or disable next page after filtering",async()=>{
    setup();
    mocks.searchShopeeAffiliateProducts.mockResolvedValue({productOfferV2:{
      nodes:[{itemId:"1",shopId:"2",productName:"Motor Ventilador Ar Interno Ka",shopName:"Auto Peças Painel"}],
      pageInfo:{page:1,limit:50,hasNextPage:true}
    }});
    expect(await searchShopeeGarimpo({keyword:"ventilador"})).toMatchObject({status:"success",products:[],hasNextPage:true});
  });
  it("retries an internal error on page 2 once with identical parameters and independent quota",async()=>{
    setup();
    mocks.searchShopeeAffiliateProducts.mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql"))
      .mockResolvedValueOnce({productOfferV2:{nodes:[],pageInfo:{page:2,limit:50,hasNextPage:true}}});
    expect(await searchShopeeGarimpo({keyword:"caixa de som",page:2,pageSize:50,searchSort:2})).toMatchObject({status:"success",page:2,pageSize:50,searchSort:2});
    expect(mocks.searchShopeeAffiliateProducts.mock.calls).toEqual(Array(2).fill([{keyword:"caixa de som",page:2,limit:50,sortType:2},false]));
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
  });
  it("retries a featured page gateway error once without changing offsets",async()=>{
    setup();
    mocks.listFeaturedShopeeAffiliateProducts.mockRejectedValueOnce(new ShopeeAffiliateApiError("private",503,"http"))
      .mockResolvedValueOnce({productOfferV2:{nodes:[],pageInfo:{page:3,limit:50,hasNextPage:true}}});
    expect(await searchShopeeGarimpo({featured:true,page:3,pageSize:50})).toMatchObject({status:"success",page:3,pageSize:50});
    expect(mocks.listFeaturedShopeeAffiliateProducts.mock.calls).toEqual(Array(2).fill([{page:3,limit:50},false]));
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
  });
  it("offers a smaller restart only after two internal failures and never retries refusals",async()=>{
    setup();
    mocks.searchShopeeAffiliateProducts.mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql"))
      .mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql"))
      .mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10030,"graphql"));
    expect(await searchShopeeGarimpo({keyword:"caixa de som",page:2,pageSize:50})).toMatchObject({status:"error",retrySmallerPage:true});
    expect(await searchShopeeGarimpo({keyword:"caixa de som"})).toMatchObject({status:"error"});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(3);
    expect(mocks.rpc).toHaveBeenCalledTimes(3);
  });
  it("does not retry after quota denial or a GraphQL Retry-After",async()=>{
    setup();
    mocks.rpc.mockResolvedValueOnce({data:true,error:null}).mockResolvedValueOnce({data:false,error:null});
    mocks.searchShopeeAffiliateProducts.mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql"))
      .mockRejectedValueOnce(new ShopeeAffiliateApiError("private",10000,"graphql",[],true));
    expect(await searchShopeeGarimpo({keyword:"teclado",page:2,pageSize:50})).toMatchObject({status:"error"});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(1);
    expect(await searchShopeeGarimpo({keyword:"teclado"})).toMatchObject({status:"error"});
    expect(mocks.searchShopeeAffiliateProducts).toHaveBeenCalledTimes(2);
    expect(mocks.rpc).toHaveBeenCalledTimes(3);
  });
  it.each(["admin","member"])("denies role %s before calling the provider",async role=>{
    setup(role);
    expect(await searchShopeeGarimpo({keyword:"fone"})).toMatchObject({status:"error"});
    expect(await generateShopeeProductLink(input)).toMatchObject({status:"error"});
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.generateShopeeAffiliateShortLink).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });
  it("denies ordinary entitlements and wrong workspace",async()=>{
    setup("owner","ordinary");
    expect(await generateShopeeProductLink(input)).toMatchObject({status:"error"});
    setup();
    vi.stubEnv("LUMINAR_SHOPEE_PILOT_WORKSPACE_ID","another");
    expect(await generateShopeeProductLink(input)).toMatchObject({status:"error"});
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("blocks a mismatched fingerprint before quota or provider",async()=>{
    setup();
    vi.stubEnv("SHOPEE_AFFILIATE_APP_ID","different");
    expect(await generateShopeeProductLink(input)).toMatchObject({status:"error"});
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.generateShopeeAffiliateShortLink).not.toHaveBeenCalled();
  });
  it("never opens the pilot on another host or production",async()=>{
    setup();
    mocks.host.mockReturnValue("another.vercel.app");
    expect(await generateShopeeProductLink(input)).toMatchObject({status:"error"});
    expect(await searchShopeeGarimpo({keyword:"fone"})).toMatchObject({status:"error"});
    mocks.host.mockReturnValue("test.vercel.app");
    vi.stubEnv("VERCEL_ENV","production");
    expect(await generateShopeeProductLink(input)).toMatchObject({status:"error"});
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.generateShopeeAffiliateShortLink).not.toHaveBeenCalled();
  });
  it("generates one link only after owner, fingerprint, quota and reauthorization, without credits",async()=>{
    setup();
    expect(await generateShopeeProductLink(input)).toEqual({status:"success",url:"https://s.shopee.com.br/test123"});
    expect(mocks.getUser).toHaveBeenCalledTimes(2);
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("consume_hub_action_rate_limit",expect.objectContaining({p_workspace_id:ws,p_action_key:"affiliate.shopee.link.generate"}));
    expect(mocks.generateShopeeAffiliateShortLink).toHaveBeenCalledExactlyOnceWith({shopId:"777",itemId:"501"},{appId:"synthetic",secret:"synthetic-test-secret"});
    expect(mocks.createSupabaseAdminClient).not.toHaveBeenCalled();
  });
  it("does not call the mutation on quota denial",async()=>{
    setup();
    mocks.rpc.mockResolvedValue({data:false,error:null});
    expect(await generateShopeeProductLink(input)).toMatchObject({status:"error"});
    expect(mocks.generateShopeeAffiliateShortLink).not.toHaveBeenCalled();
  });
});
