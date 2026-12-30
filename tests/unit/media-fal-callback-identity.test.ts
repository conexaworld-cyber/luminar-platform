import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {describe,expect,it,vi} from "vitest";
import {createFalCallbackIdentityGate,createFalCallbackBindingLookup} from "@/lib/affiliate/media-fal-callback-identity";
const sha=(s:string|Uint8Array)=>createHash("sha256").update(s).digest("hex");
const NOW=Date.parse("2026-12-29T12:00:00Z"),iso=(offset:number)=>new Date(NOW+offset).toISOString();
const account="provider-account-fixture",key="generation-id:fixture-secret",requestId="queue-original",pair=generateKeyPairSync("ed25519");
const reference={readId:"123e4567-e89b-42d3-a456-426614174002",jobKey:sha("job"),userId:"123e4567-e89b-42d3-a456-426614174000",projectRef:"a".repeat(20),billingScopeSha256:sha("scope")};
function fixtures(provider:"fal-minimax-h3-max"|"fal-flux-schnell"="fal-minimax-h3-max"){
  const req=provider==="fal-flux-schnell"?"123e4567-e89b-42d3-a456-426614174010":requestId;
  const context={jobKey:reference.jobKey,userId:reference.userId,projectRef:reference.projectRef,provider,requestSha256:sha("request"),billingScopeSha256:reference.billingScopeSha256};
  const evidence={version:1,context,observedAt:iso(-6000),generationKeyIdSha256:sha("generation-id"),billingKeyIdSha256:sha("billing-id"),accountBodySha256:sha("account"),inventoryPageSha256:[sha("keys")]};
  const identity={evidence,identitySha256:sha(JSON.stringify(evidence)),dispatchedAt:iso(-5000)};
  const billingContext={jobKey:reference.jobKey,requestSha256:context.requestSha256,billingScopeSha256:reference.billingScopeSha256,provider,requestId:req,start:"2026-12-29T00:00:00Z",end:"2026-12-30T00:00:00Z",maximumMicros:1000};
  return {binding:{billingContext,identity},approval:{reference,identitySha256:identity.identitySha256,requestId:req,providerAccountSha256:sha(JSON.stringify(["fal-webhook-account-v1",account])),approvalSha256:sha("independent review"),validFrom:iso(-10000),validUntil:iso(60000)},req};
}
function signed(req=requestId,user=account,time=String(NOW/1000),body=new TextEncoder().encode(JSON.stringify({request_id:req,status:"OK",payload:{url:"https://untrusted.invalid"}}))){
  const message=[req,user,time,sha(body)].join("\n");
  return {body,headers:new Headers({"x-fal-webhook-request-id":req,"x-fal-webhook-user-id":user,"x-fal-webhook-timestamp":time,"x-fal-webhook-signature":sign(null,Buffer.from(message),pair.privateKey).toString("hex")})};
}
function setup(options:{binding?:unknown;approval?:unknown;generationKey?:string;provider?:"fal-minimax-h3-max"|"fal-flux-schnell";response?:(r:Request)=>Response}={}){
  const f=fixtures(options.provider),loadBinding=vi.fn(async()=>options.binding===undefined?f.binding:options.binding),loadAccountApproval=vi.fn(async()=>options.approval===undefined?f.approval:options.approval),loadKeys=vi.fn(async()=>[pair.publicKey]);
  const transport=vi.fn(async(r:Request)=>{if(options.response)return options.response(r);const res=Response.json({request_id:f.req,status:"COMPLETED",response_url:"https://untrusted.invalid"});Object.defineProperty(res,"url",{value:r.url});return res;});
  const gate=createFalCallbackIdentityGate({mode:"isolated-read-only",reference,generationKey:options.generationKey??key,loadBinding,loadAccountApproval,loadKeys,transport,now:()=>NOW});
  return {...f,gate,loadBinding,loadAccountApproval,loadKeys,transport};
}
const run=(s:ReturnType<typeof setup>,event=signed(s.req))=>s.gate(event.headers,event.body);
describe("isolated fal callback identity correlation",()=>{
  it.each(["fal-minimax-h3-max","fal-flux-schnell"] as const)("matches %s using exact durable identity, approved account and read-only key probe",async provider=>{
    const s=setup({provider}),result=await run(s);
    expect(result).toMatchObject({kind:"correlation_candidate",evidence:{identitySha256:s.binding.identity.identitySha256,approvalSha256:s.approval.approvalSha256,signedAccountSha256:expect.stringMatching(/^[a-f0-9]{64}$/),callbackEvidenceSha256:expect.any(String),statusBodySha256:expect.any(String)},correlationSha256:expect.any(String),sourceAuthenticated:false,canWake:false,canRecordReview:false,canDispatch:false});
    expect(await run(s)).toEqual(result);expect(s.transport).toHaveBeenCalledTimes(2);
    const r=s.transport.mock.calls[0][0];expect(r.url).toBe(`https://queue.fal.run/${provider==="fal-minimax-h3-max"?"minimax/h3-max":"fal-ai/flux"}/requests/${s.req}/status`);
    expect(r.method).toBe("GET");expect(r.body).toBeNull();expect(r.redirect).toBe("error");expect(r.credentials).toBe("omit");expect(r.headers.get("authorization")).toBe("Key "+key);
    for(const secret of [account,key,"fixture-secret","generation-id",s.req,reference.userId,"untrusted.invalid"])expect(JSON.stringify(result)).not.toContain(secret);
  });
  it("blocks missing or changed durable binding before approval, keys or transport",async()=>{
    const f=fixtures();for(const binding of [null,{...f.binding,identity:{...f.binding.identity,identitySha256:sha("tampered")}},{...f.binding,billingContext:{...f.binding.billingContext,jobKey:sha("other")}},
      {...f.binding,identity:{...f.binding.identity,dispatchedAt:iso(-7000)}},{...f.binding,identity:{...f.binding.identity,dispatchedAt:iso(1)}}]){
      const s=setup({binding});expect(await run(s)).toMatchObject({reason:"binding_unconfirmed"});expect(s.loadAccountApproval).not.toHaveBeenCalled();expect(s.loadKeys).not.toHaveBeenCalled();expect(s.transport).not.toHaveBeenCalled();}
  });
  it("requires independent exact, valid account approval",async()=>{
    const {approval}=fixtures();for(const a of [null,{...approval,reference:{...reference,userId:"123e4567-e89b-42d3-a456-426614174001"}},
      {...approval,identitySha256:sha("other")},{...approval,requestId:"other"},{...approval,validFrom:iso(-4000)},{...approval,validUntil:iso(0)},{...approval,approvalSha256:approval.identitySha256}]){
      const s=setup({approval:a});expect(await run(s)).toMatchObject({reason:"approval_unconfirmed"});expect(s.loadKeys).not.toHaveBeenCalled();expect(s.transport).not.toHaveBeenCalled();}
  });
  it("never probes a different signed account, request, stale or pre-consumption callback",async()=>{
    const s=setup();for(const event of [signed(requestId,"other"),signed("other"),signed(requestId,account,String(NOW/1000-301)),signed(requestId,account,String(NOW/1000-6)),
      signed(requestId,account,String(NOW/1000),new TextEncoder().encode('{"request_id":"other","request_id":"queue-original","status":"OK"}'))]){
      expect(await run(s,event)).toMatchObject({reason:"signature_unconfirmed"});}
    expect(s.transport).not.toHaveBeenCalled();
  });
  it("does not send the wrong generation key ID or a BILLING key",async()=>{
    for(const generationKey of ["billing-id:secret","other:secret","generation-id:bad\nkey"]){const s=setup({generationKey});expect(await run(s)).toMatchObject({reason:"credential_unconfirmed"});expect(s.transport).not.toHaveBeenCalled();}
  });
  it("requires exact matching successful status, rejects redirects and overlarge or duplicated JSON",async()=>{
    const replies=[()=>new Response("",{status:401}),()=>Response.redirect("https://evil.invalid"),()=>Response.json({request_id:requestId,status:"COMPLETED"}),
      (req:Request)=>{const r=Response.json({request_id:"other",status:"COMPLETED"});Object.defineProperty(r,"url",{value:req.url});return r;},
      (req:Request)=>{const r=Response.json({request_id:requestId,status:"IN_QUEUE"});Object.defineProperty(r,"url",{value:req.url});return r;},
      (req:Request)=>{const r=new Response('{"request_id":"other","request_id":"queue-original","status":"COMPLETED"}',{headers:{"content-type":"application/json"}});Object.defineProperty(r,"url",{value:req.url});return r;},
      (req:Request)=>{const r=new Response("x".repeat(65537),{headers:{"content-type":"application/json"}});Object.defineProperty(r,"url",{value:req.url});return r;}];
    for(const response of replies){const s=setup({response});expect(await run(s)).toMatchObject({reason:"credential_unconfirmed"});expect(s.transport).toHaveBeenCalledOnce();}
  });
  it("bounds the entire operation, never starts a later step after timeout",async()=>{
    vi.useFakeTimers();try{let release!:(v:unknown)=>void;const pendingBinding=new Promise(r=>{release=r;});const s=setup();
      const gate=createFalCallbackIdentityGate({mode:"isolated-read-only",reference,generationKey:key,loadBinding:()=>pendingBinding,loadAccountApproval:s.loadAccountApproval,loadKeys:s.loadKeys,transport:s.transport,now:()=>NOW});
      const e=signed(),pending=gate(e.headers,e.body);await vi.advanceTimersByTimeAsync(10000);expect(await pending).toMatchObject({reason:"timeout"});release(s.binding);await Promise.resolve();await Promise.resolve();expect(s.loadAccountApproval).not.toHaveBeenCalled();expect(s.transport).not.toHaveBeenCalled();
    }finally{vi.useRealTimers();}
  });
  it("snapshots signed input before awaiting lookup and rejects a same-ID invalid secret",async()=>{
    const s=setup();let release!:(v:unknown)=>void;const pendingBinding=new Promise(r=>{release=r;});
    const gate=createFalCallbackIdentityGate({mode:"isolated-read-only",reference,generationKey:key,loadBinding:()=>pendingBinding,loadAccountApproval:s.loadAccountApproval,loadKeys:s.loadKeys,transport:s.transport,now:()=>NOW});
    const e=signed(),pending=gate(e.headers,e.body);e.headers.set("x-fal-webhook-user-id","other");e.body.fill(0);release(s.binding);
    expect(await pending).toMatchObject({kind:"correlation_candidate"});
    const wrong=setup({generationKey:"generation-id:wrong-secret",response:()=>new Response("denied",{status:403})});
    expect(await run(wrong)).toMatchObject({reason:"credential_unconfirmed"});expect(wrong.transport).toHaveBeenCalledOnce();
  });
  it("disabled by default path and uses only a parameterized one-statement operator lookup",async()=>{
    const e=signed();expect(await createFalCallbackIdentityGate({mode:"disabled"})(e.headers,e.body)).toMatchObject({reason:"disabled"});
    const query=vi.fn(async()=>fixtures().binding),lookup=createFalCallbackBindingLookup(query),signal=new AbortController().signal;
    expect(await lookup(reference,signal)).toEqual(fixtures().binding);expect(query).toHaveBeenCalledWith(expect.stringContaining("load_pilot_fal_dispatch_identity($1,$2,$3,$4,$5)"),[reference.readId,reference.jobKey,reference.userId,reference.projectRef,reference.billingScopeSha256],signal);
    await expect(lookup({...reference,jobKey:"malicious"},signal)).rejects.toThrow();expect(query).toHaveBeenCalledOnce();
  });
});

