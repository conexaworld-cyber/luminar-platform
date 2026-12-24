import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { previewExternalVideoPlan, type ExternalVideoDispatchPorts } from "./media-external-video";

const common = {
  prompt: z.string().min(1).max(2000),
  duration: z.literal(8),
  aspect_ratio: z.literal("9:16"),
  generate_audio: z.literal(false),
};
const grokBody = z.object({...common, model: z.literal("grok-imagine-video-1.5-lite"),
  resolution: z.literal("480p")}).strict();
const falBody = z.object({...common, resolution: z.literal("480P"),
  enable_safety_checker: z.literal(true), prompt_expansion_mode: z.literal("disabled"),
  sync_mode: z.literal(false)}).strict();
const planSchema = z.discriminatedUnion("provider", [
  z.object({provider: z.literal("grok-imagine-video-1.5-lite"), jobKey: z.string().regex(/^[a-f0-9]{64}$/),
    method: z.literal("POST"), url: z.literal("https://api.grok.com/v1/videos/generations"), body: grokBody}).strict(),
  z.object({provider: z.literal("fal-minimax-h3-max"), jobKey: z.string().regex(/^[a-f0-9]{64}$/),
    method: z.literal("POST"), url: z.literal("https://queue.fal.run/minimax/h3-max/text-to-video"), body: falBody}).strict(),
]);
const replySchema = z.object({request_id: z.string().regex(/^[A-Za-z0-9_-]{1,160}$/)});
const maxReplyBytes = 64 * 1024;

type Plan = z.infer<typeof planSchema>;
type Transport = (request: Request) => Promise<Response>;
const hash = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");

export type VideoSubmissionReceipt = Readonly<{
  jobKey:string; provider:Plan["provider"]; requestId:string;
  requestSha256:string; responseSha256:string;
}>;
type Admission = Readonly<Pick<VideoSubmissionReceipt,"jobKey"|"provider"|"requestSha256">>;

// The same canonical serializer is used for approval and transmission.
// Preview is local calculation only; it neither grants nor consumes consent.
function serialize(raw:unknown){
  const plan=planSchema.parse(raw);
  const body=JSON.stringify(plan.body);
  const intent:Admission={jobKey:plan.jobKey,provider:plan.provider,requestSha256:hash(body)};
  return {plan,body,intent};
}

export function describeVideoPilotRequest(rawClaim:unknown):Admission {
  return serialize(previewExternalVideoPlan(rawClaim)).intent;
}

// This function is deliberately not registered in a worker, route or runtime.
// The release decision and durable, one-time authorization must both be
// provided by a trusted server operator. Neither is derived from the user.
type PreparedConfig = Readonly<{mode:"disabled"}> | Readonly<{
  mode:"approved-pilot";
  credentials:Readonly<{grokKey?:string;falKey?:string}>;
  authorize:(intent:Admission)=>Promise<unknown>;
  recordReceipt:(receipt:VideoSubmissionReceipt)=>Promise<unknown>;
  transport:Transport;
}>;

async function send(plan:Plan,body:string,key:string,transport:Transport):Promise<{reply:z.infer<typeof replySchema>;responseSha256:string}>{
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined;
  const exchange=async()=>{
    const request=new Request(plan.url,{
      method:"POST",
      headers:{"Content-Type":"application/json",Authorization:(plan.provider==="grok-imagine-video-1.5-lite"?"Bearer ":"Key ")+key,
        // Disable fal runner retries; its capacity queue remains provider-owned.
        ...(plan.provider==="fal-minimax-h3-max"?{"X-Fal-No-Retry":"1"}:{})},
      body,cache:"no-store",redirect:"error",credentials:"omit",referrerPolicy:"no-referrer",signal:controller.signal,
    });
    const response=await transport(request);
    if(controller.signal.aborted||!response.ok||response.redirected||!response.body){
      void response.body?.cancel().catch(()=>{});
      throw new Error("Video submission unconfirmed");
    }
    const reader=response.body.getReader();
    const decoder=new TextDecoder("utf-8",{fatal:true});
    const digest=createHash("sha256");
    let size=0,json="";
    try{
      for(;;){
        controller.signal.throwIfAborted();
        const chunk=await reader.read();
        controller.signal.throwIfAborted();
        if(chunk.done)break;
        size+=chunk.value.byteLength;
        if(size>maxReplyBytes)throw new Error("Video submission response too large");
        digest.update(chunk.value);
        json+=decoder.decode(chunk.value,{stream:true});
      }
      json+=decoder.decode();
      return {reply:replySchema.parse(JSON.parse(json)),responseSha256:digest.digest("hex")};
    }finally{
      void reader.cancel().catch(()=>{});
      reader.releaseLock();
    }
  };
  try{
    const timeout=new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>{controller.abort();reject(new Error("Video submission unconfirmed"));},5000);
    });
    return await Promise.race([exchange(),timeout]);
  }finally{clearTimeout(timer);}
}

// Simulation shares the exact wire implementation, with no real credentials.
export function createSyntheticExternalVideoSubmit(fixture:Transport):ExternalVideoDispatchPorts["submit"]{
  return async raw=>{
    const {plan,body}=serialize(raw);
    return (await send(plan,body,"fixture-only",fixture)).reply;
  };
}

// Prepared transport. A disabled configuration cannot even access the network.
// The authorization port must atomically consume a one-shot job-specific
// release grant; a boolean from a browser or environment flag is not sufficient.
// recordReceipt must durably bind the exact accepted provider ID before success.
// Unknown responses, failed journal writes and timeouts are NEVER retried.
export function createPreparedExternalVideoSubmit(config:PreparedConfig):ExternalVideoDispatchPorts["submit"]{
  if(config.mode!=="approved-pilot")return async()=>{throw new Error("External video generation disabled");};
  const {authorize,recordReceipt,transport}=config;
  const credentials={...config.credentials};
  return async raw=>{
    const {plan,body,intent}=serialize(raw);
    const key=plan.provider==="grok-imagine-video-1.5-lite"?credentials.grokKey:credentials.falKey;
    if(!key||/\s/.test(key))throw new Error("External video credential unavailable");
    if(await authorize(intent)!==true)throw new Error("Video production authorization unavailable");
    const {reply,responseSha256}=await send(plan,body,key,transport);
    if(await recordReceipt({...intent,requestId:reply.request_id,responseSha256})!==true)
      throw new Error("Video submission receipt unconfirmed");
    return reply;
  };
}
