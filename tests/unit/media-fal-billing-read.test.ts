import { describe, expect, it, vi } from "vitest";
import { createPreparedFalBillingRead } from "@/lib/affiliate/media-fal-billing-read";
import { describeFalBillingLookup, inspectFalBillingCapture } from "@/lib/affiliate/media-fal-billing-evidence";

const context={
  jobKey:"a".repeat(64),requestSha256:"b".repeat(64),billingScopeSha256:"c".repeat(64),
  provider:"fal-minimax-h3-max",requestId:"fixture-request",
  start:"2026-12-29T00:00:00Z",end:"2026-12-30T00:00:00Z",maximumMicros:1000,
};
const row={request_id:context.requestId,endpoint_id:"minimax/h3-max/text-to-video",
  timestamp:"2026-12-29T12:00:00Z",cost_total:0.001,cost_estimate_nano_usd:1000000};
const key="fixture-only:billing";
const credential={preset:"BILLING" as const,scopeSha256:context.billingScopeSha256,key};
const payload=(events:unknown[]=[row],next:string|null=null)=>JSON.stringify({billing_events:events,has_more:next!==null,next_cursor:next});
function response(request:Request, body:BodyInit|null=payload(), init:ResponseInit={}) {
  const r=new Response(body,{status:200,headers:{"Content-Type":"application/json"},...init});
  Object.defineProperty(r,"url",{value:request.url,configurable:true});
  return r;
}
function setup(transport:(req:Request)=>Promise<Response>=async req=>response(req),
  authorizeRead=vi.fn(async (received:unknown):Promise<unknown>=>received!==undefined),
  creds=credential){
  const fetch=vi.fn(transport);
  const read=createPreparedFalBillingRead({mode:"isolated-read-only",credential:creds,authorizeRead,transport:fetch});
  return {read,fetch,authorizeRead};
}
describe("prepared fal billing read transport",()=>{
  it("is disabled by default unless explicitly created in isolated mode; rejects invalid scope and context before I/O",async()=>{
    const globalFetch=vi.spyOn(globalThis,"fetch");
    try {
      expect(await createPreparedFalBillingRead({mode:"disabled"})(context)).toMatchObject({reason:"disabled",canRecordReview:false});
      const s=setup();
      expect(await s.read({...context,maximumMicros:0})).toMatchObject({reason:"invalid_context"});
      expect(await s.read({...context,billingScopeSha256:"d".repeat(64)})).toMatchObject({reason:"credential_unavailable"});
      expect(s.authorizeRead).not.toHaveBeenCalled();expect(s.fetch).not.toHaveBeenCalled();
      for(const bad of [{...credential,key:""},{...credential,key:"injected\r\nheader"},
        {...credential,preset:"FULL" as "BILLING"},{...credential,key:"a".repeat(513)}]){
        const t=setup(undefined,undefined,bad);
        expect(await t.read(context)).toMatchObject({reason:"credential_unavailable"});
        expect(t.fetch).not.toHaveBeenCalled();
      }
      expect(globalFetch).not.toHaveBeenCalled();
    } finally {globalFetch.mockRestore();}
  });
  it("requires an affirmative trusted authorization and never leaks errors",async()=>{
    for(const value of [false,null,undefined,"true",{approved:true}]){
      const s=setup(undefined,vi.fn(async()=>value));
      expect(await s.read(context)).toMatchObject({reason:"authorization_unconfirmed"});
      expect(s.fetch).not.toHaveBeenCalled();
    }
    const s=setup(undefined,vi.fn(async()=>{throw Error(key);}));
    expect(JSON.stringify(await s.read(context))).not.toContain(key);
    expect(s.fetch).not.toHaveBeenCalled();
  });
  it("uses exact GET, least-privilege credential, no cookies, referrer, body, redirect, or cache",async()=>{
    const s=setup();
    const result=await s.read(context);
    expect(result).toMatchObject({kind:"inspected",sourceAuthenticated:false,canRecordReview:false,
      evidence:{kind:"candidate",exactReportedMicros:1000,sourceAuthenticated:false,canRecordReview:false}});
    expect(s.authorizeRead).toHaveBeenCalledExactlyOnceWith(context);
    expect(Object.isFrozen(s.authorizeRead.mock.calls[0][0])).toBe(true);
    const req=s.fetch.mock.calls[0][0];
    expect(req.url).toBe(describeFalBillingLookup(context)!.url);
    expect(req.method).toBe("GET");expect(req.body).toBeNull();
    expect(req.redirect).toBe("error");expect(req.cache).toBe("no-store");
    expect(req.credentials).toBe("omit");expect(req.referrerPolicy).toBe("no-referrer");
    expect([...req.headers]).toEqual([["accept","application/json"],["authorization","Key "+key]]);
    expect(JSON.stringify(result)).not.toContain(key);
    expect(JSON.stringify(result)).not.toContain("cost_total");
  });
  it("reads exact bytes across pages and preserves the same offline evidence digest",async()=>{
    const body1=payload([row],"next+/=");
    const body2=payload([])+" ";
    const s=setup(async req=>response(req,new URL(req.url).searchParams.has("cursor")?body2:body1));
    const result=await s.read(context);
    expect(s.fetch).toHaveBeenCalledTimes(2);
    expect(s.fetch.mock.calls[1][0].url).toBe(describeFalBillingLookup(context,"next+/=")!.url);
    const offline=inspectFalBillingCapture(context,credential.scopeSha256,[
      {requestUrl:describeFalBillingLookup(context)!.url,requestedCursor:null,body:Buffer.from(body1)},
      {requestUrl:describeFalBillingLookup(context,"next+/=")!.url,requestedCursor:"next+/=",body:Buffer.from(body2)},
    ]);
    expect(result).toEqual({kind:"inspected",evidence:offline,sourceAuthenticated:false,canRecordReview:false});
  });
  it("does not infer zero when the provider returns no event or rounds sub-micro",async()=>{
    expect(await setup(async req=>response(req,payload([]))).read(context)).toMatchObject({
      kind:"inspected",evidence:{reason:"no_billing_event",canRecordReview:false}});
    const precise=payload().replace('"cost_total":0.001','"cost_total":0.001000001')
      .replace('"cost_estimate_nano_usd":1000000','"cost_estimate_nano_usd":1000001');
    expect(await setup(async req=>response(req,precise)).read(context)).toMatchObject({
      kind:"inspected",evidence:{exactReportedMicros:null,reportedNanoUsd:"1000001",aboveCap:true}});
  });
  it("fails closed on rejected HTTP status, redirect, unverified URL, non-JSON, invalid size or missing body",async()=>{
    const variants:Array<(r:Request)=>Response>=[
      ...[204,206,301,401,403,429,500,503].map(status=>(r:Request)=>response(r,status===204?null:"provider "+key,{status})),
      r=>{const res=response(r);Object.defineProperty(res,"redirected",{value:true});return res;},
      r=>{const res=response(r);Object.defineProperty(res,"url",{value:"https://evil.test/"});return res;},
      ()=>new Response(payload()),
      r=>response(r,payload(),{headers:{"Content-Type":"text/html"}}),
      r=>response(r,payload(),{headers:{"Content-Type":"application/json","Content-Length":"65537"}}),
      r=>response(r,payload(),{headers:{"Content-Type":"application/json","Content-Length":"invalid"}}),
      r=>response(r," ".repeat(65537)),
      r=>response(r,null),
    ];
    for(const variant of variants){
      const s=setup(async req=>variant(req));
      const result=await s.read(context);
      expect(result).toMatchObject({kind:"unconfirmed",reason:"invalid_response"});
      expect(JSON.stringify(result)).not.toContain(key);
      expect(s.fetch).toHaveBeenCalledTimes(1);
    }
  });
  it("stops before another request on malformed pagination, conflicting rows, and ambiguous duplicate charges",async()=>{
    const cases:[string,string][]=[
      [payload([],"next"),"incomplete_pagination"],
      [payload([row,row],"next"),"ambiguous_events"],
      [payload([{...row,request_id:"foreign"}],"next"),"invalid_event"],
      [payload([row],"https://evil.test/"),"incomplete_pagination"],
      ['{"billing_events":[],"has_more":false,"has_more":true,"next_cursor":"next"}',"invalid_capture"],
      ["not-json","invalid_capture"],
    ];
    for(const [body,reason] of cases){
      const s=setup(async req=>response(req,body));
      expect(await s.read(context)).toMatchObject({reason});
      expect(s.fetch).toHaveBeenCalledTimes(1);
    }
    const s=setup(async req=>response(req,payload([row],"next")));
    expect(await s.read(context)).toMatchObject({reason:"ambiguous_events"});
    expect(s.fetch).toHaveBeenCalledTimes(2);
  });
  it("does not retry on a network error and discards partial capture",async()=>{
    let calls=0;
    const s=setup(async req=>{if(++calls===1)return response(req,payload([row],"next"));throw Error(key);});
    const result=await s.read(context);
    expect(result).toEqual({kind:"unconfirmed",reason:"transport_unconfirmed",sourceAuthenticated:false,canRecordReview:false});
    expect(s.fetch).toHaveBeenCalledTimes(2);
  });
  it("times out even if the transport ignores abort; no retry and no late evidence",async()=>{
    vi.useFakeTimers();
    try {
      let finish:((response:Response)=>void)|undefined;
      const s=setup(()=>new Promise(resolve=>{finish=resolve;}));
      const pending=s.read(context);
      await vi.advanceTimersByTimeAsync(10000);
      expect(await pending).toMatchObject({reason:"timeout"});
      const req=s.fetch.mock.calls[0][0];
      expect(req.signal.aborted).toBe(true);
      finish?.(response(req));
      await vi.advanceTimersByTimeAsync(0);
      expect(s.fetch).toHaveBeenCalledTimes(1);
    } finally {vi.useRealTimers();}
  });
  it("times out authorization and prevents a late affirmative result from sending a request",async()=>{
    vi.useFakeTimers();
    try {
      let approve:((value:unknown)=>void)|undefined;
      const s=setup(undefined,vi.fn(()=>new Promise(resolve=>{approve=resolve;})));
      const pending=s.read(context);
      await vi.advanceTimersByTimeAsync(10000);
      expect(await pending).toMatchObject({reason:"timeout"});
      approve?.(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(s.fetch).not.toHaveBeenCalled();
    } finally {vi.useRealTimers();}
  });
  it("aborts a stalled response stream within the same total deadline",async()=>{
    vi.useFakeTimers();
    try {
      const cancel=vi.fn();
      const s=setup(async req=>response(req,new ReadableStream<Uint8Array>({cancel})));
      const pending=s.read(context);
      await vi.advanceTimersByTimeAsync(10000);
      expect(await pending).toMatchObject({reason:"timeout"});
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(s.fetch).toHaveBeenCalledTimes(1);
    } finally {vi.useRealTimers();}
  });
});