import {createFalAccountApprovalStore,prepareFalAccountApproval,prepareFalAccountRevocation} from "@/lib/affiliate/media-fal-callback-identity";
it("prepares canonical private approval and exact ACK without raw account identity",async()=>{
  const {approval}=fixtures(),d={jobKey:reference.jobKey,userId:reference.userId,projectRef:reference.projectRef,billingScopeSha256:reference.billingScopeSha256,
    identitySha256:approval.identitySha256,providerAccountSha256:approval.providerAccountSha256,sourceEvidenceSha256:sha("review source"),validFrom:approval.validFrom,validUntil:approval.validUntil};
  const prepared=prepareFalAccountApproval(d)!;
  expect(prepared.approvalSha256).toBe(sha(JSON.stringify(["fal-account-approval-v1",d.jobKey,d.userId,d.projectRef,d.billingScopeSha256,d.identitySha256,d.providerAccountSha256,d.sourceEvidenceSha256,d.validFrom,d.validUntil])));
  expect(JSON.stringify(prepared)).not.toContain(account);
  const query=vi.fn(async()=>prepared.approvalSha256 as unknown),store=createFalAccountApprovalStore(query),signal=new AbortController().signal;
  expect(await store.persist(d,signal)).toBe(prepared.approvalSha256);
  expect(query).toHaveBeenCalledWith("select luminar_media_internal.record_pilot_fal_account_approval($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",[...prepared.params,prepared.approvalSha256],signal);
  query.mockResolvedValueOnce("wrong");await expect(store.persist(d,signal)).rejects.toThrow("Account approval unconfirmed");
  for(const changed of [{...d,providerAccountId:account},{...d,sourceEvidenceSha256:d.identitySha256},{...d,validUntil:iso(86400000)},{...d,validUntil:iso(-10001)}]){
    expect(prepareFalAccountApproval(changed)).toBeNull();await expect(store.persist(changed,signal)).rejects.toThrow("Account approval unavailable");}
  expect(query).toHaveBeenCalledTimes(2);
  query.mockResolvedValueOnce(approval);expect(await store.load(reference,signal)).toEqual(approval);
  expect(query).toHaveBeenLastCalledWith("select luminar_media_internal.load_pilot_fal_account_approval($1,$2,$3,$4,$5)",[reference.readId,reference.jobKey,reference.userId,reference.projectRef,reference.billingScopeSha256],signal);
});


