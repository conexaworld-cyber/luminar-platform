import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enrollShopeeAffiliateForSession, resolveShopeeEnrollmentAccess, SHOPEE_ENROLLMENT_ACTION } from "@/lib/affiliate/shopee-enrollment-session";

const mocks=vi.hoisted(()=>({
  gate:vi.fn(),client:vi.fn(),cookies:vi.fn(),docs:vi.fn(),admin:vi.fn(),write:vi.fn()
}));
vi.mock("@/lib/supabase/config",()=>({isAffiliateLinksLocalEnabled:mocks.gate}));
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:mocks.client}));
vi.mock("next/headers",()=>({cookies:mocks.cookies}));
vi.mock("@/lib/legal/legal-documents",()=>({getCurrentLegalDocuments:mocks.docs}));
vi.mock("@/lib/supabase/admin",()=>({createSupabaseAdminClient:mocks.admin}));

const now="2026-12-27T10:00:00.000Z";
const timestamp=Math.floor(Date.parse(now)/1000);
const identity={userId:"a0000000-0000-4000-8000-000000000001",workspaceId:"a0000000-0000-4000-8000-000000000002",sessionId:"a0000000-0000-4000-8000-000000000003"};
const alternate={userId:"b0000000-0000-4000-8000-000000000001",workspaceId:"b0000000-0000-4000-8000-000000000002",sessionId:"b0000000-0000-4000-8000-000000000003"};
const docs=[{id:"terms",document_type:"terms_of_use"},{id:"privacy",document_type:"privacy_notice"}];
const credentials={appId:"fixture-affiliate-app",secret:"fixture-affiliate-secret"};
const getProof=(scope:typeof identity, app=credentials.appId)=>({...scope,affiliateId:scope===identity?"fixture-affiliate-a":"fixture-affiliate-b",appFingerprint:createHash("sha256").update(app).digest("hex"),verifiedAt:now,capability:"affiliate.shopee.link.generate"});

type Row=Record<string,unknown>;
function fixture(scope=identity) {
  const claims={sub:scope.userId,session_id:scope.sessionId,role:"authenticated",exp:timestamp+3600,is_anonymous:false};
  const getSession=vi.fn(async()=>({data:{session:{access_token:"fixture-access-token",user:{id:alternate.userId}}},error:null}));
  const getClaims=vi.fn(async (_token:string)=>({data:{claims},error:null}));
  const getUser=vi.fn(async (_token:string)=>({data:{user:{id:scope.userId,email_confirmed_at:now,is_anonymous:false}},error:null}));
  const tables:Record<string,Row[]>={
    user_legal_acceptances:[{user_id:scope.userId,document_version_id:"terms",action_type:"accepted_terms"},{user_id:scope.userId,document_version_id:"privacy",action_type:"acknowledged_privacy"}],
    workspace_members:[{user_id:scope.userId,workspace_id:scope.workspaceId,role:"owner",status:"active"}],
    workspaces:[{id:scope.workspaceId,created_by:scope.userId,workspace_type:"personal"}],
    workspace_hub_entitlements:[{workspace_id:scope.workspaceId,hub_key:"affiliate",status:"active",plan_code:"fixture",starts_at:null,ends_at:null}]
  };
  const from=vi.fn((table:string)=>{
    let rows=tables[table]??[], columns:string[]=[];
    function project(){return rows.map(row=>Object.fromEntries(columns.map(c=>[c,row[c]])));}
    const q={
      select:(value:string)=>{columns=value.split(",");return q;},
      eq:(key:string,value:unknown)=>{rows=rows.filter(row=>row[key]===value);return q;},
      in:(key:string,values:unknown[])=>{rows=rows.filter(row=>values.includes(row[key]));return q;},
      maybeSingle:async()=>({data:project().length===1?project()[0]:null,error:null}),
      then:(resolve:(value:unknown)=>void)=>resolve({data:project(),error:null})
    };
    return q;
  });
  const rpc=vi.fn(async (_name:string,_args:Record<string,unknown>)=>({data:true,error:null}));
  const client={auth:{getSession,getClaims,getUser},from,rpc};
  mocks.client.mockResolvedValue(client);
  mocks.cookies.mockResolvedValue({get:(key:string)=>key==="luminar_affiliate_workspace"?{value:scope.workspaceId}:undefined});
  return {client,tables,claims,getSession,getClaims,getUser,from,rpc};
}
beforeEach(()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date(now));
  mocks.gate.mockReturnValue(true);mocks.docs.mockResolvedValue(docs);
  mocks.admin.mockReturnValue({rpc:mocks.write});mocks.write.mockResolvedValue({data:alternate.workspaceId,error:null});
});
afterEach(()=>{vi.resetAllMocks();vi.unstubAllEnvs();vi.useRealTimers();});

