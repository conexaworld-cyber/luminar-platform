import { afterEach, describe, expect, it, vi } from "vitest";
import { createAccountStudioRecoveryWorker } from "@/lib/affiliate/media-studio-recovery";
import type { MediaVerificationContext } from "@/lib/affiliate/media-outcome-verifier";

const account="ca000000-0000-4000-8000-000000000001";
const other="ca000000-0000-4000-8000-000000000002";
const jobKey="a".repeat(64);
const requestId="ca000000-0000-4000-8000-000000000003";
const base="http://127.0.0.1:54321";
const context:MediaVerificationContext={
  jobKey,fingerprint:"b".repeat(64),workspaceId:other,userId:account,
  claimToken:"ca000000-0000-4000-8000-000000000004",provider:"fal-flux-schnell",requestId,
  format:"image",status:"dispatching",revision:2,
};
const config={mode:"isolated-recovery" as const,projectUrl:base,serviceCredential:"fixture-db",userId:account};
afterEach(()=>{vi.unstubAllGlobals();});

function fixture(snapshot:unknown,providerResponse=()=>Response.json({request_id:requestId,status:"IN_QUEUE"})){
  const db=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(snapshot));
  const fixtureFetch=vi.fn<typeof fetch>().mockImplementation(async()=>providerResponse());
  const moderate=vi.fn(async()=>{throw new Error("No approval for unrecognized bytes");});
  vi.stubGlobal("fetch",db);
  const worker=createAccountStudioRecoveryWorker({...config,fixtureFetch,moderate});
  return {db,fixtureFetch,moderate,worker};
}
describe("isolated account Studio recovery composition",()=>{
  it("is disabled without any external calls and rejects hosted DB configuration",async()=>{
    const {db,fixtureFetch,moderate}=fixture(null);
    expect(await createAccountStudioRecoveryWorker({mode:"disabled"})(jobKey)).toEqual({kind:"disabled"});
    expect(()=>createAccountStudioRecoveryWorker({...config,projectUrl:"https://example.invalid",fixtureFetch,moderate})).toThrow();
    expect(db).not.toHaveBeenCalled();expect(fixtureFetch).not.toHaveBeenCalled();
  });
  it.each([
    ["fal-flux-schnell","image","https://queue.fal.run/fal-ai/flux/requests/"+requestId+"/status","Key fixture-only"],
    ["fal-minimax-h3-max","video","https://queue.fal.run/minimax/h3-max/requests/"+requestId+"/status","Key fixture-only"],
    ["grok-imagine-video-1.5-lite","video","https://api.grok.com/v1/videos/"+requestId,"Bearer fixture-only"],
  ] as const)("selects %s only from its scoped durable snapshot",async(provider,format,url,Authorization)=>{
    const {db,fixtureFetch,moderate,worker}=fixture({kind:"verify",context:{...context,provider,format}},
      ()=>Response.json({request_id:requestId,status:provider==="grok-imagine-video-1.5-lite"?"pending":"IN_QUEUE"}));
    expect(await worker(jobKey)).toEqual({kind:"deferred",reason:"result_pending"});
    expect(db).toHaveBeenCalledTimes(1);
    expect(db).toHaveBeenCalledWith(base+"/rest/v1/rpc/get_shopee_media_account_recovery_snapshot",
      expect.objectContaining({body:JSON.stringify({p_user:account,p_key:jobKey}),method:"POST",redirect:"error"}));
    expect(fixtureFetch).toHaveBeenCalledTimes(1);
    expect(fixtureFetch).toHaveBeenCalledWith(url,expect.objectContaining({method:"GET",headers:{Authorization},redirect:"error"}));
    expect(moderate).not.toHaveBeenCalled();
  });
  it.each([
    {...context,userId:other},
    {...context,format:"video"},
    {...context,provider:"unrecognized"},
    {...context,provider:"fal-minimax-h3-max",format:"image"},
  ])("rejects mismatched account or engine with no provider I/O",async wrong=>{
    const {db,fixtureFetch,moderate,worker}=fixture({kind:"verify",context:wrong});
    expect(await worker(jobKey)).toEqual({kind:"deferred",reason:"provider_unavailable"});
    expect(db).toHaveBeenCalledTimes(1);expect(fixtureFetch).not.toHaveBeenCalled();expect(moderate).not.toHaveBeenCalled();
  });
  it("does not fall back after a provider error or unknown result",async()=>{
    const {db,fixtureFetch,worker}=fixture({kind:"verify",context},()=>new Response("unavailable",{status:503}));
    expect(await worker(jobKey)).toEqual({kind:"deferred",reason:"result_unknown"});
    expect(fixtureFetch).toHaveBeenCalledTimes(1);expect(db).toHaveBeenCalledTimes(1);
  });
  it("allows B to recover while A is awaiting a provider result",async()=>{
    const bJob="c".repeat(64),bRequest="ca000000-0000-4000-8000-000000000005";
    const db=vi.fn<typeof fetch>(async(_url,init)=>{
      const {p_user,p_key}=JSON.parse(String(init?.body));
      const isA=p_user===account&&p_key===jobKey;
      const isB=p_user===other&&p_key===bJob;
      return Response.json(isA||isB?{kind:"verify",context:{...context,userId:p_user,jobKey:p_key,requestId:isA?requestId:bRequest}}:null);
    });
    vi.stubGlobal("fetch",db);
    let markStarted!:()=>void,release!:()=>void;
    const started=new Promise<void>(r=>{markStarted=r;});
    const held=new Promise<void>(r=>{release=r;});
    const moderate=vi.fn(async()=>{throw new Error("No approval");});
    const aFetch=vi.fn<typeof fetch>(async()=>{markStarted();await held;return Response.json({request_id:requestId,status:"IN_QUEUE"});});
    const bFetch=vi.fn<typeof fetch>(async()=>Response.json({request_id:bRequest,status:"IN_QUEUE"}));
    const a=createAccountStudioRecoveryWorker({...config,fixtureFetch:aFetch,moderate});
    const b=createAccountStudioRecoveryWorker({...config,userId:other,fixtureFetch:bFetch,moderate});
    const running=a(jobKey);
    try{
      await started;
      expect(await b(bJob)).toEqual({kind:"deferred",reason:"result_pending"});
      expect(db).toHaveBeenCalledTimes(2);expect(bFetch).toHaveBeenCalledTimes(1);
    }finally{release();}
    expect(await running).toEqual({kind:"deferred",reason:"result_pending"});
    expect(moderate).not.toHaveBeenCalled();
  });
  it("settles a durable capture without calling any engine",async()=>{
    const {db,fixtureFetch,moderate,worker}=fixture({kind:"settle",job:{jobKey,status:"capture_pending",revision:3,releaseOutcome:null}});
    db.mockResolvedValueOnce(Response.json("succeeded"));
    expect(await worker(jobKey)).toEqual({kind:"confirmed",status:"succeeded"});
    expect(db).toHaveBeenNthCalledWith(2,base+"/rest/v1/rpc/settle_shopee_media_job",
      expect.objectContaining({body:JSON.stringify({p_key:jobKey,p_revision:3})}));
    expect(fixtureFetch).not.toHaveBeenCalled();expect(moderate).not.toHaveBeenCalled();
  });
  it("does not query invalid or foreign job snapshots",async()=>{
    const {db,fixtureFetch,worker}=fixture(null);
    expect(await worker("invalid")).toEqual({kind:"deferred",reason:"invalid_key"});
    expect(db).not.toHaveBeenCalled();
    expect(await worker(jobKey)).toEqual({kind:"deferred",reason:"invalid_snapshot"});
    expect(fixtureFetch).not.toHaveBeenCalled();
  });
});
