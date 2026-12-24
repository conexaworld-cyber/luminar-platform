import { describe, expect, it, vi } from "vitest";
import { createFalVideoCallbackRpc, ingestFalVideoCallback } from "@/lib/affiliate/media-fal-callback-ingress";

const evidence={provider:"fal" as const,requestId:"fixture-1",bodySha256:"a".repeat(64),evidenceSha256:"b".repeat(64)};
const matched={kind:"recorded",jobKey:"c".repeat(64),userId:"ab100000-0000-4000-8000-000000000001",requestId:evidence.requestId};
const input=[new Headers(),new Uint8Array([1])] as const;
function ports(){
  return {
    verify:vi.fn(async()=>({kind:"authenticated_candidate" as const,evidence})),
    record:vi.fn<(_:typeof evidence)=>Promise<unknown>>(async()=>matched),
    wake:vi.fn(async()=>true),
  };
}
describe("fal callback ingress",()=>{
  it("wakes only the account and job returned by durable registry",async()=>{
    const p=ports();
    expect(await ingestFalVideoCallback(...input,p)).toEqual({kind:"wake_acknowledged"});
    expect(p.record).toHaveBeenCalledWith(evidence);
    expect(p.wake).toHaveBeenCalledWith({kind:"account-video-recovery",userId:matched.userId,jobKey:matched.jobKey});
  });
  it.each(["unmatched","inactive","conflict"])("does not wake for %s",async kind=>{
    const p=ports();p.record.mockResolvedValue({kind});
    expect(await ingestFalVideoCallback(...input,p)).toEqual({kind});
    expect(p.wake).not.toHaveBeenCalled();
  });
  it("does not wake after a mismatched ID or uncertain write",async()=>{
    const p=ports();p.record.mockResolvedValueOnce({...matched,requestId:"wrong"}).mockRejectedValueOnce(new Error("lost"));
    expect(await ingestFalVideoCallback(...input,p)).toEqual({kind:"unconfirmed"});
    expect(await ingestFalVideoCallback(...input,p)).toEqual({kind:"unconfirmed"});
    expect(p.wake).not.toHaveBeenCalled();
  });
  it("replays a verified receipt after a lost wake without changing target",async()=>{
    const p=ports();p.wake.mockRejectedValueOnce(new Error("lost"));
    expect(await ingestFalVideoCallback(...input,p)).toEqual({kind:"wake_unconfirmed"});
    p.record.mockResolvedValue({...matched,kind:"duplicate"});
    expect(await ingestFalVideoCallback(...input,p)).toEqual({kind:"wake_acknowledged"});
    expect(p.wake.mock.calls[0]).toEqual(p.wake.mock.calls[1]);
  });
  it("does not touch storage after failed authentication",async()=>{
    const p=ports();p.verify.mockRejectedValue(new Error("unverified"));
    expect(await ingestFalVideoCallback(...input,p)).toEqual({kind:"unverified"});
    expect(p.record).not.toHaveBeenCalled();
    expect(p.wake).not.toHaveBeenCalled();
  });
  it("sends only the provider receipt digests to the private RPC",async()=>{
    const fetcher=vi.fn<typeof fetch>(async()=>Response.json(matched));
    const record=createFalVideoCallbackRpc({projectUrl:"http://127.0.0.1:54321",serviceCredential:"fixture-only",fetcher});
    expect(await record(evidence)).toEqual(matched);
    expect(fetcher).toHaveBeenCalledWith("http://127.0.0.1:54321/rest/v1/rpc/record_shopee_fal_video_callback",
      expect.objectContaining({method:"POST",redirect:"error",body:JSON.stringify({
        p_request:evidence.requestId,p_body_sha:evidence.bodySha256,p_evidence_sha:evidence.evidenceSha256,
      })}));
  });
});
