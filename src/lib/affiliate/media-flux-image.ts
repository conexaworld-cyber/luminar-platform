import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { strictJson } from "./media-fal-billing-evidence";
import { recoverMediaJob, type MediaRecoveryPorts } from "./media-recovery";
import type { MediaVerificationPorts } from "./media-outcome-verifier";
import type { createPrivateMediaStore } from "./media-private-storage";

// Candidate only: no route, live POST, automatic fallback or grant issuance.
// One text-to-image output; dimensions are a provisional pilot contract.
export const FLUX_IMAGE_PROVIDER="fal-flux-schnell";
const submitUrl="https://queue.fal.run/fal-ai/flux/schnell";
const resultBase="https://queue.fal.run/fal-ai/flux/requests/";
const width=576,height=1024,maxImage=10*1024*1024;
const digest=z.string().regex(/^[a-f0-9]{64}$/);
const uuid=z.string().uuid();
const hash=(value:Uint8Array|string)=>createHash("sha256").update(value).digest("hex");
const claimSchema=z.object({jobKey:digest,revision:z.literal(2),claimToken:uuid,
  claimExpiresAt:z.iso.datetime({offset:true}),actionKey:z.literal("affiliate.shopee.image.generate"),
  productName:z.string().trim().min(1).max(300),benefit:z.string().trim().min(1).max(1000),
  channel:z.string().trim().min(1).max(80)}).strict();
function prepare(raw:unknown){
  const c=claimSchema.parse(raw);
  if(Date.parse(c.claimExpiresAt)<=Date.now())throw new Error("Expired image claim");
  const prompt=["Crie uma imagem publicitária vertical de conceito editorial.",
    "Não invente características, preços, avaliações, logotipos ou textos promocionais.",
    "Produto: "+c.productName,"Benefício informado: "+c.benefit,"Canal editorial: "+c.channel].join("\n");
  const body=JSON.stringify({prompt,image_size:{width,height},num_inference_steps:4,num_images:1,
    enable_safety_checker:true,output_format:"jpeg",sync_mode:false});
  return {c,body,intent:{jobKey:c.jobKey,provider:FLUX_IMAGE_PROVIDER,requestSha256:hash(body)} as const};
}
export function describeFluxImageRequest(raw:unknown){return prepare(raw).intent;}

async function bounded(response:Response,max:number,signal:AbortSignal):Promise<Uint8Array>{
  const raw=response.headers.get("content-length");
  const size=raw===null?undefined:Number(raw);
  if(signal.aborted||!response.ok||response.redirected||!response.body||
    (size!==undefined&&(!Number.isSafeInteger(size)||size<=0||size>max))){
    void response.body?.cancel().catch(()=>{});throw new Error("Image response unavailable");
  }
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];
  let count=0;
  try{
    for(;;){
      signal.throwIfAborted();
      const {done,value}=await reader.read();
      signal.throwIfAborted();
      if(done)break;
      count+=value.byteLength;
      if(count>max||(size!==undefined&&count>size))throw new Error("Image response too large");
      chunks.push(value);
    }
    if(!count||(size!==undefined&&count!==size))throw new Error("Incomplete image response");
    const bytes=new Uint8Array(count);let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    return bytes;
  }finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
}
async function exchange<T>(ms:number,run:(signal:AbortSignal)=>Promise<T>):Promise<T>{
  const c=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const deadline=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{c.abort();reject(new Error("Image response timeout"));},ms);});
    return await Promise.race([deadline,run(c.signal)]);
  }finally{clearTimeout(timer);}
}
const parseJson=(bytes:Uint8Array):unknown=>JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));

