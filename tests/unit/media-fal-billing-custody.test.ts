import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { prepareFalBillingCustody, verifyFalBillingCustody, type FalBillingCustodyEnvelope } from "@/lib/affiliate/media-fal-billing-custody";
import { describeFalBillingLookup, type FalBillingCapture } from "@/lib/affiliate/media-fal-billing-evidence";
import { createDurableFalBillingRead } from "@/lib/affiliate/media-fal-durable-billing-read";
const reference={readId:"123e4567-e89b-42d3-a456-426614174000",jobKey:"a".repeat(64),
  userId:"123e4567-e89b-42d3-a456-426614174001",projectRef:"a".repeat(20),billingScopeSha256:"b".repeat(64)};
const context={jobKey:reference.jobKey,billingScopeSha256:reference.billingScopeSha256,
  requestSha256:"c".repeat(64),provider:"fal-minimax-h3-max",requestId:"fixture-id",
  start:"2026-12-29T00:00:00Z",end:"2026-12-30T00:00:00Z",maximumMicros:1000};
const sha=(s:string|Uint8Array)=>createHash("sha256").update(s).digest("hex");
const raw=' { "billing_events": [{"request_id":"fixture-id","endpoint_id":"minimax/h3-max/text-to-video","timestamp":"2026-12-29T00:00:00Z","cost_total":0.001000001,"cost_estimate_nano_usd":1000001}], "has_more":false,"next_cursor":null }\n';
const empty='{"billing_events":[],"has_more":false,"next_cursor":null}';
const page=(body=raw,cursor:string|null=null):FalBillingCapture=>({
  requestUrl:describeFalBillingLookup(context,cursor)!.url,requestedCursor:cursor,body:Buffer.from(body),
});
const check=(e:FalBillingCustodyEnvelope,expected=e.captureSha256)=>verifyFalBillingCustody(e,reference.readId,context,expected);
describe("private fal evidence custody",()=>{
  it("retains exact bytes including whitespace and submicro amount, binds order and independent digest",()=>{
    const p=page();const e=prepareFalBillingCustody(reference.readId,context,[p])!;
    expect(Buffer.from(e.pagesHex[0],"hex").toString()).toBe(raw);
    expect(e.captureSha256).toBe(sha(e.manifest));
    expect(JSON.parse(e.manifest).pages[0]).toEqual({cursor:null,sha256:sha(p.body),byteLength:p.body.byteLength});
    p.body.fill(0);
    expect(Buffer.from(e.pagesHex[0],"hex").toString()).toBe(raw);
    expect(check(e)).toMatchObject({kind:"verified_custody",sourceAuthenticated:false,canRecordReview:false,
      evidence:{kind:"candidate",reportedNanoUsd:"1000001",precisionReviewRequired:true}});
    expect(prepareFalBillingCustody(reference.readId,context,[page()])).toEqual(e);
    expect(prepareFalBillingCustody(reference.readId,context,[page(raw+" ")])?.captureSha256).not.toBe(e.captureSha256);
  });
  it("retains an empty completed query without interpreting absence as zero",()=>{
    const e=prepareFalBillingCustody(reference.readId,context,[page(empty)])!;
    expect(JSON.parse(e.manifest).outcome).toBe("no_billing_event");
    expect(check(e)).toMatchObject({kind:"verified_custody",evidence:{kind:"unconfirmed",reason:"no_billing_event"}});
  });
  it("rejects incomplete, foreign, duplicate, malformed, oversized or invalid reference captures",()=>{
    for(const body of [raw.replace('"has_more":false','"has_more":true').replace('"next_cursor":null','"next_cursor":"next"'),
      raw.replace('"fixture-id"','"foreign"'),raw.replace('"cost_total":0.001000001','"cost_total":1'),
      raw.replace('"has_more":false','"has_more":false,"has_more":false')," ".repeat(65537)]){
      expect(prepareFalBillingCustody(reference.readId,context,[page(body)])).toBeNull();
    }
    expect(prepareFalBillingCustody("bad",context,[page()])).toBeNull();
    expect(prepareFalBillingCustody(reference.readId,context,[])).toBeNull();
    expect(prepareFalBillingCustody(reference.readId,context,[{...page(),requestUrl:"https://incorrect.test"}])).toBeNull();
  });
  it("rejects tampering even if someone recomputes a manifest hash, foreign context or wrong read ID",()=>{
    const e=prepareFalBillingCustody(reference.readId,context,[page()])!;
    expect(check({...e,pagesHex:[Buffer.from(raw+" ").toString("hex")]})).toMatchObject({reason:"custody_unconfirmed"});
    expect(check(e,"f".repeat(64))).toMatchObject({reason:"custody_unconfirmed"});
    expect(verifyFalBillingCustody(e,reference.userId,context,e.captureSha256)).toMatchObject({reason:"custody_unconfirmed"});
    expect(verifyFalBillingCustody(e,reference.readId,{...context,maximumMicros:999},e.captureSha256)).toMatchObject({reason:"custody_unconfirmed"});
    for(const manifest of [e.manifest.replace('"candidate"','"no_billing_event"'),
      e.manifest.replace('"version":1','"version":1,"version":1'),e.manifest+" "]){
      expect(check({...e,manifest,captureSha256:sha(manifest)},sha(manifest))).toMatchObject({reason:"custody_unconfirmed"});
    }
  });
  it("retains complete page chain and rejects removed/reordered pages",()=>{
    const first=page(raw.replace('"has_more":false','"has_more":true').replace('"next_cursor":null','"next_cursor":"next"'));
    const second=page(empty,"next");
    const e=prepareFalBillingCustody(reference.readId,context,[first,second])!;
    expect(check(e)).toMatchObject({kind:"verified_custody"});
    expect(check({...e,pagesHex:[e.pagesHex[1],e.pagesHex[0]]})).toMatchObject({reason:"custody_unconfirmed"});
    expect(check({...e,pagesHex:[e.pagesHex[0]]})).toMatchObject({reason:"custody_unconfirmed"});
  });
});
function setup(persistCapture:(ref:typeof reference,e:FalBillingCustodyEnvelope,signal:AbortSignal)=>Promise<unknown>,body=raw){
  const persist=vi.fn(persistCapture);
  const transport=vi.fn(async(req:Request)=>{
    const r=new Response(body,{headers:{"content-type":"application/json"}});
    Object.defineProperty(r,"url",{value:req.url});return r;
  });
  const read=createDurableFalBillingRead({mode:"isolated-read-only",reference,
    credential:{preset:"BILLING",scopeSha256:reference.billingScopeSha256,key:"fixture-secret"},
    loadContext:async()=>context,transport,persistCapture:persist});
  return {read,transport,persist};
}
describe("prepared custody integration",()=>{
  it("requires digest ACK and never exposes raw bytes, manifest or credential in the result",async()=>{
    const s=setup(async(_,e)=>e.captureSha256);
    const result=await s.read();
    expect(s.persist).toHaveBeenCalledTimes(1);
    const [ref,e]=s.persist.mock.calls[0];
    expect(ref).toEqual(reference);
    expect(check(e)).toMatchObject({kind:"verified_custody"});
    expect(result).toMatchObject({kind:"inspected",custodySha256:e.captureSha256,sourceAuthenticated:false,canRecordReview:false});
    const output=JSON.stringify(result);
    for(const secret of ["fixture-secret","pagesHex","manifest","cost_total",raw])expect(output).not.toContain(secret);
  });
  it("fails closed for wrong ACK and exceptions, and never persists incomplete or invalid responses",async()=>{
    for(const value of [true,false,null,"wrong"]){
      const s=setup(async()=>value);
      expect(await s.read()).toMatchObject({reason:"custody_unconfirmed"});
      expect(s.persist).toHaveBeenCalledTimes(1);expect(s.transport).toHaveBeenCalledTimes(1);
    }
    const s=setup(async()=>{throw Error("private error");});
    expect(await s.read()).toEqual({kind:"unconfirmed",reason:"custody_unconfirmed",sourceAuthenticated:false,canRecordReview:false});
    const invalid=setup(async()=>true,"malformed");
    expect(await invalid.read()).toMatchObject({reason:"invalid_capture"});expect(invalid.persist).not.toHaveBeenCalled();
  });
  it("times out unknown custody outcome without retry or returning candidate",async()=>{
    vi.useFakeTimers();
    try{
      let finish:((value:unknown)=>void)|undefined;
      const s=setup(()=>new Promise(resolve=>{finish=resolve;}));
      const pending=s.read();await vi.advanceTimersByTimeAsync(10000);
      expect(await pending).toMatchObject({reason:"timeout",canRecordReview:false});
      const [,e,signal]=s.persist.mock.calls[0];
      expect(signal.aborted).toBe(true);
      finish?.(e.captureSha256);await vi.advanceTimersByTimeAsync(0);
      expect(s.persist).toHaveBeenCalledTimes(1);expect(s.transport).toHaveBeenCalledTimes(1);
    }finally{vi.useRealTimers();}
  });
});
