import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPersonalShopeeLink } from "@/lib/affiliate/shopee-personal-link";

const vault = vi.hoisted(()=>vi.fn());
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
