import { describe, expect, it, vi } from "vitest";
import { createFalDispatchIdentityGate, describeFalAccountScope } from "@/lib/affiliate/media-fal-dispatch-identity";
const account="luminar-isolated",projectRef="a".repeat(20),gen="gen-fixture:secret-generation",bill="bill-fixture:secret-billing";
const scope=describeFalAccountScope(projectRef,account)!;
const context={jobKey:"a".repeat(64),userId:"123e4567-e89b-42d3-a456-426614174000",projectRef,
  provider:"fal-minimax-h3-max",requestSha256:"b".repeat(64),billingScopeSha256:scope};
const generation={key_id:"gen-fixture",mode:"custom",permissions:["models:requests:read","models:requests:submit"],created_at:"2020-01-01T00:00:00Z",expires_at:null};
const billing={key_id:"bill-fixture",mode:"preset",preset:"BILLING",permissions:["billing:usage:read","auth:keys:read","models:list"],created_at:"2020-01-01T00:00:00Z",expires_at:null};
const page=(keys:unknown[],next:string|null=null)=>JSON.stringify({keys,has_more:next!==null,next_cursor:next});
function setup(bodies=[JSON.stringify({username:account}),page([generation,billing])],options:{ack?:unknown;authorization?:unknown;key?:string;guard?:()=>Promise<unknown>;response?: (req:Request,body:string)=>Response}={}){
  let index=0;
  const transport=vi.fn(async(req:Request)=>{
    const body=bodies[index++];if(options.response)return options.response(req,body);
    const r=new Response(body,{headers:{"content-type":"application/json"}});Object.defineProperty(r,"url",{value:req.url});return r;
  });
  const authorize=vi.fn(async()=>options.authorization===undefined?true:options.authorization);
  const persist=vi.fn(async(_e:unknown,hash:string)=>options.ack===undefined?hash:options.ack);
  const checkCredentialPair=vi.fn(options.guard??(async()=>true));
  const gate=createFalDispatchIdentityGate({mode:"isolated-read-only",expectedUsername:account,billingKey:options.key??bill,transport,authorize,persist,checkCredentialPair});
  return {gate,transport,authorize,persist,checkCredentialPair};
}
describe("fal pre-dispatch identity observation",()=>{
  it("binds exact job, account scope, payload and two distinct key identifiers without exposing any credential",async()=>{
    const s=setup([JSON.stringify({username:account}),page([billing],"next+/="),page([generation])]);
    const result=await s.gate(context,gen);
    expect(result).toMatchObject({kind:"identity_candidate",billingScopeSha256:scope,sourceAuthenticated:false,canDispatch:false});
    expect(s.persist).toHaveBeenCalledTimes(1);
    const [manifest,digest]=s.persist.mock.calls[0];expect(manifest).toMatchObject({version:1,context,inventoryPageSha256:[expect.any(String),expect.any(String)]});
    expect(result).toMatchObject({identitySha256:digest});
    expect(s.transport.mock.calls.map(([r])=>r.url)).toEqual(["https://api.fal.ai/v1/account/billing","https://api.fal.ai/v1/keys?limit=50","https://api.fal.ai/v1/keys?limit=50&cursor=next%2B%2F%3D"]);
    for(const [r] of s.transport.mock.calls){expect(r.method).toBe("GET");expect(r.headers.get("authorization")).toBe("Key "+bill);expect(r.redirect).toBe("error");expect(r.credentials).toBe("omit");expect(r.body).toBeNull();}
    for(const secret of [gen,bill,"gen-fixture","bill-fixture","secret-generation","secret-billing",account])expect(JSON.stringify([manifest,result])).not.toContain(secret);
    expect(describeFalAccountScope(projectRef,"other")).not.toBe(scope);
  });
  it("rejects caller scope, same key, malformed credential and disabled mode before transport",async()=>{
    const s=setup();for(const [c,k] of [[{...context,projectRef:"b".repeat(20)},gen],[{...context,provider:"grok"},gen],[context,bill],[context,"no-id"],[context,"id:bad\nsecret"]] as const)expect(await s.gate(c,k)).toMatchObject({kind:"unconfirmed"});
    expect(s.transport).not.toHaveBeenCalled();expect(s.authorize).not.toHaveBeenCalled();
    expect(await createFalDispatchIdentityGate({mode:"disabled"})(context,gen)).toMatchObject({reason:"disabled"});
  });
  it("blocks unknown account and missing, duplicate, legacy, expired or overprivileged keys",async()=>{
    for(const bodies of [
      [JSON.stringify({username:"other"}),page([generation,billing])],
      [JSON.stringify({username:account}),page([billing])],
      [JSON.stringify({username:account}),page([generation,billing,generation])],
      [JSON.stringify({username:account}),page([{...generation,mode:"legacy"},billing])],
      [JSON.stringify({username:account}),page([{...generation,expires_at:"2021-01-01T00:00:00Z"},billing])],
      [JSON.stringify({username:account}),page([{...generation,permissions:[...generation.permissions,"auth:keys:write"]},billing])],
      [JSON.stringify({username:account}),page([generation,{...billing,preset:"FULL"}])],
      [JSON.stringify({username:account}),page([generation,{...billing,permissions:[...billing.permissions,"models:requests:submit"]}])],
      [JSON.stringify({username:account}),page([generation],"repeat"),page([billing],"repeat")],
      ['{"username":"other","username":"luminar-isolated"}',page([generation,billing])],
      [JSON.stringify({username:account}),'{"keys":[],"has_more":false,"next_cursor":"bad"}'],
      [" ".repeat(65537)],
    ]){const s=setup(bodies);expect(await s.gate(context,gen)).toMatchObject({reason:"identity_unconfirmed",canDispatch:false});expect(s.persist).not.toHaveBeenCalled();}
  });
  it("rejects origin mismatch, incorrect ACK and authorization failure",async()=>{
    const a=setup(undefined,{authorization:false});expect(await a.gate(context,gen)).toMatchObject({reason:"authorization_unconfirmed"});expect(a.transport).not.toHaveBeenCalled();
    const b=setup(undefined,{ack:true});expect(await b.gate(context,gen)).toMatchObject({reason:"binding_unconfirmed"});
    const c=setup(undefined,{response:(_,body)=>new Response(body,{headers:{"content-type":"application/json"}})});expect(await c.gate(context,gen)).toMatchObject({reason:"identity_unconfirmed"});expect(c.persist).not.toHaveBeenCalled();
  });
  it("bounds an uncooperative transport and does not retry",async()=>{
    vi.useFakeTimers();try{
      const transport=vi.fn(()=>new Promise<Response>(()=>{})),persist=vi.fn();
      const gate=createFalDispatchIdentityGate({mode:"isolated-read-only",expectedUsername:account,billingKey:bill,transport,authorize:async()=>true,checkCredentialPair:async()=>true,persist});
      const pending=gate(context,gen);await vi.advanceTimersByTimeAsync(10000);
      expect(await pending).toMatchObject({reason:"timeout",canDispatch:false});expect(transport).toHaveBeenCalledTimes(1);expect(persist).not.toHaveBeenCalled();
    }finally{vi.useRealTimers();}
  });
});

