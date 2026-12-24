import { afterEach,describe,expect,it,vi } from "vitest";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { MediaDeliveryBusyError, MediaDownloadLimitError } from "@/lib/affiliate/media-library-errors";
import { createPrivateMediaLibrary,MEDIA_BUCKET } from "@/lib/affiliate/media-private-storage";

const bytes=new Uint8Array([1,2,3]);
const context={assetId:"ca500000-0000-4000-8000-000000000001",workspaceId:"ca200000-0000-4000-8000-000000000001",
  userId:"f1000000-0000-4000-8000-000000000001",jobKey:"a".repeat(64),sha256:createHash("sha256").update(bytes).digest("hex"),
  byteLength:bytes.length,mime:"image/png"};
const config={projectUrl:"https://example.invalid",publishableKey:"sb_publishable_fake",accessToken:"synthetic-user-token",serviceCredential:"sb_secret_fake"};
const item={assetId:context.assetId,productName:"Produto",mime:context.mime,byteLength:bytes.length,registeredAt:"2026-12-22T12:00:00+00:00"};
function mock(options:{deny?:boolean;foreign?:boolean;publicBucket?:boolean;corrupt?:boolean;revoked?:boolean;oversize?:boolean;admission?:unknown;acquireFailure?:boolean;releaseFailure?:boolean}={}){
  let authCalls=0;
  const held=new Set<string>();
  const f=vi.fn(async(url:string,init?:RequestInit)=>{
    if(url.endsWith("/list_shopee_media_library")){
      expect(init?.headers).toMatchObject({Authorization:"Bearer "+config.accessToken,apikey:config.publishableKey});
      return Response.json([item]);
    }
    if(url.endsWith("/get_shopee_media_library_asset")){
      expect(init?.headers).toMatchObject({Authorization:"Bearer "+config.accessToken,apikey:config.publishableKey});
      authCalls++;
      return Response.json(options.deny||options.revoked&&authCalls>1?null:options.foreign?{...context,workspaceId:context.userId}:context);
    }
    if(url.endsWith("/admit_shopee_media_library_download")){
      expect(init?.headers).toMatchObject({Authorization:"Bearer "+config.accessToken,apikey:config.publishableKey});
      expect(JSON.parse(String(init?.body))).toEqual({p_workspace:context.workspaceId,p_asset:context.assetId});
      return Response.json(options.admission??"allowed");
    }
    if(url.endsWith("/acquire_shopee_media_delivery_slot")||url.endsWith("/release_shopee_media_delivery_slot")){
      expect(init?.headers).toEqual({apikey:config.serviceCredential,"Content-Type":"application/json"});
      const body=JSON.parse(String(init?.body));
      expect(body.p_user).toBe(context.userId);
      expect(body.p_token).toMatch(/^[0-9a-f-]{36}$/);
      if(url.endsWith("/acquire_shopee_media_delivery_slot")){
        if(options.acquireFailure)return Response.json(null,{status:503});
        if(held.size>=2||held.has(body.p_token))return Response.json(false);
        held.add(body.p_token);return Response.json(true);
      }
      if(options.releaseFailure)return Response.json(null,{status:503});
      return Response.json(held.delete(body.p_token));
    }
    expect(init?.headers).toEqual({apikey:config.serviceCredential});
    if(url.endsWith("/bucket/"+MEDIA_BUCKET))return Response.json({id:MEDIA_BUCKET,public:!!options.publicBucket});
    expect(url).toBe(config.projectUrl+"/storage/v1/object/authenticated/"+MEDIA_BUCKET+"/"+context.workspaceId+"/"+context.userId+"/"+context.jobKey+"/"+context.sha256+".png");
    return new Response(new Uint8Array(options.corrupt?[0,2,3]:options.oversize?[1,2,3,4]:bytes),{headers:{"Content-Type":"image/png"}});
  });
  vi.stubGlobal("fetch",f);return f;
}
afterEach(()=>vi.unstubAllGlobals());
describe("private media library",()=>{
  it("lists with the user JWT, not the service credential",async()=>{
    const f=mock();
    expect(await createPrivateMediaLibrary(config).list(context.workspaceId)).toEqual([item]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toEqual({p_workspace:context.workspaceId,p_before:null,p_before_id:null,p_limit:20,p_kind:"todos"});
  });
  it("requests the format before pagination and rejects mismatched responses",async()=>{
    const f=mock();
    const l=createPrivateMediaLibrary(config);
    expect(await l.list(context.workspaceId,null,21,"imagens")).toEqual([item]);
    expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toMatchObject({p_limit:21,p_kind:"imagens"});
    await expect(l.list(context.workspaceId,null,21,"videos")).rejects.toThrow("Media library unavailable");
    await expect(l.list(context.workspaceId,null,21,"bad")).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("authorizes, reads exact private bytes, reauthorizes and returns no-store attachment",async()=>{
    const f=mock();
    const r=await createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId);
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(bytes);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("content-disposition")).toContain("attachment;");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(f.mock.calls.map(([url])=>url.split("/").includes("rpc")?url.split("/").at(-1):url.match(/\/(bucket|object)\b/)?.[1])).toEqual(["get_shopee_media_library_asset","acquire_shopee_media_delivery_slot","admit_shopee_media_library_download","bucket","object","get_shopee_media_library_asset","release_shopee_media_delivery_slot"]);
  });
  it("limits only after owner authorization, before privileged Storage",async()=>{
    const f=mock({admission:"limited"});
    await expect(createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId)).rejects.toBeInstanceOf(MediaDownloadLimitError);
    expect(f).toHaveBeenCalledTimes(4);
    expect(f.mock.calls.at(-1)?.[0]).toContain("release_shopee_media_delivery_slot");
  });
  it.each(["denied","unexpected",{},false])("fails closed before Storage on invalid admission %j",async admission=>{
    const f=mock({admission});
    await expect(createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId)).rejects.toThrow("Private media unavailable");
    expect(f).toHaveBeenCalledTimes(4);
    expect(f.mock.calls.at(-1)?.[0]).toContain("release_shopee_media_delivery_slot");
  });
  it.each([{deny:true},{foreign:true}])("denies before privileged access %j",async options=>{
    const f=mock(options);
    await expect(createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId)).rejects.toThrow("Private media unavailable");
    expect(f).toHaveBeenCalledTimes(1);
  });
  it.each([{publicBucket:true},{corrupt:true},{revoked:true},{oversize:true}])("fails closed on unsafe output %j",async options=>{
    const f=mock(options);
    await expect(createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId)).rejects.toThrow("Private media unavailable");
    expect(f.mock.calls.at(-1)?.[0]).toContain("release_shopee_media_delivery_slot");
  });
  it("holds two bodies until drain or cancel, third is busy before budget/Storage",async()=>{
    const f=mock();
    const library=createPrivateMediaLibrary(config);
    const a=await library.download(context.workspaceId,context.assetId);
    const b=await library.download(context.workspaceId,context.assetId);
    expect(f.mock.calls.filter(([url])=>url.endsWith("/release_shopee_media_delivery_slot"))).toHaveLength(0);
    await expect(library.download(context.workspaceId,context.assetId)).rejects.toBeInstanceOf(MediaDeliveryBusyError);
    expect(f.mock.calls.filter(([url])=>url.endsWith("/admit_shopee_media_library_download"))).toHaveLength(2);
    await a.body!.cancel();
    const c=await library.download(context.workspaceId,context.assetId);
    expect(new Uint8Array(await b.arrayBuffer())).toEqual(bytes);
    expect(new Uint8Array(await c.arrayBuffer())).toEqual(bytes);
    const acquired=f.mock.calls.filter(([url])=>url.endsWith("/acquire_shopee_media_delivery_slot")).map(([,i])=>JSON.parse(String(i?.body)).p_token);
    const released=f.mock.calls.filter(([url])=>url.endsWith("/release_shopee_media_delivery_slot")).map(([,i])=>JSON.parse(String(i?.body)).p_token);
    expect(new Set(acquired).size).toBe(4);
    expect(released).toEqual([acquired[0],acquired[1],acquired[3]]);
  });
  it("does not start I/O or release on ambiguous acquire",async()=>{
    const f=mock({acquireFailure:true});
    await expect(createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId)).rejects.toThrow("Private media unavailable");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("a lost release does not permit another operation to reuse the slot",async()=>{
    const f=mock({releaseFailure:true});
    const l=createPrivateMediaLibrary(config);
    for(let i=0;i<2;i++)await (await l.download(context.workspaceId,context.assetId)).arrayBuffer();
    await expect(l.download(context.workspaceId,context.assetId)).rejects.toBeInstanceOf(MediaDeliveryBusyError);
    expect(f.mock.calls.filter(([url])=>url.endsWith("/release_shopee_media_delivery_slot"))).toHaveLength(2);
  });
  it("rejects caller path and invalid project URL",async()=>{
    const f=mock();
    await expect(createPrivateMediaLibrary(config).download(context.workspaceId,"../private")).rejects.toThrow();
    expect(f).not.toHaveBeenCalled();
    expect(()=>createPrivateMediaLibrary({...config,projectUrl:"https://example.invalid/path"})).toThrow();
  });
});

