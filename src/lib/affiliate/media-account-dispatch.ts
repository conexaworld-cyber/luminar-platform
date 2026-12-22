import "server-only";
import { z } from "zod";
import { dispatchExternalVideo, externalVideoClaimSchema, type ExternalVideoDispatchPorts } from "./media-external-video";

const key=z.string().regex(/^[a-f0-9]{64}$/);
const user=z.string().uuid().transform(value=>value.toLowerCase());
const eventSchema=z.object({userId:user,jobKey:key,revision:z.literal(1)}).strict();
const scopedClaim=externalVideoClaimSchema.extend({userId:user});
type Event=z.infer<typeof eventSchema>;
type ScopedPorts=Readonly<{
  claim:(event:Event)=>Promise<unknown>;
  begin:(userId:string,...args:Parameters<ExternalVideoDispatchPorts["begin"]>)=>Promise<unknown>;
  bind:(userId:string,...args:Parameters<ExternalVideoDispatchPorts["bind"]>)=>Promise<unknown>;
  submit:ExternalVideoDispatchPorts["submit"];
}>;
type DispatchReport={kind:"bound"}|{kind:"deferred";reason:string};

// One trusted durable event, one attempt. No global coordinator, FIFO,
// batch lock, shared promise, timer or automatic fallback. The event must
// originate from an authenticated persisted job, never client input.
// A null claim is deliberately ambiguous (duplicate, disabled, own quota,
// ineligible or wrong scope). Never submit or retry on an uncertain claim.
export async function dispatchAccountVideoEvent(raw:unknown,ports:ScopedPorts):Promise<DispatchReport>{
  const parsed=eventSchema.safeParse(raw);
  if(!parsed.success)return {kind:"deferred",reason:"invalid_event"};
  const event=parsed.data;
  let result:unknown;
  try {result=await ports.claim(event);} catch {return {kind:"deferred",reason:"claim_unconfirmed"};}
  if(result===null)return {kind:"deferred",reason:"not_admitted"};
  const claim=scopedClaim.safeParse(result);
  if(!claim.success||claim.data.userId!==event.userId||claim.data.jobKey!==event.jobKey)
    return {kind:"deferred",reason:"invalid_claim"};
  const {userId,...video}=claim.data;
  const outcome=await dispatchExternalVideo(video,{
    begin:(...args)=>ports.begin(userId,...args),
    bind:(...args)=>ports.bind(userId,...args),
    submit:ports.submit,
  });
  // Logs/reports must not reveal provider receipt, claim token or prompt.
  return outcome.kind==="bound"?{kind:"bound"}:outcome;
}

type Config=Readonly<{projectUrl:string;serviceCredential:string}>;
// Service-only adapter; not a provider adapter. No submit function, no
// environment discovery, no production route, no automatic RPC retries.
export function createAccountVideoDispatchRpc(config:Config):Omit<ScopedPorts,"submit">{
  const url=new URL(config.projectUrl);
  if((url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))||
    url.pathname!=="/"||url.username||url.password||url.search||url.hash||
    !config.serviceCredential||/\s/.test(config.serviceCredential))throw new Error("Invalid video RPC configuration");
  const headers:Record<string,string>={apikey:config.serviceCredential,"Content-Type":"application/json"};
  if(!config.serviceCredential.startsWith("sb_secret_"))headers.Authorization="Bearer "+config.serviceCredential;
  const provider=z.enum(["grok-imagine-video-1.5-lite","fal-minimax-h3-max"]);
  async function rpc(name:string,body:object):Promise<unknown>{
    const res=await fetch(url.origin+"/rest/v1/rpc/"+name,{method:"POST",headers,body:JSON.stringify(body),
      redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30_000)});
    if(!res.ok)throw new Error("Video dispatch RPC failed");
    return res.json();
  }
  return {
    claim:async raw=>{
      const e=eventSchema.parse(raw);
      return rpc("claim_shopee_account_video_job",{p_user:e.userId,p_key:e.jobKey,p_revision:e.revision});
    },
    begin:async(u,k,token,p)=>rpc("begin_shopee_account_video_dispatch",{
      p_user:user.parse(u),p_key:key.parse(k),p_claim:z.string().uuid().parse(token),p_provider:provider.parse(p)}),
    bind:async(u,k,revision,token,p,request)=>rpc("bind_shopee_account_video_dispatch",{
      p_user:user.parse(u),p_key:key.parse(k),p_revision:z.literal(2).parse(revision),p_claim:z.string().uuid().parse(token),
      p_provider:provider.parse(p),p_request:z.string().regex(/^[A-Za-z0-9_-]{1,160}$/).parse(request)}),
  };
}
