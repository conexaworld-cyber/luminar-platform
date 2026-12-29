import { describe, expect, it, vi } from "vitest";
import { createDurableFalBillingRead } from "@/lib/affiliate/media-fal-durable-billing-read";
const reference={
  readId:"123e4567-e89b-42d3-a456-426614174000",jobKey:"a".repeat(64),
  userId:"123e4567-e89b-42d3-a456-426614174001",projectRef:"a".repeat(20),billingScopeSha256:"b".repeat(64),
};
const context={jobKey:reference.jobKey,billingScopeSha256:reference.billingScopeSha256,
  requestSha256:"c".repeat(64),provider:"fal-minimax-h3-max",requestId:"fixture-id",
  start:"2026-12-29T00:00:00Z",end:"2026-12-30T00:00:00Z",maximumMicros:1234};
const credential={preset:"BILLING" as const,scopeSha256:reference.billingScopeSha256,key:"fixture-only"};
function setup(loadContext=vi.fn(async (ref:unknown,signal:AbortSignal):Promise<unknown>=>ref&&!signal.aborted?context:null),ref=reference,creds=credential){
  const transport=vi.fn(async (r:Request)=>{
    const response=new Response(JSON.stringify({billing_events:[{request_id:context.requestId,
      endpoint_id:"minimax/h3-max/text-to-video",timestamp:context.start,cost_total:0.001,cost_estimate_nano_usd:1000000}],
      next_cursor:null,has_more:false}),{headers:{"content-type":"application/json"}});
    Object.defineProperty(response,"url",{value:r.url});
    return response;
  });
  return {loadContext,transport,read:createDurableFalBillingRead({mode:"isolated-read-only",reference:ref,credential:creds,loadContext,transport})};
}
describe("durable fal billing read",()=>{
  it("uses only the private exact persisted reference and context",async()=>{
    const s=setup();
    const r=await s.read();
    expect(s.loadContext).toHaveBeenCalledTimes(1);
    expect(s.loadContext.mock.calls[0][0]).toEqual(reference);
    expect(Object.isFrozen(s.loadContext.mock.calls[0][0])).toBe(true);
    expect(s.transport).toHaveBeenCalledTimes(1);
    expect(new URL(s.transport.mock.calls[0][0].url).searchParams.get("request_id")).toBe(context.requestId);
    expect(r).toMatchObject({kind:"inspected",sourceAuthenticated:false,canRecordReview:false,
      evidence:{kind:"candidate",jobKey:reference.jobKey,requestSha256:context.requestSha256,maximumMicros:1234}});
  });
  it("never invokes the ports when disabled, reference invalid or credential scope mismatched",async()=>{
    expect(await createDurableFalBillingRead({mode:"disabled"})()).toMatchObject({reason:"disabled"});
    const invalid=setup(undefined,{...reference,readId:"wrong"});
    expect(await invalid.read()).toMatchObject({reason:"context_unavailable"});
    const other=setup(undefined,reference,{...credential,scopeSha256:"d".repeat(64)});
    expect(await other.read()).toMatchObject({reason:"credential_unavailable"});
    for(const s of [invalid,other]){expect(s.loadContext).not.toHaveBeenCalled();expect(s.transport).not.toHaveBeenCalled();}
  });
  it("rejects an expired/missing, foreign, or malformed durable result",async()=>{
    for(const result of [null,{...context,jobKey:"d".repeat(64)},{...context,billingScopeSha256:"e".repeat(64)},
      {...context,requestId:"https://invalid.test"},{...context,maximumMicros:0},{...context,userId:reference.userId}]){
      const s=setup(vi.fn(async()=>result));
      expect(await s.read()).toMatchObject({reason:"context_unavailable"});
      expect(s.transport).not.toHaveBeenCalled();
    }
  });
  it("does not disclose database errors or call provider after lookup failure",async()=>{
    const s=setup(vi.fn(async()=>{throw Error("fixture-secret");}));
    expect(await s.read()).toEqual({kind:"unconfirmed",reason:"context_unavailable",sourceAuthenticated:false,canRecordReview:false});
    expect(s.transport).not.toHaveBeenCalled();
  });
  it("times out a stalled private lookup and ignores a late success",async()=>{
    vi.useFakeTimers();
    try{
      let finish:((value:unknown)=>void)|undefined;
      const s=setup(vi.fn(()=>new Promise(resolve=>{finish=resolve;})));
      const pending=s.read();
      await vi.advanceTimersByTimeAsync(5000);
      expect(await pending).toMatchObject({reason:"context_unavailable"});
      expect(s.loadContext.mock.calls[0][1].aborted).toBe(true);
      finish?.(context);await vi.advanceTimersByTimeAsync(0);
      expect(s.transport).not.toHaveBeenCalled();
    }finally{vi.useRealTimers();}
  });
});
