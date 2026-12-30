import { createHash } from "node:crypto";
import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import { generateShopeeAffiliateBatchShortLinks } from "@/lib/shopee-affiliate-api";
import { canonicalShopeeProductUrl } from "@/lib/affiliate/shopee-link-contract";

const credentials={appId:"fixture-personal-batch",secret:"fixture-secret-batch"};
const products=[{shopId:"123",itemId:"456"},{shopId:"123",itemId:"789"}];
const origins=products.map(canonicalShopeeProductUrl);
const first={originUrl:origins[0],shortLink:"https://s.shopee.com.br/fixture-a",success:true};
const second={originUrl:origins[1],shortLink:"https://s.shopee.com.br/fixture-b",success:true};
function response(links:unknown[]=[first,second],total=2,successCount=2) {
  return new Response(JSON.stringify({data:{generateBatchShortLink:{total,successCount,links}}}));
}
beforeEach(()=>{vi.stubEnv("LUMINAR_AFFILIATE_PUBLIC_CATALOG_RELEASED","false");});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.restoreAllMocks();});

describe("official Shopee batch mutation contract",()=>{
  it("signs one exact request for canonical URLs and restores product order, discarding provider metadata",async()=>{
    const fetcher=vi.fn().mockResolvedValue(response([{...second,longLink:"private-long-link",errorMessage:"private-error"},first]));
    vi.stubGlobal("fetch",fetcher);
    expect(await generateShopeeAffiliateBatchShortLinks(products,credentials)).toEqual({
      total:2,successCount:2,items:[{...products[0],status:"success",url:first.shortLink},{...products[1],status:"success",url:second.shortLink}]
    });
    const [url,init]=fetcher.mock.calls[0] as [string,RequestInit];
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(url).toBe("https://open-api.affiliate.shopee.com.br/graphql");
    expect(init).toMatchObject({method:"POST",cache:"no-store",redirect:"error"});
    const payload=String(init.body), query=JSON.parse(payload).query;
    expect(query).toContain("generateBatchShortLink(input: { links: [");
    origins.forEach(origin=>expect(query).toContain('originUrl: "'+origin+'", subIds: []'));
    expect(query).not.toMatch(/longLink|errorMessage/);
    const auth=(init.headers as Record<string,string>).Authorization;
    const ts=auth.match(/Timestamp=(\d+)/)?.[1];
    expect(auth).toBe("SHA256 Credential="+credentials.appId+", Timestamp="+ts+", Signature="+createHash("sha256").update(credentials.appId+ts+payload+credentials.secret).digest("hex"));
  });
  it("returns partial success with generic error only, no fallback or raw diagnostic",async()=>{
    const fetcher=vi.fn().mockResolvedValue(response([first,{...second,success:false,shortLink:"",errorMessage:"private diagnostic",longLink:""}],2,1));
    vi.stubGlobal("fetch",fetcher);
    expect(await generateShopeeAffiliateBatchShortLinks(products,credentials)).toEqual({
      total:2,successCount:1,items:[{...products[0],status:"success",url:first.shortLink},{...products[1],status:"error",message:"Não foi possível gerar o link deste produto."}]
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("preserves explicit total failure with two failed items, no invented links",async()=>{
    vi.stubGlobal("fetch",vi.fn().mockResolvedValue(response([{...first,shortLink:"",success:false},{...second,shortLink:"",success:false}],2,0)));
    const result=await generateShopeeAffiliateBatchShortLinks(products,credentials);
    expect(result.successCount).toBe(0);expect(result.items.every(item=>item.status==="error" && !("url" in item))).toBe(true);
  });
  it.each([1,50])("accepts %i distinct products in exactly one request",async count=>{
    const rows=Array.from({length:count},(_,i)=>({shopId:"123",itemId:String(i+1)}));
    const links=rows.map((row,i)=>({originUrl:canonicalShopeeProductUrl(row),shortLink:"https://s.shopee.com.br/fixture-"+i,success:true}));
    const fetcher=vi.fn().mockResolvedValue(response(links,count,count));
    vi.stubGlobal("fetch",fetcher);
    expect((await generateShopeeAffiliateBatchShortLinks(rows,credentials)).items).toHaveLength(count);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it.each([
    [],Array.from({length:51},(_,i)=>({shopId:"1",itemId:String(i+1)})),[products[0],products[0]],
    [{shopId:"https://example.invalid",itemId:"1"}],[{shopId:"1",itemId:0}],
    [{...products[0],originUrl:"https://other.invalid"}],[{...products[0],subIds:["private"]}]
  ].map(invalid=>({invalid})))("rejects invalid or duplicate input before external I/O",async ({invalid})=>{
    const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
    await expect(generateShopeeAffiliateBatchShortLinks(invalid,credentials)).rejects.toThrow("Lote");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("never defaults to configured catalog credentials",async()=>{
    vi.stubEnv("SHOPEE_AFFILIATE_APP_ID","fixture-global");vi.stubEnv("SHOPEE_AFFILIATE_APP_SECRET","fixture-global-secret");
    const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
    await expect(generateShopeeAffiliateBatchShortLinks(products,undefined as never)).rejects.toThrow("Credencial");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([
    [[first],2,1],
    [[first,second],3,2],
    [[first,second],2,1],
    [[first,first],2,2],
    [[first,{...second,originUrl:"https://shopee.com.br/product/999/999"}],2,2],
    [[first,{...second,shortLink:"https://other.invalid/path"}],2,2],
    [[first,{...second,shortLink:"https://s.shopee.com.br/a?redirect=x"}],2,2],
    [[first,{...second,shortLink:first.shortLink+"/"}],2,2],
    [[first,{...second,success:false}],2,1],
    [[first,{...second,success:true,shortLink:""}],2,2],
    [[first,{...second,shortLink:" https://s.shopee.com.br/test"}],2,2]
  ] as [unknown[],number,number][])("rejects incomplete, foreign, duplicated or unsafe provider results",async (links,total,count)=>{
    const fetcher=vi.fn().mockResolvedValue(response(links,total,count));vi.stubGlobal("fetch",fetcher);
    await expect(generateShopeeAffiliateBatchShortLinks(products,credentials)).rejects.toMatchObject({stage:"schema"});
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it.each([429,502,503,504])("never replays a batch on HTTP %i",async status=>{
    const fetcher=vi.fn().mockResolvedValue(new Response("",{status}));vi.stubGlobal("fetch",fetcher);
    await expect(generateShopeeAffiliateBatchShortLinks(products,credentials)).rejects.toMatchObject({stage:"http",code:status});
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("rejects GraphQL errors even when data exists and never replays mutation",async()=>{
    const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify({data:{generateBatchShortLink:{total:2,successCount:2,links:[first,second]}},errors:[{message:"fixture error"}]})));
    vi.stubGlobal("fetch",fetcher);
    await expect(generateShopeeAffiliateBatchShortLinks(products,credentials)).rejects.toMatchObject({stage:"graphql"});
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
