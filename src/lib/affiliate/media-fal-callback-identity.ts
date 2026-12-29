import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { createFalWebhookVerifier } from "./media-fal-webhook";
import { parseFalBillingContext } from "./media-fal-billing-evidence";
import { inspectFalDispatchIdentity, probeFalGenerationCredential } from "./media-fal-dispatch-identity";

const digest=z.string().regex(/^[a-f0-9]{64}$/);
const referenceSchema=z.object({readId:z.string().uuid(),jobKey:digest,userId:z.string().uuid(),
  projectRef:z.string().regex(/^[a-z0-9]{20}$/),billingScopeSha256:digest}).strict();
type Reference=Readonly<z.infer<typeof referenceSchema>>;
const savedSchema=z.object({billingContext:z.unknown(),identity:z.object({evidence:z.unknown(),identitySha256:digest,
  dispatchedAt:z.iso.datetime({offset:true})}).strict()}).strict();
const approvalSchema=z.object({reference:referenceSchema,identitySha256:digest,requestId:z.string().regex(/^[A-Za-z0-9_-]{1,160}$/),
  providerAccountId:z.string().regex(/^[A-Za-z0-9_-]{1,160}$/),approvalSha256:digest,
  validFrom:z.iso.datetime({offset:true}),validUntil:z.iso.datetime({offset:true})}).strict();
const sha=(raw:string)=>createHash("sha256").update(raw).digest("hex");
type Config=Readonly<{mode:"disabled"}>|Readonly<{mode:"isolated-read-only";reference:Reference;
  generationKey:string;loadKeys:Parameters<typeof createFalWebhookVerifier>[0]["loadKeys"];
  // Ports are trusted, independently authenticated operator sources. The
  // approval must come from independent account verification, NOT the webhook,
  // a username guess, the inventory itself, or the caller's HTTP headers.
  loadBinding:(reference:Reference,signal:AbortSignal)=>Promise<unknown>;
  loadAccountApproval:(reference:Reference,signal:AbortSignal)=>Promise<unknown>;
  transport:(request:Request)=>Promise<Response>;now?:()=>number;
}>;
const fail=(reason:"disabled"|"binding_unconfirmed"|"approval_unconfirmed"|"signature_unconfirmed"|"credential_unconfirmed"|"timeout")=>
  ({kind:"unconfirmed" as const,reason,canWake:false as const,canRecordReview:false as const,canDispatch:false as const});

// Explicit administrative correlation for a preselected job/read authorization,
// not public ingress. A signature authenticates the signed account identifier,
// but mapping that ID to billing scope still requires independent evidence.
// Even a successful status probe only shows access to an existing request;
// it does not establish which key submitted it or shared billing ownership.
export function createFalCallbackIdentityGate(config:Config){
  if(config.mode!=="isolated-read-only")return async(_headers:Headers,_body:Uint8Array)=>{void _headers;void _body;return fail("disabled");};
  const parsed=referenceSchema.safeParse(config.reference);
  if(!parsed.success)return async()=>fail("binding_unconfirmed");
  const reference=Object.freeze(parsed.data),{generationKey,loadBinding,loadAccountApproval,loadKeys,transport}=config,now=config.now??Date.now;
  return async(headers:Headers,raw:Uint8Array)=>{
    if(!(raw instanceof Uint8Array)||!raw.length||raw.length>256*1024)return fail("signature_unconfirmed");
    const snapshot=new Headers(headers),body=new Uint8Array(raw),controller=new AbortController(),signal=controller.signal;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const run=async()=>{
      const saved=savedSchema.safeParse(await loadBinding(reference,signal));signal.throwIfAborted();
      if(!saved.success)return fail("binding_unconfirmed");
      const context=parseFalBillingContext(saved.data.billingContext),bound=saved.data.identity;
      if(!context||context.jobKey!==reference.jobKey||context.billingScopeSha256!==reference.billingScopeSha256)return fail("binding_unconfirmed");
      const observation=inspectFalDispatchIdentity(bound.evidence,{jobKey:reference.jobKey,userId:reference.userId,projectRef:reference.projectRef,
        provider:context.provider,requestSha256:context.requestSha256,billingScopeSha256:reference.billingScopeSha256},bound.identitySha256,bound.dispatchedAt);
      if(!observation||Date.parse(bound.dispatchedAt)>now())return fail("binding_unconfirmed");
      const approved=approvalSchema.safeParse(await loadAccountApproval(reference,signal));signal.throwIfAborted();
      if(!approved.success)return fail("approval_unconfirmed");
      const a=approved.data,from=Date.parse(a.validFrom),until=Date.parse(a.validUntil),valid=()=>until>now()&&from<=now();
      if(JSON.stringify(a.reference)!==JSON.stringify(reference)||a.identitySha256!==bound.identitySha256||a.requestId!==context.requestId||
        from>Date.parse(observation.observedAt)||!valid()||a.approvalSha256===bound.identitySha256)return fail("approval_unconfirmed");
      const verify=createFalWebhookVerifier({providerUserId:a.providerAccountId,loadKeys,now});
      const result=await verify(snapshot,body);signal.throwIfAborted();
      if(result.kind!=="authenticated_candidate"||result.evidence.requestId!==context.requestId)return fail("signature_unconfirmed");
      const signedAt=Number(snapshot.get("x-fal-webhook-timestamp"))*1000;
      // Provider timestamps are second-granular; tolerate the containing
      // second, but never a signed callback predating the local consumption.
      if(signedAt<Math.floor(Date.parse(bound.dispatchedAt)/1000)*1000||!valid())return fail("signature_unconfirmed");
      const statusBodySha256=await probeFalGenerationCredential(context.provider,context.requestId,generationKey,
        observation.generationKeyIdSha256,transport,signal);signal.throwIfAborted();
      if(!statusBodySha256||!valid())return fail("credential_unconfirmed");
      const evidence={identitySha256:bound.identitySha256,approvalSha256:a.approvalSha256,
        signedAccountSha256:sha(JSON.stringify(["fal-webhook-account-v1",a.providerAccountId])),
        callbackEvidenceSha256:result.evidence.evidenceSha256,statusBodySha256};
      return {kind:"correlation_candidate" as const,evidence:Object.freeze(evidence),
        correlationSha256:sha(JSON.stringify(["fal-callback-correlation-v1",reference,context.requestId,evidence])),
        sourceAuthenticated:false as const,canWake:false as const,canRecordReview:false as const,canDispatch:false as const};
    };
    try{
      const timeout=new Promise<ReturnType<typeof fail>>(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(fail("timeout"));},10000);});
      return await Promise.race([run().catch(()=>fail(signal.aborted?"timeout":"binding_unconfirmed")),timeout]);
    }finally{clearTimeout(timer);}
  };
}

// Read both existing operator functions in one SQL statement, no new privilege
// or storage. Exact same reference for both; no callback-controlled query.
export function createFalCallbackBindingLookup(query:(sql:string,params:readonly string[],signal:AbortSignal)=>Promise<unknown>){
  return async(raw:unknown,signal:AbortSignal)=>{
    signal.throwIfAborted();const r=referenceSchema.parse(raw);
    const result=await query("select pg_catalog.jsonb_build_object('billingContext',luminar_media_internal.load_pilot_fal_billing_read($1,$2,$3,$4,$5),'identity',luminar_media_internal.load_pilot_fal_dispatch_identity($1,$2,$3,$4,$5))",
      [r.readId,r.jobKey,r.userId,r.projectRef,r.billingScopeSha256],signal);
    signal.throwIfAborted();return result;
  };
}
