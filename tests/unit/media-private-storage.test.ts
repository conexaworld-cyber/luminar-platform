import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createPrivateMediaStore, MEDIA_BUCKET } from "@/lib/affiliate/media-private-storage";
import { type MediaVerificationContext } from "@/lib/affiliate/media-outcome-verifier";

import { recoverMediaJob } from "@/lib/affiliate/media-recovery";
import { createMediaRecoveryRpc } from "@/lib/affiliate/media-recovery-rpc";

const bytes = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=", "base64"));
const sha256 = createHash("sha256").update(bytes).digest("hex");
const synthetic: MediaVerificationContext = {
  jobKey: "a".repeat(64), fingerprint: "b".repeat(64), workspaceId: "11111111-1111-4111-8111-111111111111",
  userId: "22222222-2222-4222-8222-222222222222", claimToken: "33333333-3333-4333-8333-333333333333",
  provider: "synthetic", requestId: "req-1", status: "reconciliation_required", revision: 3, format: "image"
};
const manifest = {assetId: "ca500000-0000-4000-8000-000000000001", outputId: "out-1", sha256, byteLength: bytes.length, mime: "image/png"};
const objectPath = (c: MediaVerificationContext) => c.workspaceId + "/" + c.userId + "/" + c.jobKey + "/" + sha256 + ".png";
const configuration = {projectUrl: "https://example.invalid", serviceCredential: "synthetic-service"};
const json = (value: unknown) => new Response(JSON.stringify(value), {headers: {"Content-Type":"application/json"}});
const file = (value = bytes) => new Response(new Uint8Array(value), {headers: {"Content-Type": "image/png"}});
function mock(options: {bucketPublic?: boolean; corrupted?: boolean; existing?: boolean; lost?: boolean; stale?: boolean; missing?: boolean} = {}) {
  let written = false;
  const path = objectPath(synthetic);
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/get_shopee_media_verification_context")) return json(options.stale ? {...synthetic, requestId:"different"} : synthetic);
    if (url.endsWith("/get_shopee_media_asset_context")) return json(options.existing || written ? {
      ...manifest, jobKey: synthetic.jobKey, workspaceId: synthetic.workspaceId, userId: synthetic.userId, objectPath: path
    } : null);
    if (url.endsWith("/bucket/" + MEDIA_BUCKET)) return json({id: MEDIA_BUCKET, public: !!options.bucketPublic});
    if (url.endsWith("/register_shopee_media_asset")) {written = true; return json(path);}
    if (url.includes("/object/authenticated/")) {
      if (options.missing) return new Response(null, {status: 404});
      const altered = new Uint8Array(bytes); altered[0] ^= 1;
      return file(options.corrupted ? altered : bytes);
    }
    if (url.includes("/object/") && init?.method === "POST") {
      if (options.lost) throw new Error("lost response");
      return json({Key: path});
    }
    throw new Error("Unexpected request");
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
afterEach(() => vi.unstubAllGlobals());
describe("private media storage", () => {
  it("uploads without upsert, verifies readback, then registers", async () => {
    const calls = mock();
    const store = createPrivateMediaStore(configuration);
    expect(await store.store(synthetic, manifest, bytes)).toEqual({assetId: manifest.assetId, objectPath: objectPath(synthetic)});
    const upload = calls.mock.calls.find(([url,init]) => url.includes("/object/") && init?.method === "POST");
    expect(upload?.[1]?.headers).toMatchObject({"x-upsert":"false", "Content-Type":"image/png"});
    expect(upload?.[1]?.redirect).toBe("error");
    expect(calls.mock.calls.map(([url]) => url).findIndex(url => url.includes("/object/authenticated/")))
      .toBeLessThan(calls.mock.calls.map(([url]) => url).findIndex(url => url.endsWith("/register_shopee_media_asset")));
    expect(await store.readPrivate(synthetic, manifest.outputId, 1024)).toMatchObject({assetId: manifest.assetId, bytes});
  });
  it("does not upload again for matching registered manifest", async () => {
    const calls = mock({existing:true});
    await createPrivateMediaStore(configuration).store(synthetic, manifest, bytes);
    expect(calls.mock.calls.some(([url,init]) => url.includes("/object/") && init?.method === "POST")).toBe(false);
  });
  it("recovers a lost upload response only via verified readback", async () => {
    mock({lost:true});
    await expect(createPrivateMediaStore(configuration).store(synthetic, manifest, bytes)).resolves.toMatchObject({assetId:manifest.assetId});
  });
  it.each([{bucketPublic:true},{corrupted:true},{stale:true},{missing:true}])("rejects unsafe storage result %j without registering", async options => {
    const calls=mock(options);
    await expect(createPrivateMediaStore(configuration).store(synthetic, manifest, bytes)).rejects.toThrow();
    expect(calls.mock.calls.some(([url]) => url.endsWith("/register_shopee_media_asset"))).toBe(false);
  });
  it("rejects changed input and scope", async () => {
    const calls=mock();
    const store=createPrivateMediaStore(configuration);
    await expect(store.store(synthetic,{...manifest, sha256:"e".repeat(64)},bytes)).rejects.toThrow("digest mismatch");
    await expect(store.store({...synthetic, workspaceId:synthetic.userId},manifest,bytes)).rejects.toThrow("context changed");
    expect(calls.mock.calls.some(([url]) => url.includes("/object/"))).toBe(false);
  });
  it("rejects unknown output or too small byte budget", async () => {
    const calls=mock({existing:true});
    const store=createPrivateMediaStore(configuration);
    await expect(store.readPrivate(synthetic,"different",1024)).rejects.toThrow();
    await expect(store.readPrivate(synthetic,manifest.outputId,1)).rejects.toThrow();
    expect(calls.mock.calls.some(([url]) => url.includes("/object/"))).toBe(false);
  });
  it("disallows insecure nonlocal URL and query/path injection", () => {
    for (const projectUrl of ["http://example.invalid","https://example.invalid/foo","https://example.invalid/?x=1","https://user@example.invalid"])
      expect(() => createPrivateMediaStore({...configuration,projectUrl})).toThrow();
  });
});

// Runs only with an explicit CI flag from the local concurrency script. The
// fixture uses real Storage/Auth/REST, a synthetic 1px PNG and synthetic
// provider/inspection. It does NOT run a real model or moderation decoder.
describe.skipIf(process.env.LUMINAR_STORAGE_CI !== "yes")("disposable Supabase Storage API", () => {
  it("stores, reads, denies public/owner/other access and records proof before settlement", async () => {
    expect(process.env.GITHUB_ACTIONS).toBe("true");
    expect(process.env.LUMINAR_DISPOSABLE_DB).toBe("yes");
    expect(JSON.parse(readFileSync("supabase/config.jsonc","utf8")).project_id).toBe("luminar-platform-ci");
    const env=execFileSync("supabase",["status","-o","env"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]});
    const get=(key:string) => env.split("\n").find(l=>l.startsWith(key+"="))?.slice(key.length+1).replace(/^"|"$/g,"");
    const base=get("API_URL")!;
    expect(["http://127.0.0.1:54321","http://localhost:54321"]).toContain(base);
    const service=get("SECRET_KEY") || get("SERVICE_ROLE_KEY")!;
    const anon=get("PUBLISHABLE_KEY") || get("ANON_KEY")!;
    expect(!!service && !!anon).toBe(true);
    const credentialHeaders: Record<string,string>={apikey:service};
    if (!service.startsWith("sb_secret_")) credentialHeaders.Authorization="Bearer "+service;
    async function api(path:string, method:string, body?:unknown, headers=credentialHeaders) {
      return fetch(base+path,{method,redirect:"error",headers:{...headers,"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)});
    }
    const key=process.env.LUMINAR_STORAGE_JOB!;
    const claim=process.env.LUMINAR_STORAGE_CLAIM!;
    expect(key).toMatch(/^[a-f0-9]{64}$/);
    expect(claim).toMatch(/^[a-f0-9-]{36}$/);
    let cr=await api("/rest/v1/rpc/get_shopee_media_verification_context","POST",{p_key:key,p_claim:claim});
    for(let i=0;i<20 && cr.status===404;i++){
      await cr.body?.cancel();
      await new Promise(resolve=>setTimeout(resolve,250));
      cr=await api("/rest/v1/rpc/get_shopee_media_verification_context","POST",{p_key:key,p_claim:claim});
    }
    expect(cr.ok, 'verification context HTTP '+cr.status).toBe(true);
    const c=await cr.json() as MediaVerificationContext;
    expect(c.status).toBe("reconciliation_required");
    const bucket=await api("/storage/v1/bucket","POST",{id:MEDIA_BUCKET,name:MEDIA_BUCKET,public:false,file_size_limit:52428800,allowed_mime_types:["image/png","image/jpeg","video/mp4"]});
    expect(bucket.ok, 'create bucket HTTP '+bucket.status).toBe(true);
    const storage=createPrivateMediaStore({projectUrl:base,serviceCredential:service});
    const [stored,simultaneous]=await Promise.all([storage.store(c,manifest,bytes),storage.store(c,manifest,bytes)]);
    expect(simultaneous).toEqual(stored);
    expect(stored.objectPath).toBe(objectPath(c));
    expect(await storage.store(c,manifest,bytes)).toEqual(stored);
    expect(await storage.readPrivate(c,manifest.outputId,1024)).toMatchObject({bytes,assetId:manifest.assetId});
    const object=MEDIA_BUCKET+"/"+stored.objectPath;
    const duplicate=await fetch(base+"/storage/v1/object/"+object,{method:"POST",redirect:"error",headers:{...credentialHeaders,"Content-Type":"image/png","x-upsert":"false"},body:new Uint8Array([1,2,3])});
    expect(duplicate.ok).toBe(false);
    expect(await storage.readPrivate(c,manifest.outputId,1024)).toMatchObject({bytes});
    // The owner was created and signed in before the concurrency fixture.
    // Validate both actual identities before asserting Storage denials.
    const ownerToken=process.env.LUMINAR_STORAGE_OWNER_TOKEN;
    expect(typeof ownerToken==="string" && ownerToken.length>0,"missing owner session").toBe(true);
    const owner={apikey:anon,Authorization:"Bearer "+ownerToken};
    async function assertIdentity(headers: Record<string,string>, expectedId: string) {
      const response=await api("/auth/v1/user","GET",undefined,headers);
      expect(response.ok,"verify fixture identity HTTP "+response.status).toBe(true);
      const identity=await response.json();
      expect(identity.id).toBe(expectedId);
      expect(Boolean(identity.email_confirmed_at)).toBe(true);
    }
    await assertIdentity(owner,c.userId);
    const credentials={email:"media-"+randomUUID()+"@example.com",password:randomUUID()+"Aa1!"};
    const created=await api("/auth/v1/admin/users","POST",{...credentials,email_confirm:true});
    expect(created.ok,"create other account HTTP "+created.status).toBe(true);
    const otherIdentity=await created.json();
    expect(otherIdentity.id).toMatch(/^[a-f0-9-]{36}$/);
    expect(otherIdentity.id).not.toBe(c.userId);
    const session=await api("/auth/v1/token?grant_type=password","POST",credentials,{apikey:anon});
    expect(session.ok,"sign in other account HTTP "+session.status).toBe(true);
    const otherSession=await session.json();
    expect(Boolean(otherSession.access_token)).toBe(true);
    expect(otherSession.user.id).toBe(otherIdentity.id);
    const other={apikey:anon,Authorization:"Bearer "+otherSession.access_token};
    await assertIdentity(other,otherIdentity.id);
    const accessHeaders: Array<Record<string,string>> = [{apikey:anon},owner,other];
    for (const headers of accessHeaders) {
      for (const [name,body] of [["get_shopee_media_recovery_snapshot",{p_key:key}],["list_shopee_media_recovery_jobs",{p_limit:10,p_after:null}]] as const) {
        const deniedRpc=await api("/rest/v1/rpc/"+name,"POST",body,headers);
        expect(deniedRpc.ok).toBe(false);
      }
      const denied=await api("/storage/v1/object/authenticated/"+object,"GET",undefined,headers);
      expect(denied.ok).toBe(false);
      const signed=await api("/storage/v1/object/sign/"+object,"POST",{expiresIn:60},headers);
      expect(signed.ok).toBe(false);
      const overwrite=await fetch(base+"/storage/v1/object/"+object,{method:"POST",redirect:"error",headers:{...headers,"Content-Type":"image/png","x-upsert":"true"},body:bytes});
      expect(overwrite.ok).toBe(false);
    }
    const publicRead=await fetch(base+"/storage/v1/object/public/"+object,{redirect:"error"});
    expect(publicRead.ok).toBe(false);
    const binding={jobKey:c.jobKey,fingerprint:c.fingerprint,workspaceId:c.workspaceId,userId:c.userId,
      claimToken:c.claimToken,provider:c.provider,requestId:c.requestId};
    // Deliberate synthetic provider and inspector: actual storage bytes and
    // digest are verified by the real adapter, model/decoder are not.
    const rpc=createMediaRecoveryRpc({projectUrl:base,serviceCredential:service});
    expect(await rpc.load(key)).toEqual({kind:"verify",context:c});
    expect(await rpc.list(100)).toContain(key);
    const settle=vi.fn(rpc.settle);
    const result=await recoverMediaJob(key,{
      ...rpc,
      verification:{
        poll:async()=>({...binding,receiptId:"receipt-ci",status:"succeeded",outputId:manifest.outputId,sha256,byteLength:bytes.length,mime:manifest.mime}),
        readPrivate:storage.readPrivate,
        inspect:async()=>({mime:"image/png",width:1,height:1,durationSeconds:null,approved:true})
      },
      record:async proof=>{
        expect(await rpc.record(proof)).toBe("capture_pending");
        throw new Error("Simulated lost response after committed proof");
      },
      settle
    });
    expect(result).toEqual({kind:"deferred",reason:"record_unconfirmed"});
    expect(settle).not.toHaveBeenCalled();
    expect(await rpc.load(key)).toEqual({kind:"settle",job:{jobKey:key,status:"capture_pending",revision:4,releaseOutcome:null}});
  },60_000);
});