import { matchesFalDispatchIdentity } from "@/lib/affiliate/media-fal-dispatch-identity";
import { createDurableFalBillingRead } from "@/lib/affiliate/media-fal-durable-billing-read";
describe("identity-aware billing bridge",()=>{
  it("requires independently matched digest, job and key at the historical dispatch boundary",async()=>{
    const s=setup();await s.gate(context,gen);const [evidence,identitySha256]=s.persist.mock.calls[0];
    const observation=evidence as {observedAt:string};const dispatchedAt=new Date(Date.parse(observation.observedAt)+1000).toISOString();
    expect(matchesFalDispatchIdentity(evidence,context,identitySha256,bill,dispatchedAt)).toBe(true);
    for(const [c,d,k,t] of [[{...context,userId:"123e4567-e89b-42d3-a456-426614174001"},identitySha256,bill,dispatchedAt],
      [context,"f".repeat(64),bill,dispatchedAt],[context,identitySha256,"different:secret",dispatchedAt],
      [context,identitySha256,bill,new Date(Date.parse(observation.observedAt)-1).toISOString()],
      [context,identitySha256,bill,new Date(Date.parse(observation.observedAt)+60001).toISOString()]] as const){
      expect(matchesFalDispatchIdentity(evidence,c,d,k,t)).toBe(false);
    }
    const reference={readId:"123e4567-e89b-42d3-a456-426614174002",jobKey:context.jobKey,userId:context.userId,projectRef,billingScopeSha256:scope};
    const {userId:_user,projectRef:_project,...fields}=context;void _user;void _project;
    const billingContext={...fields,requestId:"fixture-id",start:"2026-12-29T00:00:00Z",end:"2026-12-30T00:00:00Z",maximumMicros:1000};
    const transport=vi.fn(async(req:Request)=>{const r=new Response('{"billing_events":[],"has_more":false,"next_cursor":null}',{headers:{"content-type":"application/json"}});Object.defineProperty(r,"url",{value:req.url});return r;});
    const bridge=(loaded:unknown,checkCredentialPair=async()=>true)=>createDurableFalBillingRead({mode:"isolated-read-only",reference,credential:{preset:"BILLING",scopeSha256:scope,key:bill},
      transport,loadContext:async()=>billingContext,loadDispatchIdentity:async()=>loaded,checkCredentialPair});
    expect(await bridge({evidence,identitySha256:"f".repeat(64),dispatchedAt})()).toMatchObject({reason:"identity_unavailable"});
    expect(transport).not.toHaveBeenCalled();
    expect(await bridge({evidence,identitySha256,dispatchedAt})()).toMatchObject({kind:"inspected",sourceAuthenticated:false,canRecordReview:false});
    expect(transport).toHaveBeenCalledTimes(1);
    expect(await bridge({evidence,identitySha256,dispatchedAt},async()=>false)()).toMatchObject({kind:"unconfirmed"});
    expect(transport).toHaveBeenCalledTimes(1);
  });
});

