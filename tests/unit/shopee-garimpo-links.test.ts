import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import { generateGarimpoAffiliateLinks,generateManualShopeeAffiliateLink } from "@/app/actions/shopee-garimpo-links";
import { generateShopeeProductLink } from "@/app/actions/shopee-garimpo";
import { garimpoLinkFeedback,validateGarimpoLinkResult,type GarimpoLinkRequest } from "@/lib/affiliate/shopee-garimpo-link-request";
const gate=vi.hoisted(()=>vi.fn());
const session=vi.hoisted(()=>vi.fn());
const single=vi.hoisted(()=>vi.fn());
const batch=vi.hoisted(()=>vi.fn());
const recorder=vi.hoisted(()=>vi.fn());
vi.mock("@/lib/supabase/config",async original=>({...await original<typeof import("@/lib/supabase/config")>(),isAffiliateLinksLocalEnabled:gate}));
vi.mock("@/lib/affiliate/shopee-enrollment-session",()=>({resolveShopeeEnrollmentAccess:session}));
vi.mock("@/lib/affiliate/shopee-personal-link",()=>({createPersonalShopeeLink:single,createPersonalShopeeBatchLinks:batch}));
vi.mock("@/lib/affiliate/shopee-link-history",()=>({recordShopeeLinkHistory:recorder}));
const workspaceId="f2000000-0000-4000-8000-000000000001",userId="f2000000-0000-4000-8000-000000000002",sessionId="f2000000-0000-4000-8000-000000000003",otherId="f2000000-0000-4000-8000-000000000004";
const identity={workspaceId,userId,sessionId};
const access={identity,client:{}};
const products=[{shopId:"123",itemId:"456"},{shopId:"123",itemId:"457"}];
const url="https://s.shopee.com.br/fixture-a";
const partial={status:"success",total:2,successCount:1,history:"saved",items:[{...products[0],status:"success",url},{...products[1],status:"error",message:"Não foi possível gerar o link."}]} as const;
const singleInput={mode:"single",products:[products[0]]} as const;
const batchInput:GarimpoLinkRequest={mode:"batch",products};
beforeEach(()=>{gate.mockReturnValue(true);session.mockResolvedValue(access);vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED","true");});
afterEach(()=>{vi.resetAllMocks();vi.unstubAllEnvs();});
describe("Garimpo link action",()=>{
  it("blocks hosted gate and unreleased catalog without resolving account or calling either generator",async()=>{
    gate.mockReturnValue(false);
    expect((await generateGarimpoAffiliateLinks(singleInput)).status).toBe("error");
    gate.mockReturnValue(true);vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED","false");
    expect((await generateGarimpoAffiliateLinks(batchInput)).status).toBe("error");
    expect(session).not.toHaveBeenCalled();expect(single).not.toHaveBeenCalled();expect(batch).not.toHaveBeenCalled();
  });
  it.each([{mode:"single",products},{mode:"batch",products:[]},{mode:"batch",products:[products[0],products[0]]},
    {mode:"batch",products:Array.from({length:51},(_,i)=>({shopId:"1",itemId:String(i+1)}))},{...batchInput,workspaceId},
    {mode:"single",products:[{...products[0],url}]},{mode:"batch",products:[{shopId:"0",itemId:"1"}]}])("rejects invalid client selection %j",async input=>{
    expect((await generateGarimpoAffiliateLinks(input)).status).toBe("error");expect(session).not.toHaveBeenCalled();
  });
  it("uses verified personal single generation and history, not pilot or batch",async()=>{
    single.mockImplementation(async(_input,authorize,record)=>{
      expect(await authorize()).toEqual({...identity,client:access.client});
      expect(record).toBe(recorder);return {status:"success",url,history:"saved"};
    });
    expect(await generateGarimpoAffiliateLinks(singleInput)).toEqual({status:"success",total:1,successCount:1,items:[{...products[0],status:"success",url}],history:"saved"});
    expect(single).toHaveBeenCalledExactlyOnceWith({workspaceId,...products[0]},expect.any(Function),recorder);expect(batch).not.toHaveBeenCalled();
  });
  it("uses one batch call including a partial result, without single fallback",async()=>{
    batch.mockResolvedValue(partial);
    expect(await generateGarimpoAffiliateLinks(batchInput)).toEqual(partial);
    expect(batch).toHaveBeenCalledExactlyOnceWith({workspaceId,products},expect.any(Function),recorder);expect(single).not.toHaveBeenCalled();
  });
  it("uses the batch policy even for a one-item selected batch",async()=>{
    batch.mockResolvedValue({status:"success",total:1,successCount:1,items:[{...products[0],status:"success",url}],history:"saved"});
    expect((await generateGarimpoAffiliateLinks({mode:"batch",products:[products[0]]})).status).toBe("success");
    expect(batch).toHaveBeenCalledTimes(1);expect(single).not.toHaveBeenCalled();
  });
  it("rejects a changed session before dispatch",async()=>{
    session.mockResolvedValueOnce(access).mockResolvedValueOnce({identity:{...identity,sessionId:otherId},client:{}});
    batch.mockImplementation(async(_input,authorize)=>{expect(await authorize()).toBeNull();return {status:"error",message:"Acesso indisponível."};});
    expect((await generateGarimpoAffiliateLinks(batchInput)).status).toBe("error");
  });
  it("never returns successful URLs after an account switch",async()=>{
    session.mockResolvedValueOnce(access).mockResolvedValueOnce({identity:{...identity,userId:otherId},client:{}});
    batch.mockResolvedValue(partial);
    expect((await generateGarimpoAffiliateLinks(batchInput)).status).toBe("error");expect(batch).toHaveBeenCalledTimes(1);
  });
  it("never retries or leaks thrown provider diagnostics",async()=>{
    batch.mockRejectedValue(new Error("private secret"));
    expect(await generateGarimpoAffiliateLinks(batchInput)).toMatchObject({status:"error",message:expect.not.stringContaining("private secret")});
    expect(batch).toHaveBeenCalledTimes(1);expect(single).not.toHaveBeenCalled();
  });
  it("fails before generation when session absent",async()=>{
    session.mockResolvedValue(null);
    expect((await generateGarimpoAffiliateLinks(batchInput)).status).toBe("error");expect(batch).not.toHaveBeenCalled();
  });
});
describe("Garimpo result and copy contract",()=>{
  it("copies only validated successful short links and reports partial outcome",()=>{
    expect(garimpoLinkFeedback(batchInput,partial)).toEqual({text:url,message:"1 link gerado · 1 falha.",successCount:1,failed:1});
  });
  it("does not invent links on all failures or claim history success",()=>{
    const all={...partial,successCount:0,history:"empty",items:products.map(product=>({...product,status:"error",message:"Falha"}))};
    expect(garimpoLinkFeedback(batchInput,all)).toMatchObject({text:"",successCount:0,failed:2});
    expect(garimpoLinkFeedback(batchInput,{...partial,history:"unavailable"})?.message).toContain("Histórico indisponível.");
  });
  it.each([{...partial,total:1},{...partial,successCount:2},{...partial,items:[...partial.items].reverse()},
    {...partial,items:[{...partial.items[0],url:"https://other.invalid/abc"},partial.items[1]]},
    {...partial,items:[{...partial.items[0],url:"https://s.shopee.com.br/abc?redirect=x"},partial.items[1]]},
    {...partial,items:[{...partial.items[0],url:url+"\n"},partial.items[1]]},
    {...partial,successCount:2,items:[partial.items[0],{...products[1],status:"success",url:url+"/"}]}])("rejects mismatched or unsafe result",async result=>{
    expect(validateGarimpoLinkResult(batchInput,result)).toBeNull();
    expect(garimpoLinkFeedback(batchInput,result)).toBeNull();
    batch.mockResolvedValue(result);
    expect((await generateGarimpoAffiliateLinks(batchInput)).status).toBe("error");
  });
});

describe("manual link action",()=>{
  const input={marketplace:"shopee",url:"https://shopee.com.br/Produto-i.123.456?affiliate=other"};
  it("uses the personal single path with canonical identity and history",async()=>{
    single.mockResolvedValue({status:"success",url,history:"saved"});
    expect(await generateManualShopeeAffiliateLink(input)).toMatchObject({status:"success",successCount:1,history:"saved"});
    expect(single).toHaveBeenCalledExactlyOnceWith({workspaceId,...products[0]},expect.any(Function),recorder);
    expect(batch).not.toHaveBeenCalled();
  });
  it.each([{...input,workspaceId},{...input,marketplace:"amazon"},{...input,url:"https://s.shopee.com.br/redirect"},null])("rejects untrusted payload %j",async invalid=>{
    expect((await generateManualShopeeAffiliateLink(invalid)).status).toBe("error");
    expect(session).not.toHaveBeenCalled();expect(single).not.toHaveBeenCalled();
  });
  it("blocks hosted gate before identity lookup",async()=>{
    gate.mockReturnValue(false);
    expect((await generateManualShopeeAffiliateLink(input)).status).toBe("error");
    expect(session).not.toHaveBeenCalled();expect(single).not.toHaveBeenCalled();
  });
  it("discard response after session switch",async()=>{
    session.mockResolvedValueOnce(access).mockResolvedValueOnce({identity:{...identity,sessionId:otherId},client:{}});
    single.mockResolvedValue({status:"success",url,history:"saved"});
    expect((await generateManualShopeeAffiliateLink(input)).status).toBe("error");
    expect(single).toHaveBeenCalledTimes(1);
  });
});

describe("legacy card action uses the same protected pipeline",()=>{
  const input={workspaceId,...products[0]};
  beforeEach(()=>vi.stubEnv("LUMINAR_SHOPEE_OWNER_PILOT","false"));
  it("passes verified session and same history recorder to the personal generator",async()=>{
    single.mockImplementation(async(_input,authorize,record)=>{
      expect(await authorize()).toEqual({...identity,client:access.client});
      expect(record).toBe(recorder);
      return {status:"success",url,history:"saved"};
    });
    expect(await generateShopeeProductLink(input)).toEqual({status:"success",url,history:"saved"});
    expect(single).toHaveBeenCalledExactlyOnceWith(input,expect.any(Function),recorder);
  });
  it("rejects a foreign or stale workspace selector before generation",async()=>{
    expect((await generateShopeeProductLink({...input,workspaceId:otherId})).status).toBe("error");
    expect(single).not.toHaveBeenCalled();
  });
  it("denies absent verified session",async()=>{
    session.mockResolvedValue(null);
    expect((await generateShopeeProductLink(input)).status).toBe("error");
    expect(single).not.toHaveBeenCalled();
  });
  it("denies legacy entry while catalog release is closed",async()=>{
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED","false");
    expect((await generateShopeeProductLink(input)).status).toBe("error");
    expect(session).not.toHaveBeenCalled();expect(single).not.toHaveBeenCalled();
  });
  it("discards late link after account changes",async()=>{
    session.mockResolvedValueOnce(access).mockResolvedValueOnce({identity:{...identity,userId:otherId},client:{}});
    single.mockResolvedValue({status:"success",url,history:"saved"});
    expect((await generateShopeeProductLink(input)).status).toBe("error");
    expect(single).toHaveBeenCalledTimes(1);
  });
  it("does not return an unsafe provider link",async()=>{
    single.mockResolvedValue({status:"success",url:"https://evil.invalid/redirect",history:"unavailable"});
    expect((await generateShopeeProductLink(input)).status).toBe("error");
    expect(single).toHaveBeenCalledTimes(1);
  });
});