// Shared exact wire contract. Simulation supplies a fixed dummy key; the
// dormant prepared adapter requires a separately consumed durable grant.
async function submitImage(body:string,key:string,transport:(request:Request)=>Promise<Response>,requireOrigin=false){
  return exchange(5000,async signal=>{
    const request=new Request(submitUrl,{method:"POST",headers:{"Content-Type":"application/json",
      Authorization:"Key "+key,"X-Fal-No-Retry":"1"},body,cache:"no-store",redirect:"error",
      credentials:"omit",referrerPolicy:"no-referrer",signal});
    const response=await transport(request);
    if(requireOrigin&&(response.url!==request.url||response.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")){
      void response.body?.cancel().catch(()=>{});throw new Error("Image response unconfirmed");
    }
    const bytes=await bounded(response,64*1024,signal);
    const reply=z.object({request_id:uuid}).parse(requireOrigin?strictJson(new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes)):parseJson(bytes));
    return {requestId:reply.request_id.toLowerCase(),responseSha256:hash(bytes)};
  });
}
export function createSyntheticFluxImageSubmit(fixture:(request:Request)=>Promise<Response>){
  return async(raw:unknown)=>{
    const {body}=prepare(raw);
    return {request_id:(await submitImage(body,"fixture-only",fixture)).requestId};
  };
}
const scopeSchema=z.object({userId:uuid,jobKey:digest,claimToken:uuid}).strict();
type FluxIntent=Readonly<z.infer<typeof scopeSchema>&{provider:typeof FLUX_IMAGE_PROVIDER;requestSha256:string;
  generationKeyIdSha256:string;projectRef:string;billingScopeSha256:string}>;
type FluxReceipt=Readonly<FluxIntent&{requestId:string;responseSha256:string}>;
type PreparedFluxConfig=Readonly<{mode:"disabled"}>|Readonly<{
  mode:"approved-pilot";scope:z.infer<typeof scopeSchema>;projectRef:string;billingScopeSha256:string;falKey:string;
  // A trusted operator adapter must first validate the isolated project,
  // independent account/credential evidence and retirement guard, AND
  // atomically consume the exact scoped budget grant. No such live port is
  // installed. The input/ACK is not itself authentication or permission.
  authorize:(intent:FluxIntent,signal:AbortSignal)=>Promise<unknown>;
  recordReceipt:(receipt:FluxReceipt,signal:AbortSignal)=>Promise<unknown>;
  transport:(request:Request)=>Promise<Response>;
}>;
const defer=(reason:"invalid_claim"|"credential_unavailable"|"not_admitted"|"admission_unconfirmed"|"submission_unconfirmed"|"receipt_unconfirmed")=>
  ({kind:"deferred" as const,reason});

// Dormant composition, no provider fetch default, environment lookup or public
// route. A potentially consumed grant is never retried or refunded by this
// adapter. An unknown acknowledgement must be reconciled by the operator.
export function createPreparedFluxImagePilot(config:PreparedFluxConfig){
  if(config.mode!=="approved-pilot")return async(raw:unknown)=>{void raw;return {kind:"disabled" as const};};
  const owner=scopeSchema.parse(config.scope);
  const projectRef=z.string().regex(/^[a-z0-9]{20}$/).parse(config.projectRef);
  if(projectRef==="iyckoxyjjnsuaykcjzee")throw new Error("Protected pilot project");
  const billingScopeSha256=digest.parse(config.billingScopeSha256);
  const {falKey,authorize,recordReceipt,transport}=config;
  const credential=typeof falKey==="string"?/^([A-Za-z0-9_-]{1,160}):([!-~]{1,350})$/.exec(falKey):null;
  return async(raw:unknown)=>{
    let plan:ReturnType<typeof prepare>;
    try{plan=prepare(raw);}catch{return defer("invalid_claim");}
    if(plan.c.jobKey!==owner.jobKey||plan.c.claimToken!==owner.claimToken)return defer("invalid_claim");
    if(!credential||credential[0]!==falKey||credential[2].includes(":"))return defer("credential_unavailable");
    const intent:FluxIntent=Object.freeze({...owner,...plan.intent,projectRef,billingScopeSha256,generationKeyIdSha256:hash(credential[1])});
    try{
      const allowed=await exchange(5000,async signal=>{
        const result=await authorize(intent,signal);signal.throwIfAborted();return result;
      });
      if(allowed!==true)return defer("not_admitted");
    }catch{return defer("admission_unconfirmed");}
    // A claim can expire while the grant is being consumed. Do not send it
    // afterwards and do not assume a consumed grant can be reclaimed.
    if(Date.parse(plan.c.claimExpiresAt)<=Date.now())return defer("submission_unconfirmed");
    let captured:Awaited<ReturnType<typeof submitImage>>;
    try{captured=await submitImage(plan.body,falKey,transport,true);}
    catch{return defer("submission_unconfirmed");}
    try{
      const receipt=Object.freeze({...intent,...captured});
      const ack=await exchange(5000,async signal=>{
        const result=await recordReceipt(receipt,signal);signal.throwIfAborted();return result;
      });
      if(ack===true)return {kind:"bound" as const,provider:FLUX_IMAGE_PROVIDER,requestId:captured.requestId};
    }catch{/* Potentially bound: never resend. */}
    return defer("receipt_unconfirmed");
  };
}
type ImagePilotConfig=Readonly<{mode:"disabled"}>|Readonly<{
  mode:"simulation";projectUrl:string;serviceCredential:string;fetcher:typeof fetch;
  scope:z.infer<typeof scopeSchema>;fixture:(request:Request)=>Promise<Response>;
}>;

