import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateShopeeAffiliateShortLink, listFeaturedShopeeAffiliateProducts, searchShopeeAffiliateProducts } from "@/lib/shopee-affiliate-api";

vi.mock("@/lib/supabase/admin", () => ({createSupabaseAdminClient: vi.fn()}));
const admin = vi.mocked(createSupabaseAdminClient);
const rpc = vi.fn();
const abort = vi.fn();
const credential = {appId:"synthetic-shared-app",secret:"synthetic-secret"};
const page = () => new Response(JSON.stringify({data:{productOfferV2:{nodes:[],pageInfo:{page:1,limit:50,hasNextPage:false}}}}));
const fingerprint = createHash("sha256").update(credential.appId).digest("hex");

beforeEach(() => {
  vi.stubEnv("SHOPEE_AFFILIATE_APP_ID", credential.appId);
  vi.stubEnv("SHOPEE_AFFILIATE_APP_SECRET", credential.secret);
  vi.stubEnv("LUMINAR_AFFILIATE_PUBLIC_CATALOG_RELEASED", "true");
  rpc.mockReset().mockReturnValue({abortSignal:abort});
  abort.mockReset().mockResolvedValue({data:true,error:null});
  admin.mockReset().mockReturnValue({rpc} as unknown as NonNullable<ReturnType<typeof createSupabaseAdminClient>>);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("shared Shopee transport budget", () => {
  it("reserves every actual request including a new page and retry, with fingerprint only", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(null,{status:502}))
      .mockImplementation(() => Promise.resolve(page()));
    vi.stubGlobal("fetch",fetcher);
    await searchShopeeAffiliateProducts({keyword:"fone"});
    await listFeaturedShopeeAffiliateProducts({page:2,limit:50},false);
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(fetcher).toHaveBeenCalledTimes(3);
    for (const call of rpc.mock.calls) expect(call).toEqual(["reserve_shopee_app_request",{p_app_fingerprint:fingerprint}]);
    expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(fetcher.mock.invocationCallOrder[0]);
    expect(rpc.mock.invocationCallOrder[1]).toBeLessThan(fetcher.mock.invocationCallOrder[1]);
    expect(rpc.mock.invocationCallOrder[2]).toBeLessThan(fetcher.mock.invocationCallOrder[2]);
  });
  it.each([{data:false,error:null},{data:null,error:{message:"missing policy"}},{data:"true",error:null}])("denies on non-boolean success or database error",async result=>{
    abort.mockResolvedValue(result);
    const fetcher = vi.fn();
    vi.stubGlobal("fetch",fetcher);
    await expect(searchShopeeAffiliateProducts({keyword:"fone"})).rejects.toMatchObject({stage:"quota"});
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not try a second provider request when the second reservation is denied", async()=>{
    abort.mockResolvedValueOnce({data:true,error:null}).mockResolvedValueOnce({data:false,error:null});
    const fetcher = vi.fn().mockResolvedValue(new Response(null,{status:502}));
    vi.stubGlobal("fetch",fetcher);
    await expect(searchShopeeAffiliateProducts({keyword:"fone"})).rejects.toMatchObject({stage:"quota"});
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("fails closed for unavailable admin client or ambiguous RPC result", async()=>{
    const fetcher = vi.fn();
    vi.stubGlobal("fetch",fetcher);
    admin.mockReturnValueOnce(null);
    await expect(listFeaturedShopeeAffiliateProducts()).rejects.toMatchObject({stage:"quota"});
    abort.mockRejectedValueOnce(new Error("ambiguous"));
    await expect(listFeaturedShopeeAffiliateProducts()).rejects.toMatchObject({stage:"quota"});
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not send after a late successful reservation", async()=>{
    vi.spyOn(performance,"now").mockReturnValueOnce(0).mockReturnValueOnce(5001);
    const fetcher=vi.fn();
    vi.stubGlobal("fetch",fetcher);
    await expect(listFeaturedShopeeAffiliateProducts()).rejects.toMatchObject({stage:"quota"});
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not let an owner short link bypass the shared AppID budget, but leaves another AppID independent",async()=>{
    abort.mockResolvedValue({data:false,error:null});
    const fetcher=vi.fn().mockImplementation(()=>Promise.resolve(new Response(JSON.stringify({data:{generateShortLink:{shortLink:"https://s.shopee.com.br/test123"}}}))));
    vi.stubGlobal("fetch",fetcher);
    await expect(generateShopeeAffiliateShortLink({shopId:"1",itemId:"2"},credential)).rejects.toMatchObject({stage:"quota"});
    expect(fetcher).not.toHaveBeenCalled();
    await generateShopeeAffiliateShortLink({shopId:"1",itemId:"2"},{...credential,appId:"synthetic-individual"});
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("does not change the isolated legacy mode when public release is disabled",async()=>{
    vi.stubEnv("LUMINAR_AFFILIATE_PUBLIC_CATALOG_RELEASED","false");
    const fetcher=vi.fn().mockImplementation(()=>Promise.resolve(page()));
    vi.stubGlobal("fetch",fetcher);
    await listFeaturedShopeeAffiliateProducts();
    expect(admin).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