import { createFalDispatchIdentityStore } from "@/lib/affiliate/media-fal-dispatch-identity";
it("uses only parameterized private SQL ports and requires exact receipt",async()=>{
  const s=setup();await s.gate(context,gen);const [evidence,identitySha256]=s.persist.mock.calls[0];
  const query=vi.fn(async(_sql:string,_params:readonly string[],_signal:AbortSignal)=>{void _sql;void _params;void _signal;return identitySha256;});
  const store=createFalDispatchIdentityStore(query),signal=new AbortController().signal;
  const manifest=evidence as Parameters<typeof store.persist>[0];
  expect(await store.persist(manifest,identitySha256,signal)).toBe(identitySha256);
  expect(query).toHaveBeenCalledWith("select luminar_media_internal.record_pilot_fal_dispatch_identity($1,$2,$3,$4,$5,$6)",
    [context.jobKey,context.userId,context.projectRef,context.billingScopeSha256,JSON.stringify(manifest),identitySha256],signal);
  await expect(store.persist(manifest,"f".repeat(64),signal)).rejects.toThrow("Identity manifest unavailable");
  expect(query).toHaveBeenCalledTimes(1);
  const ref={readId:"123e4567-e89b-42d3-a456-426614174002",jobKey:context.jobKey,userId:context.userId,projectRef,billingScopeSha256:scope};
  await store.load(ref,signal);expect(query).toHaveBeenLastCalledWith("select luminar_media_internal.load_pilot_fal_dispatch_identity($1,$2,$3,$4,$5)",
    [ref.readId,ref.jobKey,ref.userId,ref.projectRef,ref.billingScopeSha256],signal);
  query.mockResolvedValueOnce("wrong");await expect(store.persist(manifest,identitySha256,signal)).rejects.toThrow("Identity storage unconfirmed");
});


import { createFalCredentialRetirementStore } from "@/lib/affiliate/media-fal-dispatch-identity";
import { createHash } from "node:crypto";
it("fails closed before GET, between pages and before persistence when either shared credential is retired",async()=>{
  for(const limit of [0,1,2]){
    let checked=0;
    const s=setup(undefined,{guard:async()=>checked++<limit});
    expect(await s.gate(context,gen)).toMatchObject({reason:"credential_unavailable",canDispatch:false});
    expect(s.transport).toHaveBeenCalledTimes(limit);
    expect(s.persist).not.toHaveBeenCalled();
  }
  const s=setup(undefined,{guard:async()=>{throw Error("store unavailable");}});
  expect(await s.gate(context,gen)).toMatchObject({kind:"unconfirmed"});
  expect(s.transport).not.toHaveBeenCalled();
});
it("uses only hashed identifiers, parameterized permanent retirement and exact boolean/receipt acknowledgements",async()=>{
  const keyIdSha256="a".repeat(64),evidenceSha256="b".repeat(64),other="c".repeat(64);
  const receipt=createHash("sha256").update(JSON.stringify(["fal-credential-retirement-v1",keyIdSha256,"rotated",evidenceSha256])).digest("hex");
  const query=vi.fn(async(_sql:string,_params:readonly string[],_signal:AbortSignal):Promise<unknown>=>{void _sql;void _params;void _signal;return receipt;});
  const store=createFalCredentialRetirementStore(query),signal=new AbortController().signal;
  expect(await store.retire({keyIdSha256,evidenceSha256,reason:"rotated"},signal)).toBe(receipt);
  expect(query).toHaveBeenCalledWith("select luminar_media_internal.retire_pilot_fal_credential($1,$2,$3,$4)",[keyIdSha256,"rotated",evidenceSha256,receipt],signal);
  expect(await store.checkPair(keyIdSha256,keyIdSha256,signal)).toBe(false);
  expect(await store.checkPair("raw-secret",other,signal)).toBe(false);
  expect(query).toHaveBeenCalledTimes(1);
  query.mockResolvedValueOnce("true");
  expect(await store.checkPair(keyIdSha256,other,signal)).toBe(false);
  query.mockResolvedValueOnce(true);
  expect(await store.checkPair(keyIdSha256,other,signal)).toBe(true);
  query.mockResolvedValueOnce("wrong");
  await expect(store.retire({keyIdSha256,evidenceSha256,reason:"rotated"},signal)).rejects.toThrow("Credential retirement unconfirmed");
});
