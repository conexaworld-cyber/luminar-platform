import {afterEach,describe,expect,it,vi} from "vitest";
import {fetchSecondaryShopeeOffers,isShopeeSecondaryConfigured,fetchSecondaryShopeeCampaignOffers} from "@/lib/affiliate/shopee-secondary-provider";

function configure() {
  vi.stubEnv("VERCEL_ENV","preview");
  vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_APPROVED","true");
  vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_APPROVED_HOST","catalog.example.com");
  vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_URL","https://catalog.example.com/search");
  vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_KEY","partner-test-key");
  vi.stubEnv("SHOPEE_AFFILIATE_APP_SECRET","official-test-key");
}
const item={shopId:"23",itemId:"456",title:"Teclado mecânico USB",shopName:"Loja",priceMin:80,priceMax:100,currency:"BRL"};
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
describe("secondary catalog contract",()=>{
  it("does not request anything until explicitly approved in preview",async()=>{
    configure();
    const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_APPROVED","false");
    expect(await fetchSecondaryShopeeOffers("teclado",50)).toBeNull();
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_APPROVED","true");
    vi.stubEnv("VERCEL_ENV","production");
    expect(await fetchSecondaryShopeeOffers("teclado",50)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects reused credentials, mismatched hosts, and Shopee private endpoints",()=>{
    configure();
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_KEY","official-test-key");
    expect(isShopeeSecondaryConfigured()).toBe(false);
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_KEY","partner-test-key");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_URL","https://other.example.com/search");
    expect(isShopeeSecondaryConfigured()).toBe(false);
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_APPROVED_HOST","shopee.com.br");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_API_URL","https://shopee.com.br/api/v4/search");
    expect(isShopeeSecondaryConfigured()).toBe(false);
  });
  it("labels verified partner records and never invents affiliate data",async()=>{
    configure();
    const fetch=vi.fn(async()=>new Response(JSON.stringify({page:1,products:[item,item,{...item,itemId:"789",title:"Chaveiro Teclado Clicker"}]})));
    vi.stubGlobal("fetch",fetch);
    const offers=await fetchSecondaryShopeeOffers("teclado",50);
    expect(offers).toHaveLength(1);
    expect(offers?.[0]).toMatchObject({source:{channel:"approved_partner_api"},product:{productUrl:"https://shopee.com.br/product/23/456"},commission:{rate:{value:null}},attribution:{affiliateUrl:null},performance:{reportedSales:{value:null}}});
    expect(fetch).toHaveBeenCalledWith(new URL("https://catalog.example.com/search"),expect.objectContaining({redirect:"error",body:JSON.stringify({keyword:"teclado",page:1,limit:50}),headers:expect.objectContaining({Authorization:"Bearer partner-test-key"})}));
  });
  it("uses the documented Lomadee endpoint, approved brand, availability and direct Shopee identities",async()=>{
    configure();
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_PROVIDER","lomadee");
    const org="f2000000-0000-4000-8000-000000000001";
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_ORGANIZATION_ID",org);
    const item={organizationId:org,available:true,name:"Teclado mecânico",url:"https://shopee.com.br/Teclado-i.23.456?tracking=ignore",options:[{available:true,pricing:[{price:8099},{price:10000}]}]};
    const fetch=vi.fn(async()=>new Response(JSON.stringify({data:[item,{...item,organizationId:"other"},{...item,url:"https://s.shopee.com.br/test"},{...item,available:false}]})));
    vi.stubGlobal("fetch",fetch);
    const result=await fetchSecondaryShopeeOffers("teclado",50);
    expect(result).toHaveLength(1);
    expect(result?.[0]).toMatchObject({source:{operation:"lomadeeProductSearch"},product:{productUrl:"https://shopee.com.br/product/23/456"},pricing:{min:{value:80.99},max:{value:100}},attribution:{affiliateUrl:null}});
    expect(fetch).toHaveBeenCalledWith(new URL("https://api.lomadee.com.br/affiliate/products?search=teclado&page=1&limit=50&organizationIds="+org+"&isAvailable=true"),expect.objectContaining({method:"GET",redirect:"error",headers:{"x-api-key":"partner-test-key",Accept:"application/json"}}));
  });
  it("supports unfiltered Lomadee highlights and skips malformed rows without accepting other brands",async()=>{
    configure();
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_PROVIDER","lomadee");
    const org="f2000000-0000-4000-8000-000000000001";
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_ORGANIZATION_ID",org);
    const valid={organizationId:org,available:true,name:"Ventilador de mesa",url:"https://shopee.com.br/product/1/2"};
    const fetch=vi.fn(async()=>new Response(JSON.stringify({data:[null,valid,{...valid,organizationId:"other"},{...valid,url:"https://shopee.com.br.evil.example/product/1/2"}]})));
    vi.stubGlobal("fetch",fetch);
    expect(await fetchSecondaryShopeeOffers(null,50)).toHaveLength(1);
    expect(fetch).toHaveBeenCalledWith(new URL("https://api.lomadee.com.br/affiliate/products?page=1&limit=50&organizationIds="+org+"&isAvailable=true"),expect.objectContaining({method:"GET"}));
  });
  it("rejects malformed or over-limit payloads",async()=>{
    configure();
    vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({page:1,products:[{...item,commission:10}]}))));
    expect(await fetchSecondaryShopeeOffers("teclado",50)).toBeNull();
    vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({page:1,products:Array(11).fill(item)}))));
    expect(await fetchSecondaryShopeeOffers("teclado",10)).toBeNull();
  });
});

