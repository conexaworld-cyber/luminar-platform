import { afterEach,describe,expect,it,vi } from "vitest";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { MediaDownloadLimitError } from "@/lib/affiliate/media-library-errors";
import { createPrivateMediaLibrary,MEDIA_BUCKET } from "@/lib/affiliate/media-private-storage";

const bytes=new Uint8Array([1,2,3]);
const context={assetId:"ca500000-0000-4000-8000-000000000001",workspaceId:"ca200000-0000-4000-8000-000000000001",
  userId:"f1000000-0000-4000-8000-000000000001",jobKey:"a".repeat(64),sha256:createHash("sha256").update(bytes).digest("hex"),
  byteLength:bytes.length,mime:"image/png"};
const config={projectUrl:"https://example.invalid",publishableKey:"sb_publishable_fake",accessToken:"synthetic-user-token",serviceCredential:"sb_secret_fake"};
const item={assetId:context.assetId,productName:"Produto",mime:context.mime,byteLength:bytes.length,registeredAt:"2026-12-22T12:00:00+00:00"};
function mock(options:{deny?:boolean;foreign?:boolean;publicBucket?:boolean;corrupt?:boolean;revoked?:boolean;oversize?:boolean;admission?:unknown}={}){
  let authCalls=0;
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
    expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toEqual({p_workspace:context.workspaceId,p_before:null,p_before_id:null,p_limit:20});
  });
  it("authorizes, reads exact private bytes, reauthorizes and returns no-store attachment",async()=>{
    const f=mock();
    const r=await createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId);
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(bytes);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("content-disposition")).toContain("attachment;");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(f.mock.calls.map(([url])=>url.match(/\/(get_shopee_media_library_asset|admit_shopee_media_library_download|bucket|object)\b/)?.[1])).toEqual(["get_shopee_media_library_asset","admit_shopee_media_library_download","bucket","object","get_shopee_media_library_asset"]);
  });
  it("limits only after owner authorization, before privileged Storage",async()=>{
    const f=mock({admission:"limited"});
    await expect(createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId)).rejects.toBeInstanceOf(MediaDownloadLimitError);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it.each(["denied","unexpected",{},false])("fails closed before Storage on invalid admission %j",async admission=>{
    const f=mock({admission});
    await expect(createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId)).rejects.toThrow("Private media unavailable");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it.each([{deny:true},{foreign:true}])("denies before privileged access %j",async options=>{
    const f=mock(options);
    await expect(createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId)).rejects.toThrow("Private media unavailable");
    expect(f).toHaveBeenCalledTimes(1);
  });
  it.each([{publicBucket:true},{corrupt:true},{revoked:true},{oversize:true}])("fails closed on unsafe output %j",async options=>{
    mock(options);
    await expect(createPrivateMediaLibrary(config).download(context.workspaceId,context.assetId)).rejects.toThrow("Private media unavailable");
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
    const result=await library.download(context.workspaceId,context.assetId);
    const expected=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=","base64");
    expect(Buffer.from(await result.arrayBuffer())).toEqual(expected);
    const other=createPrivateMediaLibrary({...local,accessToken:process.env.LUMINAR_LIBRARY_OTHER_TOKEN!});
    expect(await other.list(context.workspaceId)).toEqual([]);
    await expect(other.download(context.workspaceId,context.assetId)).rejects.toThrow("Private media unavailable");
  },30_000);
});