// Disposable-stack only. No live provider credential, network fallback,
// automatic grant issuance, or route. Admission and receipt are atomic DB RPCs.
export function createSimulatedFluxImagePilot(config:ImagePilotConfig){
  if(config.mode==="disabled")return async(raw:unknown)=>{void raw;return {kind:"disabled" as const};};
  const owner=scopeSchema.parse(config.scope),url=new URL(config.projectUrl);
  if(!["http://127.0.0.1:54321","http://localhost:54321"].includes(url.origin)||
    url.pathname!=="/"||url.username||url.password||url.search||url.hash||
    !config.serviceCredential||/\s/.test(config.serviceCredential))throw new Error("Invalid disposable image pilot configuration");
  const fetcher=config.fetcher,fixture=config.fixture;
  const headers:Record<string,string>={apikey:config.serviceCredential,"Content-Type":"application/json"};
  if(!config.serviceCredential.startsWith("sb_secret_"))headers.Authorization="Bearer "+config.serviceCredential;
  async function rpc(name:"begin_shopee_image_submission"|"record_shopee_image_submission_receipt",body:object){
    const r=await fetcher(url.origin+"/rest/v1/rpc/"+name,{method:"POST",headers,
      redirect:"error",cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(5000),
      body:JSON.stringify({p_user:owner.userId,p_key:owner.jobKey,p_claim:owner.claimToken,p_provider:FLUX_IMAGE_PROVIDER,...body})});
    if(!r.ok||r.redirected){void r.body?.cancel().catch(()=>{});throw new Error("Image RPC unconfirmed");}
    return z.boolean().parse(await r.json());
  }
  return async(raw:unknown)=>{
    let plan:ReturnType<typeof prepare>;
    try{plan=prepare(raw);}catch{return {kind:"deferred" as const,reason:"invalid_claim" as const};}
    if(plan.c.jobKey!==owner.jobKey||plan.c.claimToken!==owner.claimToken)
      return {kind:"deferred" as const,reason:"invalid_claim" as const};
    const p_request_sha=plan.intent.requestSha256;
    try{
      if(!await rpc("begin_shopee_image_submission",{p_request_sha}))
        return {kind:"deferred" as const,reason:"not_admitted" as const};
    }catch{return {kind:"deferred" as const,reason:"admission_unconfirmed" as const};}
    let receipt:Awaited<ReturnType<typeof submitImage>>;
    try{receipt=await submitImage(plan.body,"fixture-only",fixture);}
    catch{return {kind:"deferred" as const,reason:"submission_unconfirmed" as const};}
    try{
      if(await rpc("record_shopee_image_submission_receipt",{p_request_sha,p_request:receipt.requestId,p_response_sha:receipt.responseSha256}))
        return {kind:"bound" as const,provider:FLUX_IMAGE_PROVIDER,requestId:receipt.requestId};
    }catch{/* Uncertain receipt; never send again. */}
    return {kind:"deferred" as const,reason:"receipt_unconfirmed" as const};
  };
}
const binding=z.object({jobKey:digest,fingerprint:digest,workspaceId:uuid,userId:uuid,
  claimToken:uuid,provider:z.literal(FLUX_IMAGE_PROVIDER),requestId:uuid});
const context=binding.extend({format:z.literal("image"),status:z.enum(["dispatching","reconciliation_required"]),
  revision:z.union([z.literal(2),z.literal(3)])}).strict().refine(c=>(c.status==="dispatching")===(c.revision===2));
const statusSchema=z.object({request_id:uuid,status:z.enum(["IN_QUEUE","IN_PROGRESS","COMPLETED"]),
  error:z.string().nullable().optional(),error_type:z.string().nullable().optional()});
