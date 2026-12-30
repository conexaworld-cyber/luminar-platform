import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createFalWebhookKeySource, createFalWebhookVerifier } from "@/lib/affiliate/media-fal-webhook";

const NOW=1_800_000_000_000;
const actor="fal-fixture-account",queueId="queue-original";
const pair=generateKeyPairSync("ed25519");
const unrelated=generateKeyPairSync("ed25519");
const raw=(data:unknown)=>new TextEncoder().encode(JSON.stringify(data));
const sample=()=>raw({request_id:queueId,gateway_request_id:"retry-attempt",status:"OK",payload:{video:{url:"https://untrusted.invalid"}}});
function headers(body:Uint8Array,options:{requestId?:string;user?:string;timestamp?:string;rogue?:boolean}={}){
  const requestId=options.requestId??queueId,user=options.user??actor,timestamp=options.timestamp??String(NOW/1000);
  const message=[requestId,user,timestamp,createHash("sha256").update(body).digest("hex")].join("\n");
  const signature=sign(null,Buffer.from(message),options.rogue?unrelated.privateKey:pair.privateKey).toString("hex");
  return new Headers({"x-fal-webhook-request-id":requestId,"x-fal-webhook-user-id":user,
    "x-fal-webhook-timestamp":timestamp,"x-fal-webhook-signature":signature});
}
const verifier=()=>createFalWebhookVerifier({providerUserId:actor,loadKeys:async()=>[pair.publicKey],now:()=>NOW});

describe("fal signed receipt evidence (offline)",()=>{
  it("authenticates exact raw bytes and returns only candidate metadata, never readiness or a URL",async()=>{
    const body=sample(),h=headers(body),check=verifier();
    const result=await check(h,body);
    expect(result).toEqual({kind:"authenticated_candidate",evidence:{
      provider:"fal",requestId:queueId,bodySha256:createHash("sha256").update(body).digest("hex"),
      evidenceSha256:expect.stringMatching(/^[a-f0-9]{64}$/),
    }});
    expect(await check(h,body)).toEqual(result);
    expect(JSON.stringify(result)).not.toContain("untrusted");
    expect(JSON.stringify(result)).not.toContain("retry-attempt");
  });
  it("treats even authenticated ERROR as a candidate only",async()=>{
    const body=raw({request_id:queueId,status:"ERROR",payload:{error:"fixture"}});
    expect((await verifier()(headers(body),body)).kind).toBe("authenticated_candidate");
  });
  it("rejects wrong keys, altered bytes, wrong provider account, invalid or stale timestamps",async()=>{
    const body=sample(),check=verifier();
    for(const options of [{rogue:true},{user:"other-account"},{timestamp:String(NOW/1000-301)},{timestamp:String(NOW/1000+301)},{timestamp:"1800000000x"}]){
      expect(await check(headers(body,options),body)).toEqual({kind:"unverified"});
    }
    expect(await check(headers(body),raw({request_id:queueId,status:"ERROR"}))).toEqual({kind:"unverified"});
    const h=headers(body);h.delete("x-fal-webhook-signature");
    expect(await check(h,body)).toEqual({kind:"unverified"});
  });
  it("rejects signed mismatching queue ID, unsupported status, malformed and oversized bodies",async()=>{
    const check=verifier();
    const bodies=[raw({request_id:"other",gateway_request_id:queueId,status:"OK"}),
      raw({request_id:queueId,status:"DONE"}),new TextEncoder().encode("{broken"),new Uint8Array(256*1024+1)];
    for(const body of bodies)expect(await check(headers(body),body)).toEqual({kind:"unverified"});
  });
  it("fails closed when key lookup fails and snapshots input before awaiting keys",async()=>{
    const body=sample(),h=headers(body);
    const denied=createFalWebhookVerifier({providerUserId:actor,loadKeys:async()=>{throw new Error("offline");},now:()=>NOW});
    expect(await denied(h,body)).toEqual({kind:"unverified"});
    let release!:()=>void;
    const barrier=new Promise<void>(r=>{release=r;});
    const check=createFalWebhookVerifier({providerUserId:actor,loadKeys:async()=>{await barrier;return [pair.publicKey];},now:()=>NOW});
    const result=check(h,body);body.fill(0);release();
    expect((await result).kind).toBe("authenticated_candidate");
  });
  it("loads public keys only from fixed origin, caches for one hour and refreshes on expiry",async()=>{
    let now=NOW;
    const fetcher=vi.fn<typeof fetch>(async()=>Response.json({keys:[{...pair.publicKey.export({format:"jwk"}),x:pair.publicKey.export({format:"jwk"}).x+"="}]}));
    const source=createFalWebhookKeySource(fetcher,()=>now);
    const check=createFalWebhookVerifier({providerUserId:actor,loadKeys:source,now:()=>NOW});
    const body=sample(),h=headers(body);
    expect((await check(h,body)).kind).toBe("authenticated_candidate");
    expect((await check(h,body)).kind).toBe("authenticated_candidate");
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith("https://rest.fal.ai/.well-known/jwks.json",expect.objectContaining({
      method:"GET",redirect:"error",credentials:"omit",cache:"no-store",
    }));
    now+=3_600_000;
    fetcher.mockResolvedValueOnce(new Response("",{status:503}));
    expect(await check(h,body)).toEqual({kind:"unverified"});
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each([()=>Response.redirect("https://untrusted.invalid"),()=>new Response("x".repeat(32769)),
    ()=>Response.json({keys:[{x:"bad"}]}),()=>Response.json({keys:[]})])("rejects unsafe key responses",async reply=>{
    const source=createFalWebhookKeySource(vi.fn<typeof fetch>(async()=>reply()),()=>NOW);
    await expect(source()).rejects.toThrow();
  });
});

import {hashFalWebhookAccount} from "@/lib/affiliate/media-fal-webhook";
it("verifies hashed approved account without storing raw account ID",async()=>{
  const body=sample(),check=createFalWebhookVerifier({providerUserIdSha256:hashFalWebhookAccount(actor)!,loadKeys:async()=>[pair.publicKey],now:()=>NOW});
  expect(await check(headers(body),body)).toEqual(await verifier()(headers(body),body));
  expect(await check(headers(body,{user:"other"}),body)).toEqual({kind:"unverified"});
  expect(hashFalWebhookAccount("bad:account")).toBeNull();
  expect(()=>createFalWebhookVerifier({providerUserIdSha256:"wrong",loadKeys:async()=>[]})).toThrow();
});
