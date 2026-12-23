import "server-only";
import { z } from "zod";
import type { createFalWebhookVerifier } from "./media-fal-webhook";

const digest=z.string().regex(/^[a-f0-9]{64}$/);
const request=z.string().regex(/^[A-Za-z0-9_-]{1,160}$/);
const candidate=z.object({provider:z.literal("fal"),requestId:request,bodySha256:digest,evidenceSha256:digest}).strict();
type Candidate=z.infer<typeof candidate>;
const matched=z.object({kind:z.enum(["recorded","duplicate"]),jobKey:digest,userId:z.string().uuid(),requestId:request}).strict();
const ignored=z.object({kind:z.enum(["unmatched","inactive","conflict"])}).strict();
type Wake=Readonly<{kind:"account-video-recovery";jobKey:string;userId:string}>;
type Ports=Readonly<{
  verify:ReturnType<typeof createFalWebhookVerifier>;
  record:(evidence:Candidate)=>Promise<unknown>;
  // Trusted account-scoped RECOVERY wake only. A durable transport must
  // acknowledge acceptance, not completion. Never send a generation event.
  wake:(event:Wake)=>Promise<unknown>;
}>;
type Report={kind:"unverified"|"unmatched"|"inactive"|"conflict"|"unconfirmed"|"wake_acknowledged"|"wake_unconfirmed"};

// Server-only ingress contract, not an enabled HTTP endpoint. The provider
// can never select a Luminar user, job, asset URL or credit operation.
// Duplicate callbacks may republish a recovery wake after a lost ACK;
// the persisted job's existing proof/settlement checks remain authoritative.
export async function ingestFalVideoCallback(headers:Headers,raw:Uint8Array,ports:Ports):Promise<Report>{
  let evidence:Candidate;
  try{
    const result=await ports.verify(headers,raw);
    if(result.kind!=="authenticated_candidate")return {kind:"unverified"};
    evidence=candidate.parse(result.evidence);
  }catch{return {kind:"unverified"};}
  let response:unknown;
  try{response=await ports.record(evidence);}catch{return {kind:"unconfirmed"};}
  const ignoredResult=ignored.safeParse(response);
  if(ignoredResult.success)return {kind:ignoredResult.data.kind};
  const binding=matched.safeParse(response);
  if(!binding.success||binding.data.requestId!==evidence.requestId)return {kind:"unconfirmed"};
  try{
    const acknowledged=await ports.wake({kind:"account-video-recovery",jobKey:binding.data.jobKey,userId:binding.data.userId});
    return {kind:acknowledged===true?"wake_acknowledged":"wake_unconfirmed"};
  }catch{return {kind:"wake_unconfirmed"};}
}

// Explicit service-only configuration; no default network, provider POST,
// route, or credentials from the browser. Only sanitized evidence reaches SQL.
export function createFalVideoCallbackRpc(config:Readonly<{projectUrl:string;serviceCredential:string;fetcher:typeof fetch}>):Ports["record"]{
  const url=new URL(config.projectUrl);
  if((url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))||
    url.pathname!=="/"||url.username||url.password||url.search||url.hash||
    !config.serviceCredential||/\s/.test(config.serviceCredential))throw new Error("Invalid callback RPC configuration");
  const auth:Record<string,string>={apikey:config.serviceCredential,"Content-Type":"application/json"};
  if(!config.serviceCredential.startsWith("sb_secret_"))auth.Authorization="Bearer "+config.serviceCredential;
  return async raw=>{
    const e=candidate.parse(raw);
    const response=await config.fetcher(url.origin+"/rest/v1/rpc/record_shopee_fal_video_callback",{
      method:"POST",headers:auth,redirect:"error",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(5000),
      body:JSON.stringify({p_request:e.requestId,p_body_sha:e.bodySha256,p_evidence_sha:e.evidenceSha256}),
    });
    if(!response.ok||response.redirected)throw new Error("Callback record unconfirmed");
    return response.json();
  };
}