const resultSchema=z.object({request_id:uuid.optional(),has_nsfw_concepts:z.tuple([z.literal(false)]),
  images:z.tuple([z.object({url:z.string().max(4096),width:z.literal(width),height:z.literal(height),
    content_type:z.literal("image/jpeg")})])});
const inspection=z.object({mime:z.literal("image/jpeg"),width:z.literal(width),height:z.literal(height),
  durationSeconds:z.null(),approved:z.literal(true)}).strict();
function assetUrl(raw:string){
  const u=new URL(raw);
  if(u.protocol!=="https:"||u.hostname!=="v3b.fal.media"||u.port||u.username||u.password||u.hash||
    !u.pathname.startsWith("/files/")||!(/\.jpe?g$/i.test(u.pathname)))throw new Error("Unapproved image origin");
  return u.href;
}
const stableUuid=(s:string)=>s.slice(0,8)+"-"+s.slice(8,12)+"-8"+s.slice(13,16)+"-a"+s.slice(17,20)+"-"+s.slice(20,32);
type Storage=Pick<ReturnType<typeof createPrivateMediaStore>,"store">;

// Read/verify only, explicitly injected transport (no default network).
// The persisted context is trusted server data, never a browser or webhook URL.
export function createFluxImagePoll(ports:Readonly<{falKey:string;fetcher:typeof fetch;
  storage:Storage;inspect:MediaVerificationPorts["inspect"]}>):MediaVerificationPorts["poll"]{
  async function get(url:string,auth:string|undefined,max:number,ms:number,mime?:string){
    return exchange(ms,async signal=>{
      const r=await ports.fetcher(url,{method:"GET",headers:auth?{Authorization:auth}:{},
        redirect:"error",cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal});
      if(mime&&r.headers.get("content-type")?.split(";")[0]?.trim()!==mime){
        void r.body?.cancel().catch(()=>{});throw new Error("Unexpected image MIME");
      }
      return bounded(r,max,signal);
    });
  }
  return async raw=>{
    const c=context.parse(raw),b=binding.parse(c);
    const receiptId=hash(JSON.stringify(["flux-image-receipt-v1",c.jobKey,c.provider,c.requestId]));
    const unknown=()=>({...b,receiptId,status:"unknown" as const});
    if(!ports.falKey||/\s/.test(ports.falKey))return unknown();
    const auth="Key "+ports.falKey,base=resultBase+c.requestId;
    try{
      const status=statusSchema.parse(parseJson(await get(base+"/status",auth,256*1024,5000)));
      if(status.request_id!==c.requestId||status.error||status.error_type)return unknown();
      if(status.status!=="COMPLETED")return {...b,receiptId,status:"pending" as const};
      const result=resultSchema.parse(parseJson(await get(base,auth,256*1024,5000)));
      if(result.request_id!==undefined&&result.request_id!==c.requestId)return unknown();
      const bytes=await get(assetUrl(result.images[0].url),undefined,maxImage,30000,"image/jpeg");
      const sha256=hash(bytes);
      inspection.parse(await ports.inspect(bytes));
      if(hash(bytes)!==sha256)return unknown();
      const outputId=hash(JSON.stringify(["flux-image-output-v1",c.jobKey,c.provider,c.requestId]));
      const assetId=stableUuid(hash(JSON.stringify(["flux-image-asset-v1",outputId,sha256])));
      const manifest={assetId,outputId,sha256,byteLength:bytes.byteLength,mime:"image/jpeg" as const};
      const stored=await ports.storage.store(c,manifest,bytes);
      if(stored.assetId!==assetId)return unknown();
      return {...b,receiptId,status:"succeeded" as const,outputId,sha256,byteLength:bytes.byteLength,mime:"image/jpeg" as const};
    }catch{return unknown();}
  };
}

// Existing recovery performs a second private read, proof CAS and settlement.
export function createFluxImageRecoveryWorker(ports:Readonly<{
  rpc:Pick<MediaRecoveryPorts,"load"|"record"|"settle">;
  storage:Pick<ReturnType<typeof createPrivateMediaStore>,"store"|"readPrivate">;
  inspect:MediaVerificationPorts["inspect"];falKey:string;fetcher:typeof fetch;
}>){
  const poll=createFluxImagePoll(ports);
  return (jobKey:unknown)=>recoverMediaJob(jobKey,{
    ...ports.rpc,verification:{poll,readPrivate:ports.storage.readPrivate,inspect:ports.inspect},
  });
}
