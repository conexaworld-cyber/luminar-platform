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

type EventSource=Readonly<{takeDue:(userId:string,limit:number)=>Promise<unknown>}>;
type RepairDiscovery=Readonly<{listDueAccounts:(after:string|null,limit:number)=>Promise<string[]>}>;
type TickReport={kind:"invalid_account"|"unavailable"|"completed";attempted:number;bound:number;deferred:number};

// A single explicit tick for a trusted account wake. The reservation row is
// the durable source; duplicate delivery is allowed, duplicate submission is
// not. The delivery delay is persisted by SQL, not a local timer.
// No account waits for another account's tick. Bounded parallel work is only
// within this account; no automatic runtime, provider adapter or global FIFO.
export async function runAccountVideoDispatchTick(rawUser:unknown,ports:ScopedPorts & EventSource):Promise<TickReport>{
  const actor=user.safeParse(rawUser);
  const blank={attempted:0,bound:0,deferred:0};
  if(!actor.success)return {kind:"invalid_account",...blank};
  let events:Event[];
  try {
    events=z.array(eventSchema).max(3).parse(await ports.takeDue(actor.data,3));
    if(events.some(e=>e.userId!==actor.data)||new Set(events.map(e=>e.jobKey)).size!==events.length)
      return {kind:"unavailable",...blank};
  }catch{return {kind:"unavailable",...blank};}
  const reports=await Promise.all(events.map(async e=>{
    try{return await dispatchAccountVideoEvent(e,ports);}
    catch{return {kind:"deferred" as const,reason:"unconfirmed"};}
  }));
  const bound=reports.filter(r=>r.kind==="bound").length;
  return {kind:"completed",attempted:events.length,bound,deferred:events.length-bound};
}

type Config=Readonly<{projectUrl:string;serviceCredential:string}>;
// Service-only adapter; not a provider adapter. No submit function, no
// environment discovery, no production route, no automatic RPC retries.
export function createAccountVideoDispatchRpc(config:Config):Omit<ScopedPorts,"submit"> & EventSource & RepairDiscovery{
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
    takeDue:async(u,limit)=>rpc("take_due_shopee_account_video_events",{
      p_user:user.parse(u),p_limit:z.number().int().min(1).max(10).parse(limit)}),
    listDueAccounts:async(after,limit)=>{
      const cursor=user.nullable().parse(after);
      const bounded=z.number().int().min(1).max(100).parse(limit);
      const rows=z.array(z.object({userId:user}).strict()).max(bounded).parse(await rpc("list_due_shopee_video_accounts",{
        p_after:cursor,p_limit:bounded}));
      const users=rows.map(r=>r.userId);
      if(users.some((u,i)=>i===0?cursor!==null&&u<=cursor:u<=users[i-1]))throw new Error("Invalid due account page");
      return users;
    },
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
