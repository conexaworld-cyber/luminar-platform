import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { strictJson } from "./media-fal-billing-evidence";

const digest=z.string().regex(/^[a-f0-9]{64}$/);
const username=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const keyId=z.string().regex(/^[A-Za-z0-9_-]{1,160}$/);
const project=z.string().regex(/^[a-z0-9]{20}$/);
const contextSchema=z.object({jobKey:digest,userId:z.string().uuid(),projectRef:project,
  provider:z.enum(["fal-minimax-h3-max","fal-flux-schnell"]),requestSha256:digest,billingScopeSha256:digest}).strict();
type Context=Readonly<z.infer<typeof contextSchema>>;
const sha=(raw:string|Uint8Array)=>createHash("sha256").update(raw).digest("hex");
const keySchema=z.object({key_id:keyId,mode:z.enum(["preset","custom","legacy"]),preset:z.string().optional(),
  permissions:z.array(z.string().regex(/^[a-z0-9:_-]{1,128}$/)).min(1).max(128).optional(),
  created_at:z.iso.datetime({offset:true}),expires_at:z.iso.datetime({offset:true}).nullable()});
const cursor=z.string().regex(/^[A-Za-z0-9_+/=-]{1,1024}$/);
const pageSchema=z.object({keys:z.array(keySchema).max(100),next_cursor:cursor.nullable(),has_more:z.boolean()});
const genRequired=["models:requests:read","models:requests:submit"];
const genAllowed=new Set([...genRequired,"models:list"]);
// The billing preset evolves at fal; require the two reads and reject write,
// submission, broad or undocumented action names (fail closed on changes).
const billAllowed=new Set(["billing:usage:read","billing:invoices:read","billing:contracts:read",
  "billing:settings:read","auth:keys:read","models:list","account:users:read","account:settings:read"]);
const billRequired=["billing:usage:read","auth:keys:read"];
const maxBytes=64*1024,maxPages=10,deadlineMs=10000;
function credentialId(raw:unknown):string|null {
  if(typeof raw!=="string"||raw.length>512)return null;
  const m=/^([A-Za-z0-9_-]{1,160}):([!-~]{1,350})$/.exec(raw);
  return m&&!m[2].includes(":")?m[1]:null;
}
export function describeFalAccountScope(projectRef:unknown,accountUsername:unknown):string|null {
  const p=project.safeParse(projectRef),u=username.safeParse(accountUsername);
  return p.success&&u.success?sha(JSON.stringify(["luminar-fal-account-scope-v1",p.data,u.data])):null;
}
type IdentityEvidence=Readonly<{version:1;context:Context;observedAt:string;generationKeyIdSha256:string;
  billingKeyIdSha256:string;accountBodySha256:string;inventoryPageSha256:readonly string[]}>;
const evidenceSchema=z.object({version:z.literal(1),context:contextSchema,observedAt:z.iso.datetime({precision:3}),
  generationKeyIdSha256:digest,billingKeyIdSha256:digest,accountBodySha256:digest,
  inventoryPageSha256:z.array(digest).min(1).max(maxPages)}).strict();
