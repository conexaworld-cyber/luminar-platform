import { createHash,randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { generateGarimpoAffiliateLinks,generateManualShopeeAffiliateLink,generateLegacyPersonalShopeeLink } from "@/app/actions/shopee-garimpo-links";
import { listShopeeLinkHistoryForSession } from "@/lib/affiliate/shopee-link-history";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPersonalShopeeLink, createPersonalShopeeBatchLinks, SHOPEE_BATCH_LINK_ACTION } from "@/lib/affiliate/shopee-personal-link";

const vault = vi.hoisted(()=>vi.fn());
const batchGate = vi.hoisted(()=>vi.fn());
const resolveSession = vi.hoisted(()=>vi.fn());
const admin = vi.hoisted(()=>vi.fn());
vi.mock("@/lib/affiliate/shopee-enrollment-session",()=>({resolveShopeeEnrollmentAccess:resolveSession}));
vi.mock("@/lib/supabase/admin",()=>({createSupabaseAdminClient:admin}));
vi.mock("@/lib/supabase/config",async original=>({...await original<typeof import("@/lib/supabase/config")>(),isAffiliateLinksLocalEnabled:batchGate}));
vi.mock("@/lib/integrations/credential-vault",()=>({readMarketplaceCredential:vault}));

type Access = NonNullable<Awaited<ReturnType<Parameters<typeof createPersonalShopeeLink>[1]>>>;
const workspaceId = "f2000000-0000-4000-8000-000000000001";
const actor = "f2000000-0000-4000-8000-000000000002";
const connectionId = "f2000000-0000-4000-8000-000000000003";
const sellerId = "f2000000-0000-4000-8000-000000000004";
const otherId = "f2000000-0000-4000-8000-000000000005";
const verified = "2025-01-01T00:00:00+00:00";
const input = {workspaceId,shopId:"777",itemId:"501"};
const credential = {kind:"shopee-affiliate-api",ownerUserId:actor,externalAccountRef:"affiliate-a",providerVerifiedAt:verified,appId:"individual-a",secret:"synthetic-secret-a"};
function fixture(options: {owner?:string; connectedBy?:string; quota?:boolean; grants?:string[]; second?:boolean; workspace?:string; user?:string; connection?:string; ref?:string} = {}) {
  const ws = options.workspace ?? workspaceId;
  const user = options.user ?? actor;
  const id = options.connection ?? connectionId;
  const row = {id, external_account_ref:options.ref ?? "affiliate-a",last_validated_at:verified,workspace_id:ws,marketplace_key:"shopee",connected_by_user_id:options.connectedBy ?? user,status:"active",disconnected_at:null};
  const rows:Record<string,Record<string,unknown>[]> = {
    workspaces:[{id:ws,created_by:options.owner ?? user,workspace_type:"personal"}],
    marketplace_connections:[row,{...row,id:sellerId,external_account_ref:"seller-a"},...(options.second ? [{...row,id:otherId,external_account_ref:"affiliate-b"}] : [])]
  };
  const from = vi.fn((table:string)=>{
    let items = rows[table];
    const query = {
      select:vi.fn((columns:string)=>{
        // Projection at result time, like PostgREST.
        projection = columns.split(",");
        return query;
      }),
      eq:vi.fn((column:string,value:unknown)=>{items=items.filter(row=>row[column]===value);return query;}),
      is:vi.fn((column:string,value:unknown)=>{items=items.filter(row=>row[column]===value);return query;}),
      maybeSingle:async()=>({data:result()[0]??null,error:null}),
      limit:async (n:number)=>({data:result().slice(0,n),error:null})
    };
    let projection:string[]=[];
    function result(){return items.map(row=>Object.fromEntries(projection.map(key=>[key,row[key]])));}
    return query;
  });
  const rpc = vi.fn(async (name:string,args:Record<string,unknown>)=>{
    if(name==="has_marketplace_connection_capability") return {data:(options.grants??[id]).includes(String(args.p_connection_id)),error:null};
    if(name==="consume_hub_action_rate_limit") return {data:options.quota!==false,error:null};
    throw new Error("Unexpected RPC "+name);
  });
  const access = {workspaceId:ws,userId:user,client:{from,rpc} as unknown as Access["client"]};
  const authorize = vi.fn(async ():Promise<Access|null>=>access);
  return {access,authorize,rpc,from};
}
afterEach(()=>{vi.resetAllMocks();vi.unstubAllGlobals();vi.unstubAllEnvs();});
describe("individual Shopee affiliate links",()=>{
  it("uses only the verified individual credential, not the seller or discovery account, with no credit calls",async()=>{
    const f=fixture();
    vault.mockResolvedValue(credential);
    vi.stubEnv("SHOPEE_AFFILIATE_APP_ID","shared-discovery");
    vi.stubEnv("SHOPEE_AFFILIATE_APP_SECRET","shared-secret");
    const fetcher=vi.fn(async (_url:unknown,init:RequestInit)=>{
      const body=String(init.body);
      const auth=(init.headers as Record<string,string>).Authorization;
      const timestamp=auth.match(/Timestamp=(\d+)/)?.[1];
      expect(timestamp).toBeTruthy();
      expect(auth).toBe("SHA256 Credential=individual-a, Timestamp="+timestamp+", Signature="+createHash("sha256").update("individual-a"+timestamp+body+"synthetic-secret-a").digest("hex"));
      expect(body).toContain("https://shopee.com.br/product/777/501");
      expect(body).not.toContain("shared-discovery");
      return new Response(JSON.stringify({data:{generateShortLink:{shortLink:"https://s.shopee.com.br/abc"}}}));
    });
    vi.stubGlobal("fetch",fetcher);
    expect(await createPersonalShopeeLink(input,f.authorize)).toEqual({status:"success",url:"https://s.shopee.com.br/abc"});
    expect(vault).toHaveBeenCalledWith({workspaceId,connectionId});
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(f.authorize).toHaveBeenCalledTimes(2);
    expect(f.rpc.mock.calls.filter(([name])=>name!=="has_marketplace_connection_capability")).toEqual([["consume_hub_action_rate_limit",expect.objectContaining({p_workspace_id:workspaceId,p_hub_key:"affiliate",p_action_key:"affiliate.shopee.link.generate"})]]);
  });
  it.each([
    {owner:otherId},{connectedBy:otherId},{grants:[sellerId,connectionId]},{grants:[]},{second:true,grants:[connectionId,otherId]},{quota:false}
  ])("does not read vault or mutate for unavailable or ambiguous account %j",async options=>{
    const f=fixture(options);
    const fetcher=vi.fn();
    vi.stubGlobal("fetch",fetcher);
    expect((await createPersonalShopeeLink(input,f.authorize)).status).toBe("error");
    expect(vault).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([null,{...credential,ownerUserId:otherId},{...credential,externalAccountRef:"other"},{...credential,providerVerifiedAt:"2025-01-02T00:00:00Z"}])("blocks absent or mismatched vault data",async stored=>{
    const f=fixture();
    vault.mockResolvedValue(stored);
    const fetcher=vi.fn();
    vi.stubGlobal("fetch",fetcher);
    expect((await createPersonalShopeeLink(input,f.authorize)).status).toBe("error");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rechecks authorization before mutation and rejects a changed workspace",async()=>{
    const f=fixture();
    const fetcher=vi.fn();
    vi.stubGlobal("fetch",fetcher);
    vault.mockResolvedValue(credential);
    f.authorize.mockResolvedValueOnce(f.access).mockResolvedValueOnce(null);
    expect((await createPersonalShopeeLink(input,f.authorize)).status).toBe("error");
    expect(fetcher).not.toHaveBeenCalled();
    expect((await createPersonalShopeeLink({...input,workspaceId:otherId},async()=>f.access)).status).toBe("error");
  });
  it("rejects a different authenticated user after the first authorization",async()=>{
    const f=fixture();
    const fetcher=vi.fn();
    vi.stubGlobal("fetch",fetcher);
    vault.mockResolvedValue(credential);
    f.authorize.mockResolvedValueOnce(f.access).mockResolvedValueOnce({...f.access,userId:otherId});
    expect((await createPersonalShopeeLink(input,f.authorize)).status).toBe("error");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects a revoked affiliate capability before calling Shopee",async()=>{
    const grants=[connectionId];
    const f=fixture({grants});
    const fetcher=vi.fn();
    vi.stubGlobal("fetch",fetcher);
    vault.mockImplementation(async()=>{grants.length=0;return credential;});
    expect((await createPersonalShopeeLink(input,f.authorize)).status).toBe("error");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([null,{...credential,appId:"rotated-app"},{...credential,secret:"synthetic-rotated-secret"},{...credential,ownerUserId:otherId}])("blocks a credential removed or changed during authorization",async latest=>{
    const f=fixture();
    const fetcher=vi.fn();
    vi.stubGlobal("fetch",fetcher);
    vault.mockResolvedValueOnce(credential).mockResolvedValueOnce(latest);
    expect((await createPersonalShopeeLink(input,f.authorize)).status).toBe("error");
    expect(vault).toHaveBeenCalledTimes(2);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("signs the same product separately for two verified owners and blocks cross-workspace access",async()=>{
    const wsB="f2000000-0000-4000-8000-000000000006";
    const connB="f2000000-0000-4000-8000-000000000007";
    const a=fixture(), b=fixture({workspace:wsB,user:otherId,connection:connB,ref:"affiliate-b"});
    const credentialB={...credential,ownerUserId:otherId,externalAccountRef:"affiliate-b",appId:"individual-b",secret:"synthetic-secret-b"};
    vault.mockImplementation(async ({workspaceId:ws,connectionId:id}: {workspaceId:string;connectionId:string})=>{
      if(ws===workspaceId && id===connectionId) return credential;
      if(ws===wsB && id===connB) return credentialB;
      return null;
    });
    vi.stubEnv("SHOPEE_AFFILIATE_APP_ID","shared-discovery");
    vi.stubEnv("SHOPEE_AFFILIATE_APP_SECRET","shared-secret");
    const fetcher=vi.fn(async (_url:unknown,init:RequestInit)=>{
      const body=String(init.body);
      const auth=(init.headers as Record<string,string>).Authorization;
      const timestamp=auth.match(/Timestamp=(\d+)/)?.[1];
      const chosen=auth.includes("Credential=individual-a,")?credential:credentialB;
      expect(timestamp).toBeTruthy();
      expect(auth).toBe("SHA256 Credential="+chosen.appId+", Timestamp="+timestamp+", Signature="+createHash("sha256").update(chosen.appId+timestamp+body+chosen.secret).digest("hex"));
      expect(body).toContain("https://shopee.com.br/product/777/501");
      return new Response(JSON.stringify({data:{generateShortLink:{shortLink:"https://s.shopee.com.br/"+chosen.appId}}}));
    });
    vi.stubGlobal("fetch",fetcher);
    expect(await createPersonalShopeeLink(input,a.authorize)).toEqual({status:"success",url:"https://s.shopee.com.br/individual-a"});
    expect(await createPersonalShopeeLink({...input,workspaceId:wsB},b.authorize)).toEqual({status:"success",url:"https://s.shopee.com.br/individual-b"});
    expect((await createPersonalShopeeLink(input,b.authorize)).status).toBe("error");
    expect((await createPersonalShopeeLink({...input,workspaceId:wsB},a.authorize)).status).toBe("error");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(vault.mock.calls).toEqual([[{workspaceId,connectionId}],[{workspaceId,connectionId}],[{workspaceId:wsB,connectionId:connB}],[{workspaceId:wsB,connectionId:connB}]]);
  });
  it("rejects arbitrary URLs and caller-supplied account identifiers before authorization",async()=>{
    const f=fixture();
    expect((await createPersonalShopeeLink({...input,shopId:"https://example.com"},f.authorize)).status).toBe("error");
    expect((await createPersonalShopeeLink({...input,connectionId},f.authorize)).status).toBe("error");
    expect(f.authorize).not.toHaveBeenCalled();
  });
});


describe("individual account batch links",()=>{
  const sessionId="f2000000-0000-4000-8000-000000000020";
  const batch={workspaceId,products:[{shopId:"777",itemId:"501"},{shopId:"777",itemId:"502"}]};
  function batchFixture(options:Parameters<typeof fixture>[0]={}) {
    const f=fixture(options);
    return {...f,authorize:vi.fn(async()=>({...f.access,sessionId}) as Access & {sessionId:string}|null)};
  }
  function batchResponse(appId:string){
    return new Response(JSON.stringify({data:{generateBatchShortLink:{total:2,successCount:2,links:batch.products.map((p,i)=>({
      originUrl:"https://shopee.com.br/product/"+p.shopId+"/"+p.itemId,shortLink:"https://s.shopee.com.br/"+appId+"-"+i,success:true
    }))}}}));
  }
  it("uses a distinct server-owned batch quota, exact account grant and one signed request",async()=>{
    batchGate.mockReturnValue(true);
    const f=batchFixture();vault.mockResolvedValue(credential);
    const fetcher=vi.fn(async (_url:unknown,init:RequestInit)=>{
      expect((init.headers as Record<string,string>).Authorization).toContain("Credential=individual-a,");
      expect(String(init.body)).toContain("generateBatchShortLink");
      return batchResponse("individual-a");
    });
    vi.stubGlobal("fetch",fetcher);
    expect(await createPersonalShopeeBatchLinks(batch,f.authorize)).toEqual({status:"success",total:2,successCount:2,items:batch.products.map((p,i)=>({...p,status:"success",url:"https://s.shopee.com.br/individual-a-"+i}))});
    expect(f.rpc.mock.calls.filter(([name])=>name!=="has_marketplace_connection_capability")).toEqual([["consume_hub_action_rate_limit",expect.objectContaining({p_workspace_id:workspaceId,p_hub_key:"affiliate",p_action_key:SHOPEE_BATCH_LINK_ACTION})]]);
    expect(f.authorize).toHaveBeenCalledTimes(2);expect(vault).toHaveBeenCalledTimes(2);expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("closes outside disposable gate; rejects duplicate or foreign workspace before provider call",async()=>{
    const f=batchFixture(),fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
    batchGate.mockReturnValue(false);
    expect((await createPersonalShopeeBatchLinks(batch,f.authorize)).status).toBe("error");
    batchGate.mockReturnValue(true);
    expect((await createPersonalShopeeBatchLinks({...batch,products:[batch.products[0],batch.products[0]]},f.authorize)).status).toBe("error");
    expect(f.authorize).not.toHaveBeenCalled();
    expect((await createPersonalShopeeBatchLinks({...batch,workspaceId:otherId},f.authorize)).status).toBe("error");
    expect(fetcher).not.toHaveBeenCalled();expect(vault).not.toHaveBeenCalled();
  });
  it.each([{quota:false},{grants:[]},{connectedBy:otherId},{owner:otherId}])("blocks missing batch quota/authorization %j",async options=>{
    batchGate.mockReturnValue(true);const f=batchFixture(options),fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
    expect((await createPersonalShopeeBatchLinks(batch,f.authorize)).status).toBe("error");
    expect(vault).not.toHaveBeenCalled();expect(fetcher).not.toHaveBeenCalled();
  });
  it.each(["changed-session","changed-secret","gate-closed","shared-app","pilot-app"])("blocks %s before the mutation",async variant=>{
    batchGate.mockReturnValue(true);const f=batchFixture(),fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);vault.mockResolvedValue(credential);
    if(variant==="changed-session")f.authorize.mockResolvedValueOnce({...f.access,sessionId}).mockResolvedValueOnce({...f.access,sessionId:otherId});
    if(variant==="changed-secret")vault.mockResolvedValueOnce(credential).mockResolvedValueOnce({...credential,secret:"fixture-changed-secret"});
    if(variant==="gate-closed")batchGate.mockReturnValueOnce(true).mockReturnValueOnce(false);
    if(variant==="shared-app")vi.stubEnv("SHOPEE_AFFILIATE_APP_ID",credential.appId);
    if(variant==="pilot-app")vi.stubEnv("LUMINAR_SHOPEE_PILOT_APP_FINGERPRINT",createHash("sha256").update(credential.appId).digest("hex"));
    expect((await createPersonalShopeeBatchLinks(batch,f.authorize)).status).toBe("error");expect(fetcher).not.toHaveBeenCalled();
  });
  it("isolates two accounts and denies cross-workspace requests with the same products",async()=>{
    batchGate.mockReturnValue(true);
    const wsB="f2000000-0000-4000-8000-000000000006",connB="f2000000-0000-4000-8000-000000000007";
    const a=batchFixture(),b=batchFixture({workspace:wsB,user:otherId,connection:connB,ref:"affiliate-b"});
    const cb={...credential,ownerUserId:otherId,externalAccountRef:"affiliate-b",appId:"individual-b",secret:"fixture-b-secret"};
    vault.mockImplementation(async ({workspaceId:ws}: {workspaceId:string})=>ws===workspaceId?credential:cb);
    const fetcher=vi.fn(async (_url:unknown,init:RequestInit)=>{
      const auth=(init.headers as Record<string,string>).Authorization;
      return batchResponse(auth.includes("Credential=individual-a,")?"individual-a":"individual-b");
    });vi.stubGlobal("fetch",fetcher);
    expect(await createPersonalShopeeBatchLinks(batch,a.authorize)).toMatchObject({status:"success",items:[{url:"https://s.shopee.com.br/individual-a-0"},{url:"https://s.shopee.com.br/individual-a-1"}]});
    expect(await createPersonalShopeeBatchLinks({...batch,workspaceId:wsB},b.authorize)).toMatchObject({status:"success",items:[{url:"https://s.shopee.com.br/individual-b-0"},{url:"https://s.shopee.com.br/individual-b-1"}]});
    expect((await createPersonalShopeeBatchLinks(batch,b.authorize)).status).toBe("error");
    expect((await createPersonalShopeeBatchLinks({...batch,workspaceId:wsB},a.authorize)).status).toBe("error");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("records only successful items and uses the same quota request ID",async()=>{
    batchGate.mockReturnValue(true);const f=batchFixture();vault.mockResolvedValue(credential);
    const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify({data:{generateBatchShortLink:{
      total:2,successCount:1,links:[
        {originUrl:"https://shopee.com.br/product/777/501",shortLink:"https://s.shopee.com.br/fixture-a",success:true},
        {originUrl:"https://shopee.com.br/product/777/502",shortLink:"",success:false}
      ]
    }}})));
    vi.stubGlobal("fetch",fetcher);const record=vi.fn().mockResolvedValue("saved");
    expect(await createPersonalShopeeBatchLinks(batch,f.authorize,record)).toMatchObject({status:"success",successCount:1,history:"saved"});
    const quota=f.rpc.mock.calls.find(([name])=>name==="consume_hub_action_rate_limit")![1];
    expect(record).toHaveBeenCalledExactlyOnceWith({workspaceId,userId:actor,sessionId,connectionId,verifiedAt:verified,operationId:quota.p_request_id},[{shopId:"777",itemId:"501",url:"https://s.shopee.com.br/fixture-a"}]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("reports history failure without retry or losing generated links",async()=>{
    batchGate.mockReturnValue(true);const f=batchFixture();vault.mockResolvedValue(credential);
    const fetcher=vi.fn().mockResolvedValue(batchResponse("individual-a"));vi.stubGlobal("fetch",fetcher);
    const record=vi.fn().mockRejectedValue(new Error("private diagnostic"));
    expect(await createPersonalShopeeBatchLinks(batch,f.authorize,record)).toMatchObject({status:"success",successCount:2,history:"unavailable"});
    expect(fetcher).toHaveBeenCalledTimes(1);expect(record).toHaveBeenCalledTimes(1);
  });
  it("never records on provider failure",async()=>{
    batchGate.mockReturnValue(true);const f=batchFixture();vault.mockResolvedValue(credential);
    const fetcher=vi.fn().mockResolvedValue(new Response("",{status:503}));vi.stubGlobal("fetch",fetcher);
    const record=vi.fn();
    expect((await createPersonalShopeeBatchLinks(batch,f.authorize,record)).status).toBe("error");
    expect(record).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("records the single-link outcome only with the confirmed session",async()=>{
    batchGate.mockReturnValue(true);const f=batchFixture();vault.mockResolvedValue(credential);
    const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify({data:{generateShortLink:{shortLink:"https://s.shopee.com.br/fixture-single"}}})));
    vi.stubGlobal("fetch",fetcher);const record=vi.fn().mockResolvedValue("saved");
    expect(await createPersonalShopeeLink(input,f.authorize,record)).toEqual({status:"success",url:"https://s.shopee.com.br/fixture-single",history:"saved"});
    expect(record).toHaveBeenCalledWith(expect.objectContaining({sessionId,connectionId}),[{shopId:"777",itemId:"501",url:"https://s.shopee.com.br/fixture-single"}]);
    expect((await createPersonalShopeeLink(input,fixture().authorize,record)).status).toBe("error");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("integrated disposable link actions and history",()=>{
  it("isolates two concurrently authenticated accounts across signing, independent quota and history",async()=>{
    batchGate.mockReturnValue(true);
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED","true");
    vi.stubEnv("SHOPEE_AFFILIATE_APP_ID","shared-discovery");
    const wsB=randomUUID(),connB=randomUUID(),sessionA=randomUUID(),sessionB=randomUUID();
    const a=fixture(),b=fixture({workspace:wsB,user:otherId,connection:connB,ref:"affiliate-b"});
    const credB={...credential,ownerUserId:otherId,externalAccountRef:"affiliate-b",appId:"individual-b",secret:"synthetic-secret-b"};
    const ctxA={identity:{workspaceId,userId:actor,sessionId:sessionA},client:a.access.client};
    const ctxB={identity:{workspaceId:wsB,userId:otherId,sessionId:sessionB},client:b.access.client};
    const context=new AsyncLocalStorage<typeof ctxA>();
    resolveSession.mockImplementation(async()=>context.getStore()??null);
    vault.mockImplementation(async ({workspaceId:ws,connectionId:id})=>{
      if(ws===workspaceId && id===connectionId) return credential;
      if(ws===wsB && id===connB) return credB;
      throw new Error("foreign credential");
    });
    const fetcher=vi.fn(async (_url:unknown,init:RequestInit)=>{
      const body=String(init.body);
      const auth=(init.headers as Record<string,string>).Authorization;
      const chosen=context.getStore()?.identity.userId===actor ? credential : credB;
      const timestamp=auth.match(/Timestamp=(\d+)/)?.[1];
      expect(auth).toBe("SHA256 Credential="+chosen.appId+", Timestamp="+timestamp+", Signature="+createHash("sha256").update(chosen.appId+timestamp+body+chosen.secret).digest("hex"));
      expect(body).toContain("https://shopee.com.br/product/777/501");
      return new Response(JSON.stringify({data:{generateShortLink:{shortLink:"https://s.shopee.com.br/"+chosen.appId}}}));
    });
    vi.stubGlobal("fetch",fetcher);
    // Model only the database boundary. The actual SQL/RLS isolation is
    // separately exercised by the rollback-only pgTAP suite in CI.
    type Row={id:string;shop_id:string;item_id:string;short_link:string;created_at:string};
    const rows=new Map<string,Row[]>();
    const rpc=vi.fn(async (name:string,args:Record<string,unknown>)=>{
      const current=context.getStore()!.identity;
      expect(args).toMatchObject({p_workspace:current.workspaceId,p_actor:current.userId,p_session:current.sessionId});
      if(name==="record_shopee_link_history"){
        expect(args.p_connection).toBe(current.userId===actor?connectionId:connB);
        const items=args.p_items as {shopId:string;itemId:string;url:string}[];
        rows.set(current.workspaceId,items.map(item=>({id:randomUUID(),shop_id:item.shopId,item_id:item.itemId,short_link:item.url,created_at:new Date().toISOString()})));
        return {data:items.length,error:null};
      }
      if(name==="list_shopee_link_history") return {data:rows.get(current.workspaceId)??[],error:null};
      throw new Error("unexpected RPC");
    });
    admin.mockReturnValue({rpc});
    const [linkA,linkB]=await Promise.all([
      context.run(ctxA,()=>generateGarimpoAffiliateLinks({mode:"single",products:[{shopId:"777",itemId:"501"}]})),
      context.run(ctxB,()=>generateManualShopeeAffiliateLink({marketplace:"shopee",url:"https://shopee.com.br/product/777/501?affiliate=external"}))
    ]);
    expect(linkA).toMatchObject({status:"success",history:"saved",items:[{url:"https://s.shopee.com.br/individual-a"}]});
    expect(linkB).toMatchObject({status:"success",history:"saved",items:[{url:"https://s.shopee.com.br/individual-b"}]});
    const [historyA,historyB]=await Promise.all([context.run(ctxA,()=>listShopeeLinkHistoryForSession()),context.run(ctxB,()=>listShopeeLinkHistoryForSession())]);
    expect(historyA).toMatchObject({status:"success",items:[{url:"https://s.shopee.com.br/individual-a"}]});
    expect(historyB).toMatchObject({status:"success",items:[{url:"https://s.shopee.com.br/individual-b"}]});
    expect(JSON.stringify(historyA)).not.toContain("individual-b");
    expect(JSON.stringify(historyB)).not.toContain("individual-a");
    expect((await context.run(ctxB,()=>generateLegacyPersonalShopeeLink(input))).status).toBe("error");
    expect(fetcher).toHaveBeenCalledTimes(2);
    for(const [f,ws] of [[a,workspaceId],[b,wsB]] as const){
      expect(f.rpc.mock.calls.filter(([name])=>name==="consume_hub_action_rate_limit")).toEqual([
        ["consume_hub_action_rate_limit",expect.objectContaining({p_workspace_id:ws,p_action_key:"affiliate.shopee.link.generate"})]
      ]);
    }
    expect(rpc.mock.calls.map(([name])=>name).sort()).toEqual(["list_shopee_link_history","list_shopee_link_history","record_shopee_link_history","record_shopee_link_history"]);
  });
});
