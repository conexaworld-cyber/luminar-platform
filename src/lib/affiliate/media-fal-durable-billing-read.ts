import "server-only";
import { z } from "zod";
import { parseFalBillingContext, type FalBillingContext } from "./media-fal-billing-evidence";
import type { FalBillingCustodyEnvelope } from "./media-fal-billing-custody";
import { matchesFalDispatchIdentity, inspectFalDispatchIdentity, type FalCredentialPairGuard } from "./media-fal-dispatch-identity";
import { createPreparedFalBillingRead } from "./media-fal-billing-read";

const digest=z.string().regex(/^[a-f0-9]{64}$/);
const referenceSchema=z.object({
  readId:z.string().uuid(),jobKey:digest,userId:z.string().uuid(),
  projectRef:z.string().regex(/^[a-z0-9]{20}$/),billingScopeSha256:digest,
}).strict();
type Reference=Readonly<z.infer<typeof referenceSchema>>;
type Prepared=Extract<Parameters<typeof createPreparedFalBillingRead>[0],{mode:"isolated-read-only"}>;
type Config=Readonly<{mode:"disabled"}>|Readonly<{
  mode:"isolated-read-only";reference:Reference;
  credential:Prepared["credential"];transport:Prepared["transport"];
  // A trusted private operator adapter for load_pilot_fal_billing_read.
  // It must honor the exact reference and cannot be implemented by a public RPC.
  loadContext:(reference:Reference,signal:AbortSignal)=>Promise<unknown>;
  // Optional identity-aware path. Lookup must independently return the saved
  // digest and actual dispatch time from the trusted durable operator record.
  checkCredentialPair?:FalCredentialPairGuard;
  loadDispatchIdentity?:(reference:Reference,signal:AbortSignal)=>Promise<unknown>;
  // Private operator port for record_pilot_fal_billing_capture, with the same
  // immutable reference. Never pass it to browser code or a public endpoint.
  persistCapture?:(reference:Reference,envelope:FalBillingCustodyEnvelope,signal:AbortSignal)=>Promise<unknown>;
}>;
const unavailable=(reason:"disabled"|"context_unavailable"|"credential_unavailable"|"identity_unavailable")=>({
  kind:"unconfirmed" as const,reason,sourceAuthenticated:false as const,canRecordReview:false as const,
});
const identical=(a:FalBillingContext,b:FalBillingContext)=>
  a.jobKey===b.jobKey&&a.requestSha256===b.requestSha256&&a.billingScopeSha256===b.billingScopeSha256&&
  a.provider===b.provider&&a.requestId===b.requestId&&a.start===b.start&&a.end===b.end&&a.maximumMicros===b.maximumMicros;

// No caller-supplied billing context, URL, amount, or request identifier.
// The only source of those fields is the private durable lookup port.
// Still dormant: no postgres client, route, schedule, credential resolver,
// or network default. A local binding does not authenticate fal evidence.
export function createDurableFalBillingRead(config:Config) {
  if(config.mode!=="isolated-read-only")return async()=>unavailable("disabled");
  const parsed=referenceSchema.safeParse(config.reference);
  if(!parsed.success)return async()=>unavailable("context_unavailable");
  const reference=Object.freeze(parsed.data);
  const credential={...config.credential};
  const {loadContext,transport,persistCapture,loadDispatchIdentity,checkCredentialPair}=config;
  return async()=>{
    if(credential.preset!=="BILLING"||credential.scopeSha256!==reference.billingScopeSha256
      ||typeof credential.key!=="string"||!/^[!-~]{1,512}$/.test(credential.key))
      return unavailable("credential_unavailable");
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>|undefined;
    let context:FalBillingContext|null;
    try {
      const timeout=new Promise<null>(resolve=>{
        timer=setTimeout(()=>{controller.abort();resolve(null);},5000);
      });
      const loaded=await Promise.race([loadContext(reference,controller.signal),timeout]);
      context=controller.signal.aborted?null:parseFalBillingContext(loaded);
    } catch {return unavailable("context_unavailable");}
    finally {clearTimeout(timer);}
    if(!context||context.jobKey!==reference.jobKey||context.billingScopeSha256!==reference.billingScopeSha256)
      return unavailable("context_unavailable");
    const authorizedContext=context;
    let guardedTransport=transport;
    if(loadDispatchIdentity){
      if(!checkCredentialPair)return unavailable("identity_unavailable");
      const identityController=new AbortController();let identityTimer:ReturnType<typeof setTimeout>|undefined;
      try{
        const timeout=new Promise<null>(resolve=>{identityTimer=setTimeout(()=>{identityController.abort();resolve(null);},5000);});
        const loaded=await Promise.race([loadDispatchIdentity(reference,identityController.signal),timeout]);
        const bound=z.object({evidence:z.unknown(),identitySha256:digest,dispatchedAt:z.iso.datetime({offset:true})}).strict().safeParse(loaded);
        const expected={jobKey:reference.jobKey,userId:reference.userId,projectRef:reference.projectRef,
          provider:context.provider,requestSha256:context.requestSha256,billingScopeSha256:reference.billingScopeSha256};
        if(identityController.signal.aborted||!bound.success||!matchesFalDispatchIdentity(bound.data.evidence,expected,
          bound.data.identitySha256,credential.key,bound.data.dispatchedAt))return unavailable("identity_unavailable");
        const e=inspectFalDispatchIdentity(bound.data.evidence,expected,bound.data.identitySha256,bound.data.dispatchedAt);
        if(!e)return unavailable("identity_unavailable");
        guardedTransport=async request=>{
          request.signal.throwIfAborted();
          if(await checkCredentialPair(e.generationKeyIdSha256,e.billingKeyIdSha256,request.signal)!==true)throw Error("Credential unavailable");
          request.signal.throwIfAborted();
          return transport(request);
        };
      }catch{return unavailable("identity_unavailable");}finally{clearTimeout(identityTimer);}
    }
    return createPreparedFalBillingRead({mode:"isolated-read-only",credential,transport:guardedTransport,
      authorizeRead:async candidate=>identical(candidate,authorizedContext),
      ...(persistCapture?{custody:{readId:reference.readId,persist:(envelope:FalBillingCustodyEnvelope,signal:AbortSignal)=>
        persistCapture(reference,envelope,signal)}}:{})})(authorizedContext);
  };
}