describe("fal local account approval revocation",()=>{
  it("denies missing/revoked approval before signature and GET",async()=>{
    const s=setup();s.loadAccountApproval.mockRejectedValueOnce(new Error("not available"));
    expect(await run(s)).toMatchObject({reason:"approval_unconfirmed",canWake:false,canDispatch:false});
    expect(s.transport).not.toHaveBeenCalled();expect(s.loadKeys).not.toHaveBeenCalled();
  });
  it("rechecks after signature and before any credential transfer",async()=>{
    const s=setup();s.loadAccountApproval.mockResolvedValueOnce(s.approval).mockRejectedValueOnce(new Error("revoked"));
    expect(await run(s)).toMatchObject({reason:"approval_unconfirmed"});expect(s.loadKeys).toHaveBeenCalledOnce();
    expect(s.transport).not.toHaveBeenCalled();expect(s.loadAccountApproval).toHaveBeenCalledTimes(2);
  });
  it("discards an otherwise valid GET if the approval is revoked during the probe",async()=>{
    const s=setup();s.loadAccountApproval.mockResolvedValueOnce(s.approval).mockResolvedValueOnce(s.approval).mockRejectedValueOnce(new Error("revoked"));
    const r=await run(s);expect(r).toMatchObject({reason:"approval_unconfirmed",canWake:false,canRecordReview:false,canDispatch:false});
    expect(r).not.toHaveProperty("evidence");expect(s.transport).toHaveBeenCalledOnce();expect(s.loadAccountApproval).toHaveBeenCalledTimes(3);
  });
  it("rejects a changed approval, even with the same digest",async()=>{
    const s=setup();s.loadAccountApproval.mockResolvedValueOnce(s.approval).mockResolvedValueOnce({...s.approval,providerAccountSha256:sha("other")});
    expect(await run(s)).toMatchObject({reason:"approval_unconfirmed"});expect(s.transport).not.toHaveBeenCalled();
  });
  it("retains total timeout and never starts GET after a stalled recheck",async()=>{
    vi.useFakeTimers();try{
      const s=setup();let release!:()=>void;s.loadAccountApproval.mockResolvedValueOnce(s.approval).mockImplementationOnce(()=>new Promise(r=>{release=()=>r(s.approval);}));
      const pending=run(s);await vi.advanceTimersByTimeAsync(10000);expect(await pending).toMatchObject({reason:"timeout"});
      release();await Promise.resolve();await Promise.resolve();expect(s.transport).not.toHaveBeenCalled();
    }finally{vi.useRealTimers();}
  });
  it("binds operator revocation to exact owner, scope, approval and evidence with exact ACK",async()=>{
    const d={jobKey:reference.jobKey,userId:reference.userId,projectRef:reference.projectRef,billingScopeSha256:reference.billingScopeSha256,
      approvalSha256:fixtures().approval.approvalSha256,reason:"credential_rotated",evidenceSha256:sha("incident evidence")};
    const prepared=prepareFalAccountRevocation(d)!;
    expect(prepared.revocationSha256).toBe(sha(JSON.stringify(["fal-account-revocation-v1",d.jobKey,d.userId,d.projectRef,d.billingScopeSha256,d.approvalSha256,d.reason,d.evidenceSha256])));
    const query=vi.fn(async()=>prepared.revocationSha256),store=createFalAccountApprovalStore(query),signal=new AbortController().signal;
    expect(await store.revoke(d,signal)).toBe(prepared.revocationSha256);
    expect(query).toHaveBeenCalledWith("select luminar_media_internal.revoke_pilot_fal_account_approval($1,$2,$3,$4,$5,$6,$7,$8)",[...prepared.params,prepared.revocationSha256],signal);
    query.mockResolvedValueOnce("wrong");await expect(store.revoke(d,signal)).rejects.toThrow("Account revocation unconfirmed");
    for(const changed of [{...d,reason:"unknown"},{...d,evidenceSha256:d.approvalSha256},{...d,secret:key}]){
      expect(prepareFalAccountRevocation(changed)).toBeNull();await expect(store.revoke(changed,signal)).rejects.toThrow("Account revocation unavailable");}
    expect(query).toHaveBeenCalledTimes(2);
  });
});