// Recheck a historical observation against a separately trusted digest and
// dispatch time. Requiring the same billing key ID deliberately holds rotated
// credentials until an audited migration exists. This is NOT proof of origin.
export function inspectFalDispatchIdentity(raw:unknown,expectedContext:unknown,expectedDigest:unknown,dispatchedAt:unknown):IdentityEvidence|null {
  const evidence=evidenceSchema.safeParse(raw),context=contextSchema.safeParse(expectedContext),
    expected=digest.safeParse(expectedDigest),stamp=z.iso.datetime({offset:true}).safeParse(dispatchedAt);
  if(!evidence.success||!context.success||!expected.success||!stamp.success)return null;
  const e=evidence.data,elapsed=Date.parse(stamp.data)-Date.parse(e.observedAt);
  return elapsed>=0&&elapsed<=60000&&e.generationKeyIdSha256!==e.billingKeyIdSha256&&
    JSON.stringify(context.data)===JSON.stringify(e.context)&&sha(JSON.stringify(e))===expected.data?e:null;
}
export function matchesFalDispatchIdentity(raw:unknown,expectedContext:unknown,expectedDigest:unknown,
  billingKey:unknown,dispatchedAt:unknown):boolean {
  const e=inspectFalDispatchIdentity(raw,expectedContext,expectedDigest,dispatchedAt),id=credentialId(billingKey);
  return !!e&&!!id&&e.billingKeyIdSha256===sha(id);
}
type Config=Readonly<{mode:"disabled"}>|Readonly<{mode:"isolated-read-only";
  expectedUsername:string;billingKey:string;transport:(request:Request)=>Promise<Response>;
  // Trusted durable operator ports, not public HTTP or service-role RPCs.
  authorize:(context:Context,signal:AbortSignal)=>Promise<unknown>;
  checkCredentialPair:FalCredentialPairGuard;
  persist:(evidence:IdentityEvidence,digest:string,signal:AbortSignal)=>Promise<unknown>;
}>;
const failure=(reason:"disabled"|"invalid_context"|"credential_unavailable"|"authorization_unconfirmed"|"identity_unconfirmed"|"timeout"|"binding_unconfirmed")=>
  ({kind:"unconfirmed" as const,reason,sourceAuthenticated:false as const,canDispatch:false as const});