describe("Lomadee campaign fallback",()=>{
  const org="f2000000-0000-4000-8000-000000000001";
  const valid={organizationId:org,status:"onTime",type:"Offer",offerType:"Url",name:"Smart TV AOC 43 (De: R$ 2350 Por: R$ 1280)",url:"https://shopee.com.br/product/23/456",period:null};
  function setupCampaign(){
    configure();
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_PROVIDER","lomadee");
    vi.stubEnv("LUMINAR_SHOPEE_SECONDARY_ORGANIZATION_ID",org);
  }
  it("accepts only current direct-product campaigns, removes old price copy and deduplicates",async()=>{
    setupCampaign();
    const fetch=vi.fn(async()=>new Response(JSON.stringify({data:[
      valid,valid,{...valid,status:"expired"},{...valid,organizationId:"other"},
      {...valid,type:"GenericCoupon"},{...valid,offerType:"Spreadsheet"},
      {...valid,url:"https://s.shopee.com.br/foo"},{...valid,url:"https://shopee.com.br/category/123"},
      {...valid,url:"https://shopee.com.br/product/23/789",name:"Ventilador de mesa"},
      {...valid,period:{startAt:"2000-01-01",endAt:"2000-12-01"}}
    ]})));
    vi.stubGlobal("fetch",fetch);
    const offers=await fetchSecondaryShopeeCampaignOffers("smart tv");
    expect(offers).toHaveLength(1);
    expect(offers?.[0]).toMatchObject({source:{operation:"lomadeeCampaignOffer"},product:{title:"Smart TV AOC 43",productUrl:"https://shopee.com.br/product/23/456"},pricing:{min:{value:null},max:{value:null}},commission:{rate:{value:null}},attribution:{affiliateUrl:null}});
    expect(fetch).toHaveBeenCalledWith(new URL("https://api.lomadee.com.br/affiliate/campaigns?organizationId="+org+"&status=onTime&types=Offer&offerType=Url&limit=20&name=smart+tv"),expect.objectContaining({method:"GET",redirect:"error",headers:{"x-api-key":"partner-test-key",Accept:"application/json"}}));
  });
  it("does not run for another provider or production, and rejects failed responses",async()=>{
    configure();
    const fetch=vi.fn(async()=>new Response("",{status:403}));
    vi.stubGlobal("fetch",fetch);
    expect(await fetchSecondaryShopeeCampaignOffers(null)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    setupCampaign();
    expect(await fetchSecondaryShopeeCampaignOffers(null)).toBeNull();
    vi.stubEnv("VERCEL_ENV","production");
    expect(await fetchSecondaryShopeeCampaignOffers(null)).toBeNull();
    expect(fetch).toHaveBeenCalledOnce();
  });
});
