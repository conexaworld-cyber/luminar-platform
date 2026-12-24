import { createHash } from "node:crypto";
import { describe,expect,it,vi } from "vitest";
import { createSyntheticFluxImageSubmit,createSimulatedFluxImagePilot,createFluxImagePoll,describeFluxImageRequest,FLUX_IMAGE_PROVIDER } from "@/lib/affiliate/media-flux-image";
import { verifyMediaOutcome, type MediaVerificationContext } from "@/lib/affiliate/media-outcome-verifier";

const claim={jobKey:"a".repeat(64),revision:2,claimToken:"4228f369-9a78-4238-81b9-b47f6087a35f",
  claimExpiresAt:"2099-01-01T00:00:00Z",actionKey:"affiliate.shopee.image.generate",
  productName:"Produto fictício",benefit:"Benefício informado",channel:"Shopee"};
const c:MediaVerificationContext={jobKey:claim.jobKey,fingerprint:"b".repeat(64),
  workspaceId:"033fb4b2-7e28-4654-a113-0ddffbb50e62",userId:"5ec3ceed-27be-40b1-9c1b-d5089ad3bad4",
  claimToken:claim.claimToken,provider:FLUX_IMAGE_PROVIDER,requestId:"6ec3ceed-27be-40b1-9c1b-d5089ad3bad4",
  format:"image",status:"dispatching",revision:2};
