import { describe, expect, it, vi } from "vitest";
import { describeFalBillingLookup, inspectFalBillingCapture } from "@/lib/affiliate/media-fal-billing-evidence";

const context = {
  jobKey:"a".repeat(64), requestSha256:"b".repeat(64), billingScopeSha256:"c".repeat(64),
  provider:"fal-minimax-h3-max", requestId:"fixture-request",
  start:"2026-12-29T00:00:00Z", end:"2026-12-30T00:00:00Z", maximumMicros:1000,
};
const row = {
  request_id:context.requestId, endpoint_id:"minimax/h3-max/text-to-video",
  timestamp:"2026-12-29T12:00:00Z", cost_total:0.001, cost_estimate_nano_usd:1000000,
};
function raw(body:string, cursor:string|null=null, c=context) {
  return {requestUrl:describeFalBillingLookup(c,cursor)!.url,requestedCursor:cursor,body:Buffer.from(body)};
}
function page(rows:unknown[], next:string|null=null, cursor:string|null=null,c=context) {
  return raw(JSON.stringify({billing_events:rows,has_more:next!==null,next_cursor:next}),cursor,c);
}
function inspect(...pages:unknown[]) {return inspectFalBillingCapture(context,context.billingScopeSha256,pages);}
function monetary(nanos:string,dollars:string) {
  return raw(JSON.stringify({billing_events:[row],has_more:false,next_cursor:null})
    .replace('"cost_estimate_nano_usd":1000000','"cost_estimate_nano_usd":'+nanos)
    .replace('"cost_total":0.001','"cost_total":'+dollars));
}
describe("offline fal billing evidence",()=>{
  it("describes only exact billed GET, without transport or credentials",()=>{
    const fetch=vi.spyOn(globalThis,"fetch");
    try {
      const descriptor=describeFalBillingLookup(context,"cursor+/=");
      expect(descriptor?.method).toBe("GET");
      const url=new URL(descriptor!.url);
      expect(url.origin+url.pathname).toBe("https://api.fal.ai/v1/models/billing-events");
      expect(Object.fromEntries(url.searchParams)).toEqual({source:"billed",request_id:context.requestId,
        endpoint_id:row.endpoint_id,start:context.start,end:context.end,limit:"100",cursor:"cursor+/="});
      expect(inspect(page([row]))).toMatchObject({kind:"candidate",exactReportedMicros:1000,
        aboveCap:false,reportedNanoUsd:"1000000",sourceAuthenticated:false,canRecordReview:false});
      expect(fetch).not.toHaveBeenCalled();
    } finally {fetch.mockRestore();}
  });
  it("supports only both known fal endpoints and requires exact context",()=>{
    const image={...context,provider:"fal-flux-schnell",requestId:"123e4567-e89b-42d3-a456-426614174000"};
    expect(new URL(describeFalBillingLookup(image)!.url).searchParams.get("endpoint_id")).toBe("fal-ai/flux/schnell");
    expect(inspectFalBillingCapture(image,image.billingScopeSha256,[page([{...row,request_id:image.requestId,
      endpoint_id:"fal-ai/flux/schnell"}],null,null,image)])).toMatchObject({kind:"candidate"});
    for(const c of [{...context,provider:"grok-imagine-video-1.5-lite"},{...image,requestId:"wrong"},
      {...context,end:context.start},{...context,end:"2027-12-29T00:00:00Z"},
      {...context,start:"2026-02-30T00:00:00Z"},{...context,maximumMicros:0},
      {...context,endpoint_id:"other"}, {...context,jobKey:"bad"}]){
      expect(describeFalBillingLookup(c)).toBeNull();
      expect(inspectFalBillingCapture(c,context.billingScopeSha256,[])).toMatchObject({reason:"invalid_context"});
    }
    expect(describeFalBillingLookup(context,"https://invalid.test/")).toBeNull();
  });
  it("rejects wrong capture scope, URL, cursor, request ID, endpoint, and UTC window",()=>{
    const p=page([row]);
    expect(inspectFalBillingCapture(context,"d".repeat(64),[p])).toMatchObject({reason:"inactive_scope"});
    expect(inspect({...p,requestUrl:p.requestUrl.replace("source=billed","source=tagged-billed")})).toMatchObject({reason:"invalid_capture"});
    expect(inspect({...p,requestedCursor:"other"})).toMatchObject({reason:"invalid_capture"});
    for(const bad of [{...row,request_id:"wrong"},{...row,endpoint_id:"fal-ai/flux/schnell"},
      {...row,timestamp:context.end},{...row,timestamp:"2026-12-28T23:59:59Z"},
      {...row,timestamp:"2026-02-30T00:00:00Z"},{...row,currency:"BRL"}]){
      expect(inspect(page([bad]))).toMatchObject({reason:"invalid_event"});
    }
    expect(inspect(page([{...row,timestamp:context.start}]))).toMatchObject({kind:"candidate"});
    expect(inspect(page([{...row,timestamp:"2026-12-29T09:00:00-03:00"}]))).toMatchObject({kind:"candidate"});
  });
  it("never infers zero from absence; explicit zero still requires review",()=>{
    expect(inspect(page([]))).toMatchObject({reason:"no_billing_event",canRecordReview:false});
    expect(inspect()).toMatchObject({reason:"invalid_capture"});
    expect(inspect(monetary("0","0"))).toMatchObject({kind:"candidate",exactReportedMicros:0,canRecordReview:false});
  });
  it("requires complete pagination, detects ambiguous events and cursor loops",()=>{
    expect(inspect(page([row],"next"),page([] ,null,"next"))).toMatchObject({kind:"candidate"});
    expect(inspect(page([row],"next"))).toMatchObject({reason:"incomplete_pagination"});
    expect(inspect(page([row]),page([]))).toMatchObject({reason:"incomplete_pagination"});
    expect(inspect(page([],"next"),page([row],null,"next"))).toMatchObject({reason:"incomplete_pagination"});
    expect(inspect(page([row,row]))).toMatchObject({reason:"ambiguous_events"});
    expect(inspect(page([row],"next"),page([row],null,"next"))).toMatchObject({reason:"ambiguous_events"});
    expect(inspect(page([row],"next"),page([],"next","next"),page([],null,"next"))).toMatchObject({reason:"incomplete_pagination"});
    expect(inspect(page([row],"next"),page([],null,"wrong"))).toMatchObject({reason:"invalid_capture"});
    expect(inspect(raw('{"billing_events":[],"has_more":true,"next_cursor":null}'))).toMatchObject({reason:"incomplete_pagination"});
  });
  it("preserves exact large integers and sub-micro charges without rounding the review",()=>{
    expect(inspect(monetary("9007199254740991000","9007199254.740991"))).toMatchObject({
      kind:"candidate",exactReportedMicros:Number.MAX_SAFE_INTEGER,aboveCap:true,reportedNanoUsd:"9007199254740991000"});
    expect(inspect(monetary("1000001","0.001000001"))).toMatchObject({kind:"candidate",
      exactReportedMicros:null,precisionReviewRequired:true,ceilingMicros:1001,aboveCap:true,reportedNanoUsd:"1000001"});
    expect(inspect(monetary("1","1e-9"))).toMatchObject({kind:"candidate",exactReportedMicros:null,ceilingMicros:1,aboveCap:false});
    expect(inspect(monetary("1000000","1e-3"))).toMatchObject({kind:"candidate",exactReportedMicros:1000});
    for(const [n,d] of [["9007199254740991001","9007199254.740991001"],["9007199254740990.1","9007199.25474099"],
      ["1e6","0.001"],['"1000000"',"0.001"],["-1","-1e-9"],["1000000","0.0011"],
      ["1000000","0.00100000000000000001"],["0","-0"],["1","1e-100"]]){
      expect(inspect(monetary(n,d))).toMatchObject({reason:"invalid_event"});
    }
  });
  it("rejects malformed, duplicate decoded keys, oversized and invalid UTF-8 captures",()=>{
    const good=page([row]);
    for(const s of ['{"billing_events":[],"billing_events":[],"has_more":false,"next_cursor":null}',
      good.body.toString().replace('"request_id":','"request_\\u0069d":"other","request_id":'),
      good.body.toString()+" trailing",good.body.toString().replace("1000000","01"),
      "[".repeat(20)+"]".repeat(20)," ".repeat(65537)]){
      expect(inspect(raw(s))).toMatchObject({reason:"invalid_capture"});
    }
    expect(inspect({...good,body:Buffer.from([0xc3,0x28])})).toMatchObject({reason:"invalid_capture"});
    expect(inspect(...Array(21).fill(good))).toMatchObject({reason:"invalid_capture"});
    expect(inspect(page(Array(101).fill(row)))).toMatchObject({reason:"incomplete_pagination"});
  });
  it("binds raw bytes and context but uses a stable cross-provider charge reference",()=>{
    const first=inspect(page([row]));
    const p=page([row]);
    const second=inspect(raw(p.body.toString()+" "));
    expect(first.kind).toBe("candidate");expect(second.kind).toBe("candidate");
    if(first.kind!=="candidate"||second.kind!=="candidate")throw Error("fixture");
    expect(first.chargeRefSha256).toBe(second.chargeRefSha256);
    expect(first.evidenceSha256).not.toBe(second.evidenceSha256);
    expect(first.pageSha256).not.toEqual(second.pageSha256);
    expect(inspect(page([row]))).toEqual(first);
    const id="123e4567-e89b-42d3-a456-426614174000";
    const a={...context,requestId:id};
    const b={...a,provider:"fal-flux-schnell",billingScopeSha256:"d".repeat(64)};
    const ar=inspectFalBillingCapture(a,a.billingScopeSha256,[page([{...row,request_id:id}],null,null,a)]);
    const br=inspectFalBillingCapture(b,b.billingScopeSha256,[page([{...row,request_id:id,endpoint_id:"fal-ai/flux/schnell"}],null,null,b)]);
    if(ar.kind!=="candidate"||br.kind!=="candidate")throw Error("fixture");
    expect(ar.chargeRefSha256).toBe(br.chargeRefSha256);
    expect(ar.evidenceSha256).not.toBe(br.evidenceSha256);
    expect(JSON.stringify(first)).not.toContain(row.endpoint_id);
  });
});
