import { describe, expect, it, vi } from "vitest";
import { createAccountVideoPilot, createVideoSubmissionRpc } from "@/lib/affiliate/media-video-submission-rpc";

const claim={jobKey:"a".repeat(64),revision:2,claimToken:"a4b58118-5190-4d0a-9b2f-81cf3b42bb00",
  claimExpiresAt:"2099-01-01T00:00:00Z",actionKey:"affiliate.shopee.video.grok_lite.generate",
  productName:"Produto sintético",benefit:"Benefício fictício",channel:"Shopee"};
const userId="a4b58118-5190-4d0a-9b2f-81cf3b42bb01";
const provider="grok-imagine-video-1.5-lite";
const scope={userId,jobKey:claim.jobKey,claimToken:claim.claimToken};
function config(){
  const calls:string[]=[];
  const fetcher=vi.fn<typeof fetch>(async (url,init)=>{
    const name=String(url).split("/").pop()!;
    calls.push(name);
    expect(String(url)).toBe("https://fixture.invalid/rest/v1/rpc/"+name);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("apikey")).toBe("fixture-secret");
    expect(JSON.parse(String(init?.body))).toMatchObject({p_user:userId,p_key:scope.jobKey,p_claim:scope.claimToken});
    return Response.json(name==="bind_shopee_account_video_dispatch"?false:true);
  });
  const transport=vi.fn(async(request:Request)=>{
    calls.push("provider");
    expect(request.url).toBe("https://api.grok.com/v1/videos/generations");
    expect(request.headers.get("authorization")).toBe("Bearer fixture-only");
    expect(await request.json()).toMatchObject({duration:8,aspect_ratio:"9:16",generate_audio:false});
    return Response.json({request_id:"fixture-request"});
  });
  return {calls,fetcher,transport,mode:"approved-pilot" as const,scope,
    projectUrl:"https://fixture.invalid",serviceCredential:"fixture-secret",credentials:{grokKey:"fixture-only"}};
}

describe("scoped account video pilot (offline only)",()=>{
  it("disabled mode does not require any credentials or create any intent",async()=>{
    expect(await createAccountVideoPilot({mode:"disabled"})(claim)).toEqual({kind:"disabled"});
  });
  it("uses scoped RPCs and journals before accepting the existing durable binding",async()=>{
    const c=config();
    expect(await createAccountVideoPilot(c)(claim)).toEqual({kind:"bound",provider,requestId:"fixture-request"});
    expect(c.calls).toEqual(["begin_shopee_account_video_dispatch","consume_shopee_video_submission_grant",
      "provider","record_shopee_video_submission_receipt","bind_shopee_account_video_dispatch"]);
    expect(c.transport).toHaveBeenCalledOnce();
  });
  it("missing selected credentials do not create a durable intent",async()=>{
    const c=config(),run=createAccountVideoPilot(c);
    expect(await run({...claim,actionKey:"affiliate.shopee.video.minimax.generate"})).toEqual({kind:"deferred",reason:"credential_unavailable"});
    expect(c.fetcher).not.toHaveBeenCalled();
    expect(c.transport).not.toHaveBeenCalled();
  });
  it("rejects mismatched claims before any database or provider call",async()=>{
    const c=config(),run=createAccountVideoPilot(c);
    expect(await run({...claim,jobKey:"b".repeat(64)})).toEqual({kind:"deferred",reason:"invalid_claim"});
    expect(await run({...claim,claimToken:userId})).toEqual({kind:"deferred",reason:"invalid_claim"});
    expect(c.fetcher).not.toHaveBeenCalled();
    expect(c.transport).not.toHaveBeenCalled();
  });
  it("never reports a local mismatch as an idempotent binding",async()=>{
    const c=config(),rpc=createVideoSubmissionRpc(c);
    await expect(rpc.bind("b".repeat(64),2,claim.claimToken,provider,"fixture-request")).rejects.toThrow("scope");
    await expect(rpc.begin(claim.jobKey,userId,provider)).rejects.toThrow("scope");
    expect(c.fetcher).not.toHaveBeenCalled();
  });
  it("a rejected account scope never contacts the provider",async()=>{
    const c=config();
    c.fetcher.mockResolvedValueOnce(new Response("",{status:403}));
    expect(await createAccountVideoPilot(c)(claim)).toEqual({kind:"deferred",reason:"intent_unconfirmed"});
    expect(c.transport).not.toHaveBeenCalled();
  });
  it("an existing dispatch never spends a second grant or submits again",async()=>{
    const c=config();
    c.fetcher.mockResolvedValueOnce(Response.json(false));
    expect(await createAccountVideoPilot(c)(claim)).toEqual({kind:"deferred",reason:"existing_intent"});
    expect(c.fetcher).toHaveBeenCalledOnce();
    expect(c.transport).not.toHaveBeenCalled();
  });
  it("no durable grant, no provider submission",async()=>{
    const c=config();
    c.fetcher.mockResolvedValueOnce(Response.json(true)).mockResolvedValueOnce(Response.json(false));
    expect(await createAccountVideoPilot(c)(claim)).toEqual({kind:"deferred",reason:"submission_unconfirmed"});
    expect(c.transport).not.toHaveBeenCalled();
  });
  it("unconfirmed receipt prevents a success result and final bind",async()=>{
    const c=config();
    c.fetcher.mockResolvedValueOnce(Response.json(true)).mockResolvedValueOnce(Response.json(true))
      .mockResolvedValueOnce(new Response("",{status:503}));
    expect(await createAccountVideoPilot(c)(claim)).toEqual({kind:"deferred",reason:"submission_unconfirmed"});
    expect(c.transport).toHaveBeenCalledOnce();
    expect(c.fetcher).toHaveBeenCalledTimes(3);
  });
});