describe.skipIf(process.env.LUMINAR_LIBRARY_CI!=="yes")("local authenticated library",()=>{
  it("reads captured synthetic asset through real user JWT and private Storage",async()=>{
    expect(process.env.GITHUB_ACTIONS).toBe("true");expect(process.env.LUMINAR_DISPOSABLE_DB).toBe("yes");
    expect(JSON.parse(readFileSync("supabase/config.jsonc","utf8")).project_id).toBe("luminar-platform-ci");
    const env=execFileSync("supabase",["status","-o","env"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]});
    const get=(key:string)=>env.split("\n").find(l=>l.startsWith(key+"="))?.slice(key.length+1).replace(/^"|"$/g,"")??"";
    const base=get("API_URL");expect(["http://127.0.0.1:54321","http://localhost:54321"]).toContain(base);
    const local={projectUrl:base,publishableKey:get("PUBLISHABLE_KEY")||get("ANON_KEY"),serviceCredential:get("SECRET_KEY")||get("SERVICE_ROLE_KEY"),
      accessToken:process.env.LUMINAR_LIBRARY_OWNER_TOKEN!};
    const library=createPrivateMediaLibrary(local);
    const rows=await library.list(context.workspaceId);
    expect(rows.map(r=>r.assetId)).toContain(context.assetId);
    expect((await library.list(context.workspaceId,null,21,"imagens")).map(r=>r.assetId)).toContain(context.assetId);
    expect((await library.list(context.workspaceId,null,21,"videos")).every(r=>r.mime==="video/mp4")).toBe(true);
    const result=await library.download(context.workspaceId,context.assetId);
    const expected=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=","base64");
    expect(Buffer.from(await result.arrayBuffer())).toEqual(expected);
    const heldA=await library.download(context.workspaceId,context.assetId);
    const heldB=await library.download(context.workspaceId,context.assetId);
    await expect(library.download(context.workspaceId,context.assetId)).rejects.toBeInstanceOf(MediaDeliveryBusyError);
    await heldA.body!.cancel();
    const next=await library.download(context.workspaceId,context.assetId);
    expect(Buffer.from(await heldB.arrayBuffer())).toEqual(expected);
    expect(Buffer.from(await next.arrayBuffer())).toEqual(expected);
    const other=createPrivateMediaLibrary({...local,accessToken:process.env.LUMINAR_LIBRARY_OTHER_TOKEN!});
    expect(await other.list(context.workspaceId)).toEqual([]);
    expect(await other.list(context.workspaceId,null,21,"imagens")).toEqual([]);
    await expect(other.download(context.workspaceId,context.assetId)).rejects.toThrow("Private media unavailable");
  },30_000);
});