describe("resolve authenticated Shopee enrollment scope",()=>{
  it("uses the same verified token for claims and Auth user, ignoring cookie user identity",async()=>{
    const f=fixture();
    expect(await resolveShopeeEnrollmentAccess()).toEqual({identity,client:f.client});
    expect(f.getClaims).toHaveBeenCalledExactlyOnceWith("fixture-access-token");
    expect(f.getUser).toHaveBeenCalledExactlyOnceWith("fixture-access-token");
  });
  it("does not create an Auth client with the hosted gate closed",async()=>{
    mocks.gate.mockReturnValue(false);
    expect(await resolveShopeeEnrollmentAccess()).toBeNull();expect(mocks.client).not.toHaveBeenCalled();
  });
  it.each([
    {sub:alternate.userId},{session_id:"invalid"},{role:"service_role"},{exp:timestamp},{is_anonymous:true}
  ])("rejects mismatched or invalid verified claims %j",async changed=>{
    const f=fixture();Object.assign(f.claims,changed);
    expect(await resolveShopeeEnrollmentAccess()).toBeNull();expect(f.from).not.toHaveBeenCalled();
  });
  it("rejects an unconfirmed user or missing token",async()=>{
    const f=fixture();
    f.getUser.mockResolvedValueOnce({data:{user:{id:identity.userId,email_confirmed_at:"",is_anonymous:false}},error:null});
    expect(await resolveShopeeEnrollmentAccess()).toBeNull();
    f.getSession.mockRejectedValueOnce(new Error("missing"));
    expect(await resolveShopeeEnrollmentAccess()).toBeNull();
  });
  it.each([
    ["user_legal_acceptances","user_id",alternate.userId],
    ["workspace_members","role","admin"],["workspace_members","status","suspended"],
    ["workspaces","workspace_type","team"],["workspaces","created_by",alternate.userId],
    ["workspace_hub_entitlements","hub_key","seller"],["workspace_hub_entitlements","status","suspended"],
    ["workspace_hub_entitlements","starts_at","2027-01-01T00:00:00Z"],
    ["workspace_hub_entitlements","ends_at",now],["workspace_hub_entitlements","ends_at","not-a-date"]
  ])("rejects unauthorized %s / %s",async (table,key,value)=>{
    const f=fixture();f.tables[table][0][key]=value;
    expect(await resolveShopeeEnrollmentAccess()).toBeNull();
  });
  it("rejects a foreign selector, and ambiguous default selection",async()=>{
    const f=fixture();
    mocks.cookies.mockResolvedValueOnce({get:()=>({value:alternate.workspaceId})});
    expect(await resolveShopeeEnrollmentAccess()).toBeNull();
    f.tables.workspace_members.push({user_id:identity.userId,workspace_id:alternate.workspaceId,role:"owner",status:"active"});
    mocks.cookies.mockResolvedValueOnce({get:()=>undefined});
    expect(await resolveShopeeEnrollmentAccess()).toBeNull();
  });
  it("allows a single personal workspace without a selection cookie",async()=>{
    fixture();mocks.cookies.mockResolvedValueOnce({get:()=>undefined});
    expect((await resolveShopeeEnrollmentAccess())?.identity).toEqual(identity);
  });
});

describe("session-bound enrollment and independent quota",()=>{
  it("resolves separate accounts and consumes one enrollment attempt per attempt before any verifier",async()=>{
    const a=fixture(), verifyA=vi.fn(async()=>getProof(identity));
    expect(await enrollShopeeAffiliateForSession(credentials,verifyA)).toEqual({status:"enrolled"});
    const credentialsB={appId:"fixture-affiliate-app-b",secret:"fixture-affiliate-secret-b"};
    const b=fixture(alternate), verifyB=vi.fn(async()=>getProof(alternate,credentialsB.appId));
    expect(await enrollShopeeAffiliateForSession(credentialsB,verifyB)).toEqual({status:"enrolled"});
    for(const [f,scope] of [[a,identity],[b,alternate]] as const){
      expect(f.rpc).toHaveBeenCalledExactlyOnceWith("consume_hub_action_rate_limit",{
        p_workspace_id:scope.workspaceId,p_hub_key:"affiliate",p_action_key:SHOPEE_ENROLLMENT_ACTION,p_request_id:expect.any(String)
      });
    }
    expect(a.rpc.mock.invocationCallOrder[0]).toBeLessThan(verifyA.mock.invocationCallOrder[0]);
    expect(b.rpc.mock.invocationCallOrder[0]).toBeLessThan(verifyB.mock.invocationCallOrder[0]);
    expect(mocks.write).toHaveBeenNthCalledWith(1,"enroll_verified_shopee_affiliate",expect.objectContaining({p_actor_id:identity.userId,p_session_id:identity.sessionId}));
    expect(mocks.write).toHaveBeenNthCalledWith(2,"enroll_verified_shopee_affiliate",expect.objectContaining({p_actor_id:alternate.userId,p_session_id:alternate.sessionId}));
  });
  it("denies unavailable quota and never verifies or writes",async()=>{
    const f=fixture();f.rpc.mockResolvedValueOnce({data:false,error:null});
    const verify=vi.fn(async()=>getProof(identity));
    expect(await enrollShopeeAffiliateForSession(credentials,verify)).toEqual({status:"blocked",reason:"rate-limit"});
    f.rpc.mockRejectedValueOnce(new Error("policy missing"));
    expect(await enrollShopeeAffiliateForSession(credentials,verify)).toEqual({status:"blocked",reason:"rate-limit"});
    expect(verify).not.toHaveBeenCalled();expect(mocks.write).not.toHaveBeenCalled();
  });
  it("stops when the session changes while verifying, even when the provider returned valid proof",async()=>{
    fixture();
    const verify=vi.fn(async()=>{fixture(alternate);return getProof(identity);});
    expect(await enrollShopeeAffiliateForSession(credentials,verify)).toEqual({status:"blocked",reason:"denied"});
    expect(mocks.write).not.toHaveBeenCalled();
  });
  it("does not even resolve the session when official verifier is missing",async()=>{
    fixture();
    expect(await enrollShopeeAffiliateForSession(credentials)).toEqual({status:"blocked",reason:"unavailable"});
    expect(mocks.client).not.toHaveBeenCalled();expect(mocks.admin).not.toHaveBeenCalled();
  });
});