const assetUrl="https://v3b.fal.media/files/b/fixture.jpg";
const base="https://queue.fal.run/fal-ai/flux/requests/"+c.requestId;
const status=(value="COMPLETED",requestId=c.requestId)=>Response.json({status:value,request_id:requestId,response_url:"https://untrusted.invalid"});
const result=(url=assetUrl,unsafe=false)=>Response.json({images:[{url,width:576,height:1024,content_type:"image/jpeg"}],has_nsfw_concepts:[unsafe]});
const jpeg=()=>new Response(new Uint8Array([1,2,3,4]),{headers:{"content-type":"image/jpeg","content-length":"4"}});
function fixture(...responses:Response[]){
  const fetcher=vi.fn<typeof fetch>();
  for(const response of responses)fetcher.mockResolvedValueOnce(response);
  const facts={mime:"image/jpeg",width:576,height:1024,durationSeconds:null,approved:true};
  const inspect=vi.fn(async()=>facts);
  const store=vi.fn(async(_context:unknown,manifest:unknown,_bytes:Uint8Array)=>({assetId:(manifest as {assetId:string}).assetId,objectPath:"private"}));
  const poll=createFluxImagePoll({falKey:"fixture-only",fetcher,inspect,storage:{store}});
  return {poll,fetcher,inspect,store};
}
describe("FLUX image candidate, offline wire",()=>{
  it("requests one vertical image and uses the exact digest without exposing input",async()=>{
    const preview=describeFluxImageRequest(claim);
    expect(Object.keys(preview).sort()).toEqual(["jobKey","provider","requestSha256"]);
    const transport=vi.fn(async(request:Request)=>{
      expect(request.url).toBe("https://queue.fal.run/fal-ai/flux/schnell");
      expect(request.method).toBe("POST");
      expect(request.redirect).toBe("error");
      expect(request.headers.get("authorization")).toBe("Key fixture-only");
      expect(request.headers.get("X-Fal-No-Retry")).toBe("1");
      const raw=await request.text();
      expect(createHash("sha256").update(raw).digest("hex")).toBe(preview.requestSha256);
      expect(JSON.parse(raw)).toEqual({prompt:expect.stringContaining("Produto fictício"),image_size:{width:576,height:1024},
        num_inference_steps:4,num_images:1,enable_safety_checker:true,output_format:"jpeg",sync_mode:false});
      return Response.json({request_id:c.requestId,response_url:"https://untrusted.invalid"});
    });
    expect(await createSyntheticFluxImageSubmit(transport)(claim)).toEqual({request_id:c.requestId});
    expect(transport).toHaveBeenCalledOnce();
    expect(describeFluxImageRequest({...claim,benefit:"Alterado"}).requestSha256).not.toBe(preview.requestSha256);
  });
  it("rejects expired, video or untrusted additional claim fields before transport",async()=>{
    const transport=vi.fn(async()=>Response.json({request_id:c.requestId}));
    const submit=createSyntheticFluxImageSubmit(transport);
    for(const raw of [{...claim,claimExpiresAt:"2000-01-01T00:00:00Z"},
      {...claim,actionKey:"affiliate.shopee.video.grok_lite.generate"},{...claim,url:"https://attacker.invalid"}])
      await expect(submit(raw)).rejects.toThrow();
    expect(transport).not.toHaveBeenCalled();
  });
  it.each([()=>new Response("",{status:429}),()=>Response.redirect("https://untrusted.invalid"),
    ()=>Response.json({request_id:"../unsafe"}),()=>new Response("x".repeat(65537))])("rejects ambiguous replies without retry",async response=>{
    const transport=vi.fn(async()=>response());
    await expect(createSyntheticFluxImageSubmit(transport)(claim)).rejects.toThrow();
    expect(transport).toHaveBeenCalledOnce();
  });
});
describe("FLUX image candidate, private recovery",()=>{
  it("uses fixed queue endpoints, never sends the API key to CDN, stores only after approval",async()=>{
    const f=fixture(status(),result(),jpeg());
    const r=await f.poll(c);
    expect(r).toMatchObject({status:"succeeded",provider:FLUX_IMAGE_PROVIDER,requestId:c.requestId,byteLength:4,mime:"image/jpeg"});
    expect(f.fetcher).toHaveBeenNthCalledWith(1,base+"/status",expect.objectContaining({headers:{Authorization:"Key fixture-only"},redirect:"error"}));
    expect(f.fetcher).toHaveBeenNthCalledWith(2,base,expect.objectContaining({headers:{Authorization:"Key fixture-only"}}));
    expect(f.fetcher).toHaveBeenNthCalledWith(3,assetUrl,expect.objectContaining({headers:{},redirect:"error"}));
    expect(f.store).toHaveBeenCalledOnce();
    expect(f.store.mock.invocationCallOrder[0]).toBeGreaterThan(f.inspect.mock.invocationCallOrder[0]);
    expect(JSON.stringify(r)).not.toContain(assetUrl);
  });
  it("reuses the existing durable proof verifier with the immutable artifact",async()=>{
    const f=fixture(status(),result(),jpeg());
    const readPrivate=vi.fn(async()=>{
      const [,raw,bytes]=f.store.mock.calls[0];
      const m=raw as {assetId:string;outputId:string};
      return {jobKey:c.jobKey,workspaceId:c.workspaceId,userId:c.userId,
        outputId:m.outputId,assetId:m.assetId,isPrivate:true,immutable:true,bytes};
    });
    const proof=await verifyMediaOutcome(c,{poll:f.poll,readPrivate,inspect:f.inspect});
    expect(proof).toMatchObject({kind:"verified",proof:{p_key:c.jobKey,p_revision:2,p_claim:c.claimToken,
      p_outcome:"verified_output_stored"}});
    expect(f.inspect).toHaveBeenCalledTimes(2);
    expect(readPrivate).toHaveBeenCalledOnce();
  });
  it("keeps queued, failed and mismatched requests out of storage",async()=>{
    expect(await fixture(status("IN_QUEUE")).poll(c)).toMatchObject({status:"pending"});
    expect(await fixture(Response.json({status:"COMPLETED",request_id:c.requestId,error:"runner failed"})).poll(c)).toMatchObject({status:"unknown"});
    const f=fixture(status("COMPLETED",claim.claimToken));
    expect(await f.poll(c)).toMatchObject({status:"unknown"});
    expect(f.store).not.toHaveBeenCalled();
  });
  it.each(["http://v3b.fal.media/files/a.jpg","https://v3b.fal.media.evil.invalid/files/a.jpg",
    "https://127.0.0.1/files/a.jpg","https://v3b.fal.media/other/a.jpg","https://v3b.fal.media/files/a.mp4"])("rejects untrusted asset: %s",async url=>{
    const f=fixture(status(),result(url));expect(await f.poll(c)).toMatchObject({status:"unknown"});
    expect(f.fetcher).toHaveBeenCalledTimes(2);expect(f.store).not.toHaveBeenCalled();
  });
  it("rejects unsafe images, size or decoder disagreement and missing approval",async()=>{
    const flagged=fixture(status(),result(assetUrl,true));expect(await flagged.poll(c)).toMatchObject({status:"unknown"});
    expect(flagged.fetcher).toHaveBeenCalledTimes(2);
    const wrong=fixture(status(),result(),jpeg());wrong.inspect.mockResolvedValueOnce({mime:"image/jpeg",width:640,height:1024,durationSeconds:null,approved:true});
    expect(await wrong.poll(c)).toMatchObject({status:"unknown"});expect(wrong.store).not.toHaveBeenCalled();
    const no=fixture(status(),result(),jpeg());no.inspect.mockResolvedValueOnce({mime:"image/jpeg",width:576,height:1024,durationSeconds:null,approved:false});
    expect(await no.poll(c)).toMatchObject({status:"unknown"});expect(no.store).not.toHaveBeenCalled();
  });
  it("rejects an oversized CDN response before inspection",async()=>{
    const f=fixture(status(),result(),new Response(new Uint8Array([1]),{headers:{"content-type":"image/jpeg","content-length":String(11*1024*1024)}}));
    expect(await f.poll(c)).toMatchObject({status:"unknown"});expect(f.inspect).not.toHaveBeenCalled();expect(f.store).not.toHaveBeenCalled();
  });
});