async function get(url:string,key:string,transport:Extract<Config,{mode:"isolated-read-only"}>["transport"],signal:AbortSignal){
  signal.throwIfAborted();
  const req=new Request(url,{method:"GET",headers:{Accept:"application/json",Authorization:"Key "+key},
    credentials:"omit",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer",signal});
  const r=await transport(req);
  const length=r.headers.get("content-length");
  if(signal.aborted||r.status!==200||r.redirected||r.url!==req.url||!r.body||
    r.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||
    (length!==null&&(!/^\d{1,8}$/.test(length)||Number(length)>maxBytes))){
    void r.body?.cancel().catch(()=>{});throw Error("Identity response unavailable");
  }
  const reader=r.body.getReader(),buf=new Uint8Array(maxBytes);let size=0;
  const abort=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener("abort",abort,{once:true});
  try{
    for(;;){signal.throwIfAborted();const {done,value}=await reader.read();signal.throwIfAborted();if(done)break;
      if(value.byteLength>maxBytes-size)throw Error("Identity response too large");buf.set(value,size);size+=value.byteLength;}
    if(!size)throw Error("Empty identity response");
    const bytes=buf.subarray(0,size);
    return {json:strictJson(new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes)),sha256:sha(bytes)};
  }finally{signal.removeEventListener("abort",abort);void reader.cancel().catch(()=>{});reader.releaseLock();}
}
function eligible(row:z.infer<typeof keySchema>,kind:"generation"|"billing",now:number){
  const p=row.permissions,required=kind==="generation"?genRequired:billRequired,allowed=kind==="generation"?genAllowed:billAllowed;
  return Date.parse(row.created_at)<=now&&(row.expires_at===null||Date.parse(row.expires_at)>now)&&
    (kind==="generation"?row.mode==="custom"&&row.preset===undefined:row.mode==="preset"&&row.preset==="BILLING")&&
    !!p&&new Set(p).size===p.length&&required.every(v=>p.includes(v))&&p.every(v=>allowed.has(v));
}
// Preparatory observation only. No provider POST, credential resolver, runtime
// wiring or actual durable store. The inventory identifies key IDs, not proof
// of possession of a generation secret. A matching username is not an immutable
// provider account identifier or proof of pooled-billing ownership.
export function createFalDispatchIdentityGate(config:Config){
  if(config.mode!=="isolated-read-only")return async(_context:unknown,_generationKey:unknown)=>{void _context;void _generationKey;return failure("disabled");};
  const {expectedUsername,billingKey,transport,authorize,persist,checkCredentialPair}=config;
  return async(rawContext:unknown,generationKey:unknown)=>{
    const p=contextSchema.safeParse(rawContext);
    if(!p.success||describeFalAccountScope(p.data.projectRef,expectedUsername)!==p.data.billingScopeSha256)return failure("invalid_context");
    const context=Object.freeze(p.data),genId=credentialId(generationKey),billId=credentialId(billingKey);
    if(!genId||!billId||genId===billId)return failure("credential_unavailable");
    const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
    const allowed=async()=>{
      controller.signal.throwIfAborted();
      const result=await checkCredentialPair(sha(genId),sha(billId),controller.signal);
      controller.signal.throwIfAborted();
      return result===true;
    };
    const run=async()=>{
      try{if(await authorize(context,controller.signal)!==true)return failure("authorization_unconfirmed");}
      catch{return failure("authorization_unconfirmed");}
      try{
        if(!await allowed())return failure("credential_unavailable");
        const account=await get("https://api.fal.ai/v1/account/billing",billingKey,transport,controller.signal);
        // No expand for credits or creator information.
        if(!z.object({username:z.literal(expectedUsername)}).strict().safeParse(account.json).success)return failure("identity_unconfirmed");
        const seen=new Set<string>(),cursors=new Set<string>(),hashes:string[]=[];
        let gen:z.infer<typeof keySchema>|undefined,bill:z.infer<typeof keySchema>|undefined,next:string|null=null;
        for(let i=0;i<maxPages;i++){
          const url=new URL("https://api.fal.ai/v1/keys");url.searchParams.set("limit","50");if(next!==null)url.searchParams.set("cursor",next);
          if(!await allowed())return failure("credential_unavailable");
          const response=await get(url.href,billingKey,transport,controller.signal),page=pageSchema.parse(response.json);
          hashes.push(response.sha256);
          if(page.has_more!==(page.next_cursor!==null))return failure("identity_unconfirmed");
          for(const key of page.keys){if(seen.has(key.key_id))return failure("identity_unconfirmed");seen.add(key.key_id);
            if(key.key_id===genId)gen=key;if(key.key_id===billId)bill=key;}
          next=page.next_cursor;
          if(next===null)break;
          if(!page.keys.length||cursors.has(next)||i===maxPages-1)return failure("identity_unconfirmed");cursors.add(next);
        }
        const now=Date.now();
        if(!gen||!bill||!eligible(gen,"generation",now)||!eligible(bill,"billing",now))return failure("identity_unconfirmed");
        const evidence:IdentityEvidence=Object.freeze({version:1,context,observedAt:new Date(now).toISOString(),
          generationKeyIdSha256:sha(genId),billingKeyIdSha256:sha(billId),accountBodySha256:account.sha256,inventoryPageSha256:Object.freeze(hashes)});
        if(!await allowed())return failure("credential_unavailable");
        const identitySha256=sha(JSON.stringify(evidence));
        try{controller.signal.throwIfAborted();const receipt=await persist(evidence,identitySha256,controller.signal);
          controller.signal.throwIfAborted();if(receipt!==identitySha256)return failure("binding_unconfirmed");}
        catch{return failure(controller.signal.aborted?"timeout":"binding_unconfirmed");}
        return {kind:"identity_candidate" as const,identitySha256,billingScopeSha256:context.billingScopeSha256,
          sourceAuthenticated:false as const,canDispatch:false as const};
      }catch{return failure(controller.signal.aborted?"timeout":"identity_unconfirmed");}
    };
    try{const timeout=new Promise<ReturnType<typeof failure>>(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(failure("timeout"));},deadlineMs);});
      return await Promise.race([run(),timeout]);}finally{clearTimeout(timer);}
  };
}

