import "server-only";
import {
  describeFalBillingLookup, describeFalBillingPage, falBillingCaptureLimits,
  inspectFalBillingCapture, parseFalBillingContext,
  type FalBillingCapture, type FalBillingContext,
} from "./media-fal-billing-evidence";

import { prepareFalBillingCustody, type FalBillingCustodyEnvelope } from "./media-fal-billing-custody";

type ReadTransport = (request:Request)=>Promise<Response>;
type ReadConfig = Readonly<{mode:"disabled"}> | Readonly<{
  mode:"isolated-read-only";
  credential:Readonly<{preset:"BILLING";scopeSha256:string;key:string}>;
  authorizeRead:(context:FalBillingContext)=>Promise<unknown>;
  transport:ReadTransport;
  // Optional prepared custody for the private operator path. No default store.
  custody?:Readonly<{readId:string;persist:(envelope:FalBillingCustodyEnvelope,signal:AbortSignal)=>Promise<unknown>}>;
}>;
type FailureReason = "disabled"|"invalid_context"|"credential_unavailable"|"authorization_unconfirmed"
  |"timeout"|"transport_unconfirmed"|"invalid_response"|"invalid_capture"
  |"incomplete_pagination"|"invalid_event"|"ambiguous_events"|"custody_unconfirmed";
type ReadResult =
  | Readonly<{kind:"unconfirmed";reason:FailureReason;sourceAuthenticated:false;canRecordReview:false}>
  | Readonly<{kind:"inspected";evidence:ReturnType<typeof inspectFalBillingCapture>;
      sourceAuthenticated:false;canRecordReview:false;custodySha256?:string}>;

const failure=(reason:FailureReason):ReadResult=>({kind:"unconfirmed",reason,sourceAuthenticated:false,canRecordReview:false});
const {maxPages,maxPageBytes}=falBillingCaptureLimits;
const totalTimeoutMs=10000;

function cancelBody(response:Response) {
  void response.body?.cancel().catch(()=>{});
}

async function capturePage(url:string,key:string,transport:ReadTransport,signal:AbortSignal):
  Promise<{kind:"bytes";bytes:Uint8Array}|{kind:"failed";reason:"invalid_response"|"transport_unconfirmed"}> {
  try {
    signal.throwIfAborted();
    const request=new Request(url,{
      method:"GET",headers:{Accept:"application/json",Authorization:"Key "+key},
      redirect:"error",cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal,
    });
    const response=await transport(request);
    // No redirects, alternate host, partial HTTP responses, or unknown origin.
    // Synthetic transport must attach the actual requested URL in its fixture.
    if(signal.aborted||response.status!==200||response.redirected||response.url!==request.url
      ||response.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"
      ||!response.body) {
      cancelBody(response);
      return {kind:"failed",reason:"invalid_response"};
    }
    const length=response.headers.get("content-length");
    if(length!==null&&(!/^\d{1,8}$/.test(length)||Number(length)>maxPageBytes)) {
      cancelBody(response);
      return {kind:"failed",reason:"invalid_response"};
    }
    const reader=response.body.getReader();
    // Fixed-size buffer: no growing array of chunks and no JSON float loss.
    const bytes=new Uint8Array(maxPageBytes);
    let size=0;
    const abort=()=>{void reader.cancel().catch(()=>{});};
    signal.addEventListener("abort",abort,{once:true});
    try {
      for(;;){
        signal.throwIfAborted();
        const chunk=await reader.read();
        signal.throwIfAborted();
        if(chunk.done)break;
        if(chunk.value.byteLength>maxPageBytes-size)return {kind:"failed",reason:"invalid_response"};
        bytes.set(chunk.value,size);
        size+=chunk.value.byteLength;
      }
      if(size===0)return {kind:"failed",reason:"invalid_response"};
      return {kind:"bytes",bytes:bytes.slice(0,size)};
    } finally {
      signal.removeEventListener("abort",abort);
      void reader.cancel().catch(()=>{});
      reader.releaseLock();
    }
  } catch {
    // Never propagate a provider body, credential, request URL or raw error.
    return {kind:"failed",reason:"transport_unconfirmed"};
  }
}

// Prepared administrative transport only. Not wired to any runtime/route;
// no default fetch, environment lookup, scheduling, storage or payment.
// A declared BILLING preset and scope are not proof of account identity.
// The caller must source context from durable dispatch and independently
// verify its credential scope and operator authorization before wiring it.
export function createPreparedFalBillingRead(config:ReadConfig):(rawContext:unknown)=>Promise<ReadResult>{
  if(config.mode!=="isolated-read-only")return async()=>failure("disabled");
  const {authorizeRead,transport}=config;
  const custody=config.custody?{...config.custody}:undefined;
  const credential={...config.credential};
  return async(rawContext)=>{
    const context=parseFalBillingContext(rawContext);
    if(!context)return failure("invalid_context");
    if(credential.preset!=="BILLING"||credential.scopeSha256!==context.billingScopeSha256
      ||typeof credential.key!=="string"||!/^[!-~]{1,512}$/.test(credential.key))
      return failure("credential_unavailable");
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>|undefined;
    const exchange=async():Promise<ReadResult>=>{
      try {
        if(await authorizeRead(context)!==true)return failure("authorization_unconfirmed");
      } catch {return failure("authorization_unconfirmed");}
      controller.signal.throwIfAborted();
      let cursor:string|null=null, count=0;
      const seen=new Set<string>(), captures:FalBillingCapture[]=[];
      for(let index=0;index<maxPages;index++){
        controller.signal.throwIfAborted();
        const descriptor=describeFalBillingLookup(context,cursor);
        if(!descriptor)return failure("invalid_capture");
        const page=await capturePage(descriptor.url,credential.key,transport,controller.signal);
        controller.signal.throwIfAborted();
        if(page.kind==="failed")return failure(page.reason);
        const parsed=describeFalBillingPage(context,page.bytes);
        if(parsed.kind==="invalid")return failure(parsed.reason);
        count+=parsed.eventCount;
        if(count>1)return failure("ambiguous_events");
        captures.push({requestUrl:descriptor.url,requestedCursor:cursor,body:page.bytes});
        if(parsed.nextCursor===null){
          const evidence=inspectFalBillingCapture(context,credential.scopeSha256,captures);
          if(custody){
            const envelope=prepareFalBillingCustody(custody.readId,context,captures);
            if(!envelope)return failure("custody_unconfirmed");
            try{
              controller.signal.throwIfAborted();
              const receipt=await custody.persist(envelope,controller.signal);
              controller.signal.throwIfAborted();
              if(receipt!==envelope.captureSha256)return failure("custody_unconfirmed");
            }catch{return failure(controller.signal.aborted?"timeout":"custody_unconfirmed");}
            return {kind:"inspected",evidence,custodySha256:envelope.captureSha256,sourceAuthenticated:false,canRecordReview:false};
          }
          return {kind:"inspected",evidence,sourceAuthenticated:false,canRecordReview:false};
        }
        if(parsed.eventCount===0||seen.has(parsed.nextCursor)||index===maxPages-1)
          return failure("incomplete_pagination");
        seen.add(parsed.nextCursor);
        cursor=parsed.nextCursor;
      }
      return failure("incomplete_pagination");
    };
    try {
      const timeout=new Promise<ReadResult>(resolve=>{
        timer=setTimeout(()=>{controller.abort();resolve(failure("timeout"));},totalTimeoutMs);
      });
      return await Promise.race([exchange(),timeout]);
    } catch {
      return failure(controller.signal.aborted?"timeout":"transport_unconfirmed");
    } finally {clearTimeout(timer);}
  };
}