describe("FLUX disposable admission",()=>{
  const scope={jobKey:claim.jobKey,claimToken:claim.claimToken,userId:c.userId};
  const config={mode:"simulation" as const,projectUrl:"http://127.0.0.1:54321",serviceCredential:"fixture-db",scope};
  it("does not touch any transport for invalid scope or rejected grant",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(false));
    const fixture=vi.fn(async()=>Response.json({request_id:c.requestId}));
    const pilot=createSimulatedFluxImagePilot({...config,fetcher,fixture});
    expect(await pilot({...claim,jobKey:"f".repeat(64)})).toEqual({kind:"deferred",reason:"invalid_claim"});
    expect(fetcher).not.toHaveBeenCalled();
    expect(await pilot(claim)).toEqual({kind:"deferred",reason:"not_admitted"});
    expect(fetcher).toHaveBeenCalledOnce();expect(fixture).not.toHaveBeenCalled();
    expect(()=>createSimulatedFluxImagePilot({...config,projectUrl:"https://example.invalid",fetcher,fixture})).toThrow();
  });
  it("records the exact raw receipt and never reports success on an uncertain binding",async()=>{
    const responseBody=JSON.stringify({request_id:c.requestId,ignored:"response evidence"});
    const fixture=vi.fn(async()=>new Response(responseBody));
    const fetcher=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(true)).mockResolvedValueOnce(Response.json(false))
      .mockResolvedValueOnce(Response.json(false));
    const pilot=createSimulatedFluxImagePilot({...config,fetcher,fixture});
    expect(await pilot(claim)).toEqual({kind:"deferred",reason:"receipt_unconfirmed"});
    const [url,init]=fetcher.mock.calls[1];
    expect(url).toBe(config.projectUrl+"/rest/v1/rpc/record_shopee_image_submission_receipt");
    expect(JSON.parse(String(init?.body))).toMatchObject({p_user:c.userId,p_key:claim.jobKey,p_claim:claim.claimToken,
      p_provider:FLUX_IMAGE_PROVIDER,p_request:c.requestId,p_response_sha:createHash("sha256").update(responseBody).digest("hex"),
      p_request_sha:describeFluxImageRequest(claim).requestSha256});
    expect(await pilot(claim)).toEqual({kind:"deferred",reason:"not_admitted"});
    expect(fixture).toHaveBeenCalledOnce();
  });
});
