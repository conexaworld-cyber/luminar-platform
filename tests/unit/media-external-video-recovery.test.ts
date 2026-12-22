import { describe, expect, it, vi } from "vitest";
import { createExternalVideoPoll, createExternalVideoRecoveryWorker } from "@/lib/affiliate/media-external-video-recovery";
import type { MediaVerificationContext } from "@/lib/affiliate/media-outcome-verifier";

const c: MediaVerificationContext = {jobKey:"a".repeat(64),fingerprint:"b".repeat(64),
  workspaceId:"033fb4b2-7e28-4654-a113-0ddffbb50e62",userId:"5ec3ceed-27be-40b1-9c1b-d5089ad3bad4",
  claimToken:"4228f369-9a78-4238-81b9-b47f6087a35f",provider:"grok-imagine-video-1.5-lite",
  requestId:"request-123",format:"video",status:"dispatching",revision:2};
const fal = {...c,provider:"fal-minimax-h3-max"};
const grokUrl="https://vidgen.x.ai/xai-vidgen-bucket/fixture.mp4?signature=synthetic";
const falUrl="https://v3b.fal.media/files/b/fixture.mp4";
const model = "grok-imagine-video-1.5-lite";
const grokDone = (url = grokUrl) => ({status:"done",model,video:{url,respect_moderation:true}});
const facts = {mime:"video/mp4",width:432,height:768,durationSeconds:8,approved:true};
const video = () => new Response(new Uint8Array([1,2,3,4]),{headers:{"content-type":"video/mp4","content-length":"4"}});
const json = (value:unknown) => Response.json(value);
function fixture(...responses:Response[]) {
  const fetcher=vi.fn<typeof fetch>();
  for (const response of responses) fetcher.mockResolvedValueOnce(response);
  const store=vi.fn(async (_context:unknown,manifest: unknown,_bytes:Uint8Array) => ({assetId:(manifest as {assetId:string}).assetId,objectPath:"private"}));
  const inspect=vi.fn(async () => facts);
  const poll=createExternalVideoPoll({credentials:{grokKey:"test-grok",falKey:"test-fal"},storage:{store},inspect,fetcher});
  return {poll,fetcher,store,inspect};
}
describe("external video recovery boundary", () => {
  it("downloads only from fixed Grok CDN, checks bytes and registers before returning a bound receipt",async()=>{
    const f=fixture(json(grokDone()),video());
    const result=await f.poll(c);
    expect(result).toMatchObject({status:"succeeded",jobKey:c.jobKey,requestId:c.requestId,
      provider:c.provider,byteLength:4,mime:"video/mp4"});
    expect(f.fetcher).toHaveBeenNthCalledWith(1,"https://api.grok.com/v1/videos/request-123",
      expect.objectContaining({method:"GET",redirect:"error",headers:{Authorization:"Bearer test-grok"}}));
    expect(f.fetcher).toHaveBeenNthCalledWith(2,grokUrl,expect.objectContaining({headers:{},redirect:"error",credentials:"omit",referrerPolicy:"no-referrer"}));
    expect(f.store).toHaveBeenCalledOnce();
    expect(f.store.mock.invocationCallOrder[0]).toBeGreaterThan(f.inspect.mock.invocationCallOrder[0]);
    expect(JSON.stringify(result)).not.toContain("signature");
  });
  it("uses fixed fal status and result endpoints, ignores returned URL hints",async()=>{
    const f=fixture(json({status:"COMPLETED",request_id:c.requestId,response_url:"https://evil.test"}),
      json({video:{url:falUrl,content_type:"video/mp4",file_size:4}}),video());
    expect(await f.poll(fal)).toMatchObject({status:"succeeded",provider:fal.provider});
    const base="https://queue.fal.run/minimax/h3-max/requests/request-123";
    expect(f.fetcher).toHaveBeenNthCalledWith(1,base+"/status",expect.objectContaining({headers:{Authorization:"Key test-fal"}}));
    expect(f.fetcher).toHaveBeenNthCalledWith(2,base,expect.objectContaining({headers:{Authorization:"Key test-fal"}}));
    expect(f.fetcher).toHaveBeenNthCalledWith(3,falUrl,expect.objectContaining({headers:{}}));
  });
  it.each(["http://vidgen.x.ai/xai-vidgen-bucket/a.mp4","https://vidgen.x.ai.evil.test/xai-vidgen-bucket/a.mp4",
    "https://user:pass@vidgen.x.ai/xai-vidgen-bucket/a.mp4","https://vidgen.x.ai:8443/xai-vidgen-bucket/a.mp4",
    "https://vidgen.x.ai/other/a.mp4","https://127.0.0.1/a.mp4","https://v3b.fal.media/files/a.mp4"])(
    "rejects unapproved asset %s",async url=>{
      const f=fixture(json(grokDone(url)));
      expect(await f.poll(c)).toMatchObject({status:"unknown"});
      expect(f.fetcher).toHaveBeenCalledOnce(); expect(f.store).not.toHaveBeenCalled();
    });
  it("rejects mismatched fal status or result identity",async()=>{
    const f=fixture(json({status:"COMPLETED",request_id:"wrong"}));
    expect(await f.poll(fal)).toMatchObject({status:"unknown"});
    expect(f.fetcher).toHaveBeenCalledOnce();
    const g=fixture(json({status:"COMPLETED",request_id:c.requestId}),json({request_id:"wrong",video:{url:falUrl,content_type:"video/mp4"}}));
    expect(await g.poll(fal)).toMatchObject({status:"unknown"});
    expect(g.fetcher).toHaveBeenCalledTimes(2);
  });
  it("does not turn pending, failure or provider moderation into settlement",async()=>{
    expect(await fixture(json({status:"pending"})).poll(c)).toMatchObject({status:"pending"});
    expect(await fixture(json({status:"failed"})).poll(c)).toMatchObject({status:"unknown"});
    expect(await fixture(json({...grokDone(),video:{url:grokUrl,respect_moderation:false}})).poll(c)).toMatchObject({status:"unknown"});
    expect(await fixture(json({...grokDone(),model:"other"})).poll(c)).toMatchObject({status:"unknown"});
  });
  it("rejects invalid context before fetching",async()=>{
    const f=fixture();
    await expect(f.poll({...c,requestId:"../evil"})).rejects.toThrow("Invalid external video context");
    expect(f.fetcher).not.toHaveBeenCalled();
  });
  it("rejects redirects, incorrect MIME and mismatched byte count",async()=>{
    for (const response of [Response.redirect(grokUrl),new Response("x",{headers:{"content-type":"text/html"}}),
      new Response(new Uint8Array([1]),{headers:{"content-type":"video/mp4","content-length":"3"}})]) {
      const f=fixture(json(grokDone()),response);
      expect(await f.poll(c)).toMatchObject({status:"unknown"}); expect(f.store).not.toHaveBeenCalled();
    }
  });
  it("caps response bytes before storage even without length",async()=>{
    const big=new Response(new ReadableStream({start(controller){const chunk=new Uint8Array(1024*1024);
      for(let i=0;i<51;i++)controller.enqueue(chunk); controller.close();}}),{headers:{"content-type":"video/mp4"}});
    const f=fixture(json(grokDone()),big);
    expect(await f.poll(c)).toMatchObject({status:"unknown"});
    expect(f.inspect).not.toHaveBeenCalled(); expect(f.store).not.toHaveBeenCalled();
  });
  it.each([{durationSeconds:10},{width:720},{approved:false}])("holds unapproved output %j",async change=>{
    const f=fixture(json(grokDone()),video());
    f.inspect.mockResolvedValueOnce({...facts,...change});
    expect(await f.poll(c)).toMatchObject({status:"unknown"});
    expect(f.store).not.toHaveBeenCalled();
  });
  it("has a stable manifest on replay and holds if write confirmation is lost",async()=>{
    const f=fixture(json(grokDone()),video(),json(grokDone()),video(),json(grokDone()),video());
    f.store.mockRejectedValueOnce(new Error("uncertain"));
    expect(await f.poll(c)).toMatchObject({status:"unknown"});
    expect(await f.poll(c)).toMatchObject({status:"succeeded"});
    expect(await f.poll(c)).toMatchObject({status:"succeeded"});
    expect(f.store.mock.calls[0][1]).toEqual(f.store.mock.calls[1][1]);
    expect(f.store.mock.calls[1][1]).toEqual(f.store.mock.calls[2][1]);
  });
  it("composes the real recovery coordinator, verifies private bytes before proof and settlement",async()=>{
    const f=fixture(json(grokDone()),video());
    const readPrivate=vi.fn(async () => {
      const manifest=f.store.mock.calls[0][1] as {assetId:string;outputId?:string};
      return {jobKey:c.jobKey,workspaceId:c.workspaceId,userId:c.userId,assetId:manifest.assetId,
        outputId:manifest.outputId,isPrivate:true,immutable:true,bytes:new Uint8Array([1,2,3,4])};
    });
    const rpc={load:vi.fn(async()=>({kind:"verify",context:c})),record:vi.fn(async()=>"capture_pending"),settle:vi.fn(async()=>"succeeded")};
    const worker=createExternalVideoRecoveryWorker({rpc,storage:{store:f.store,readPrivate},inspect:f.inspect,
      credentials:{grokKey:"test-grok"},fetcher:f.fetcher});
    expect(await worker(c.jobKey)).toEqual({kind:"confirmed",status:"succeeded"});
    expect(f.inspect).toHaveBeenCalledTimes(2);
    expect(rpc.record).toHaveBeenCalledWith(expect.objectContaining({p_key:c.jobKey,p_outcome:"verified_output_stored"}));
    expect(rpc.settle).toHaveBeenCalledWith(c.jobKey,3);
    expect(rpc.record.mock.invocationCallOrder[0]).toBeGreaterThan(readPrivate.mock.invocationCallOrder[0]);
  });
  it("pending recovery never writes proof or settles",async()=>{
    const f=fixture(json({status:"pending"}));
    const readPrivate=vi.fn();
    const rpc={load:vi.fn(async()=>({kind:"verify",context:c})),record:vi.fn(),settle:vi.fn()};
    const worker=createExternalVideoRecoveryWorker({rpc,storage:{store:f.store,readPrivate},inspect:f.inspect,
      credentials:{grokKey:"test-grok"},fetcher:f.fetcher});
    expect(await worker(c.jobKey)).toEqual({kind:"deferred",reason:"result_pending"});
    expect(rpc.record).not.toHaveBeenCalled(); expect(rpc.settle).not.toHaveBeenCalled();
  });
});