const readReferenceSchema=z.object({readId:z.string().uuid(),jobKey:digest,userId:z.string().uuid(),projectRef:project,billingScopeSha256:digest}).strict();
// The executor MUST be an independently authenticated private operator SQL
// connection, not REST/RPC or a browser credential. No driver, URL, role
// escalation or implicit connection here. Return exactly one scalar result.
export function createFalDispatchIdentityStore(query:(sql:string,params:readonly string[],signal:AbortSignal)=>Promise<unknown>){
  return {
    persist:async(evidence:IdentityEvidence,identitySha256:string,signal:AbortSignal)=>{
      signal.throwIfAborted();
      const parsed=evidenceSchema.safeParse(evidence);
      if(!parsed.success||!digest.safeParse(identitySha256).success)throw Error("Identity manifest unavailable");
      const manifest=JSON.stringify(parsed.data),c=parsed.data.context;
      if(sha(manifest)!==identitySha256)throw Error("Identity manifest unavailable");
      const result=await query("select luminar_media_internal.record_pilot_fal_dispatch_identity($1,$2,$3,$4,$5,$6)",
        [c.jobKey,c.userId,c.projectRef,c.billingScopeSha256,manifest,identitySha256],signal);
      signal.throwIfAborted();
      if(result!==identitySha256)throw Error("Identity storage unconfirmed");
      return result;
    },
    load:async(rawReference:unknown,signal:AbortSignal)=>{
      signal.throwIfAborted();
      const r=readReferenceSchema.parse(rawReference);
      const result=await query("select luminar_media_internal.load_pilot_fal_dispatch_identity($1,$2,$3,$4,$5)",
        [r.readId,r.jobKey,r.userId,r.projectRef,r.billingScopeSha256],signal);
      signal.throwIfAborted();return result;
    },
  };
}

// Fixed GET status probe for an already bound request; no submit, result
// download, cancellation, or retry. Positive response is a possession
// candidate ONLY; fal's status response does not identify the submitting key.
export async function probeFalGenerationCredential(provider:Context["provider"],requestId:unknown,generationKey:unknown,
  expectedKeyIdSha256:unknown,transport:Extract<Config,{mode:"isolated-read-only"}>["transport"],signal:AbortSignal){
  const id=credentialId(generationKey);
  if(!id||sha(id)!==expectedKeyIdSha256||typeof generationKey!=="string"||
    typeof requestId!=="string"||!/^[A-Za-z0-9_-]{1,160}$/.test(requestId))return null;
  const base=provider==="fal-minimax-h3-max"?"minimax/h3-max":provider==="fal-flux-schnell"?"fal-ai/flux":null;
  if(!base)return null;
  try{
    const r=await get(`https://queue.fal.run/${base}/requests/${requestId}/status`,generationKey,transport,signal);
    signal.throwIfAborted();
    const parsed=z.object({request_id:z.literal(requestId),status:z.literal("COMPLETED")}).safeParse(r.json);
    return parsed.success?r.sha256:null;
  }catch{return null;}
}

export type FalCredentialPairGuard=(generation:string,billing:string,signal:AbortSignal)=>Promise<unknown>;
const retirementSchema=z.object({keyIdSha256:digest,reason:z.enum(["rotated","compromised","withdrawn"]),evidenceSha256:digest}).strict();
export function createFalCredentialRetirementStore(query:(sql:string,params:readonly string[],signal:AbortSignal)=>Promise<unknown>){
  return {
    checkPair:async(generation:string,billing:string,signal:AbortSignal)=>{
      signal.throwIfAborted();
      if(!digest.safeParse(generation).success||!digest.safeParse(billing).success||generation===billing)return false;
      const result=await query("select luminar_media_internal.check_pilot_fal_credential_pair($1,$2)",[generation,billing],signal);
      signal.throwIfAborted();
      return result===true;
    },
    retire:async(raw:unknown,signal:AbortSignal)=>{
      signal.throwIfAborted();
      const r=retirementSchema.parse(raw);
      const receipt=sha(JSON.stringify(["fal-credential-retirement-v1",r.keyIdSha256,r.reason,r.evidenceSha256]));
      const result=await query("select luminar_media_internal.retire_pilot_fal_credential($1,$2,$3,$4)",
        [r.keyIdSha256,r.reason,r.evidenceSha256,receipt],signal);
      signal.throwIfAborted();
      if(result!==receipt)throw Error("Credential retirement unconfirmed");
      return receipt;
    },
  };
}
