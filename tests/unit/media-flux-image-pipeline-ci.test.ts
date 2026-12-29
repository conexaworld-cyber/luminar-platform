import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createPreparedFluxImagePilot, createSimulatedFluxImagePilot, createFluxImageRecoveryWorker, describeFluxImageRequest, FLUX_IMAGE_PROVIDER } from "@/lib/affiliate/media-flux-image";
import { createMediaInspector, inspectMediaBytes, MEDIA_POLICY_VERSION } from "@/lib/affiliate/media-inspection";
import { createAccountMediaRecoveryRpc, createMediaRecoveryRpc } from "@/lib/affiliate/media-recovery-rpc";
import { createPrivateMediaLibrary, createPrivateMediaStore, MEDIA_BUCKET } from "@/lib/affiliate/media-private-storage";

const sha=(bytes:Uint8Array|string)=>createHash("sha256").update(bytes).digest("hex");
describe.skipIf(process.env.LUMINAR_IMAGE_PIPELINE_CI!=="yes")("disposable FLUX image pipeline",()=>{
  it("authorizes the exact account claim once, decodes and stores JPEG, settles once",async()=>{
    expect(process.env.GITHUB_ACTIONS).toBe("true");
    expect(process.env.LUMINAR_DISPOSABLE_DB).toBe("yes");
    expect(JSON.parse(readFileSync("supabase/config.jsonc","utf8")).project_id).toBe("luminar-platform-ci");
    const env=execFileSync("supabase",["status","-o","env"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]});
    const get=(key:string)=>env.split("\n").find(l=>l.startsWith(key+"="))?.slice(key.length+1).replace(/^"|"$/g,"");
    const base=get("API_URL")!;
    expect(["http://127.0.0.1:54321","http://localhost:54321"]).toContain(base);
    const service=get("SECRET_KEY")||get("SERVICE_ROLE_KEY")!;
    const anon=get("PUBLISHABLE_KEY")||get("ANON_KEY")!;
    expect(Boolean(service&&anon)).toBe(true);
    const userId=z.string().uuid().parse(process.env.LUMINAR_IMAGE_PIPELINE_USER);
    const otherUser=z.string().uuid().parse(process.env.LUMINAR_IMAGE_PIPELINE_OTHER_USER);
    expect(otherUser).not.toBe(userId);
    const workspace=z.string().uuid().parse(process.env.LUMINAR_IMAGE_PIPELINE_WORKSPACE);
    const ownerToken=z.string().min(1).parse(process.env.LUMINAR_IMAGE_PIPELINE_OWNER_TOKEN);
    const otherToken=z.string().min(1).parse(process.env.LUMINAR_IMAGE_PIPELINE_OTHER_TOKEN);
    expect(ownerToken===otherToken).toBe(false);
    const library=createPrivateMediaLibrary({projectUrl:base,publishableKey:anon,serviceCredential:service,accessToken:ownerToken});
    const foreignLibrary=createPrivateMediaLibrary({projectUrl:base,publishableKey:anon,serviceCredential:service,accessToken:otherToken});
    const claim=z.object({jobKey:z.string().regex(/^[a-f0-9]{64}$/),claimToken:z.string().uuid(),benefit:z.string()})
      .passthrough().parse(JSON.parse(process.env.LUMINAR_IMAGE_PIPELINE_CLAIM??"null"));
    const requestId=randomUUID(),responseBody=JSON.stringify({request_id:requestId});
    const expected=describeFluxImageRequest(claim);
    const fixture=vi.fn(async(req:Request)=>{
      expect(req.headers.get("authorization")).toBe("Key fixture-gen:fixture-secret");
      expect(req.headers.get("X-Fal-No-Retry")).toBe("1");
      expect(sha(await req.text())).toBe(expected.requestSha256);
      const response=new Response(responseBody,{headers:{"content-type":"application/json"}});
      Object.defineProperty(response,"url",{value:req.url});return response;
    });
    const scope={userId,jobKey:claim.jobKey,claimToken:claim.claimToken};
    const projectRef="disposablefixtureabc";
    const billingScopeSha256=sha(JSON.stringify(["luminar-fal-account-scope-v1",projectRef,"synthetic-fal-account"]));
    const headers:Record<string,string>={apikey:service,"Content-Type":"application/json"};
    if(!service.startsWith("sb_secret_"))headers.Authorization="Bearer "+service;
    async function rpcCall(name:string,body:object,signal=AbortSignal.timeout(10000)){
      const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers,body:JSON.stringify(body),redirect:"error",signal});
      expect(r.ok,"local RPC "+name+" HTTP "+r.status).toBe(true);return r.json() as Promise<unknown>;
    }
    // Keep legacy simulation scope regression. The paid-shaped transport now
    // uses the same durable one-shot RPC under the disposable-only assertions.
    const oldConfig={mode:"simulation" as const,projectUrl:base,serviceCredential:service,fetcher:fetch,scope,
      fixture:async()=>{throw Error("Foreign scope must never submit");}};
    expect(await createSimulatedFluxImagePilot({mode:"disabled"})(claim)).toEqual({kind:"disabled"});
    const wrong=createSimulatedFluxImagePilot({...oldConfig,scope:{...scope,userId:randomUUID()}});
    expect(await wrong(claim)).toEqual({kind:"deferred",reason:"admission_unconfirmed"});
    expect(await createPreparedFluxImagePilot({mode:"disabled"})(claim)).toEqual({kind:"disabled"});
    // These ports are deliberately synthetic for identity and local SQL only.
    // They do not constitute an independently verified real-provider adapter.
    const pilot=createPreparedFluxImagePilot({mode:"approved-pilot",scope,projectRef,billingScopeSha256,
      falKey:"fixture-gen:fixture-secret",transport:fixture,
      authorize:async(intent,signal)=>{
        expect(intent).toMatchObject({...scope,provider:FLUX_IMAGE_PROVIDER,projectRef,billingScopeSha256,generationKeyIdSha256:sha("fixture-gen")});
        return rpcCall("begin_shopee_image_submission",{p_user:intent.userId,p_key:intent.jobKey,p_claim:intent.claimToken,
          p_provider:intent.provider,p_request_sha:intent.requestSha256},signal);
      },
      recordReceipt:async(receipt,signal)=>{
        expect(receipt).toMatchObject({...scope,provider:FLUX_IMAGE_PROVIDER,projectRef,billingScopeSha256,generationKeyIdSha256:sha("fixture-gen"),
          requestSha256:expected.requestSha256,responseSha256:sha(responseBody),requestId});
        return rpcCall("record_shopee_image_submission_receipt",{p_user:receipt.userId,p_key:receipt.jobKey,p_claim:receipt.claimToken,
          p_provider:receipt.provider,p_request:receipt.requestId,p_request_sha:receipt.requestSha256,p_response_sha:receipt.responseSha256},signal);
      },
    });
    expect(await pilot({...claim,benefit:"different"})).toEqual({kind:"deferred",reason:"not_admitted"});
    expect(fixture).not.toHaveBeenCalled();
    const race=await Promise.all([pilot(claim),pilot(claim)]);
    expect(race).toContainEqual({kind:"bound",provider:FLUX_IMAGE_PROVIDER,requestId});
    expect(race).toContainEqual({kind:"deferred",reason:"not_admitted"});
    expect(fixture).toHaveBeenCalledOnce();
    const receipt={p_user:userId,p_key:claim.jobKey,p_claim:claim.claimToken,p_provider:FLUX_IMAGE_PROVIDER,
      p_request:requestId,p_request_sha:expected.requestSha256,p_response_sha:sha(responseBody)};
    expect(await rpcCall("record_shopee_image_submission_receipt",receipt)).toBe(true);
    expect(await rpcCall("record_shopee_image_submission_receipt",{...receipt,p_response_sha:"0".repeat(64)})).toBe(false);
    const dir=mkdtempSync(join(tmpdir(),"luminar-flux-pipeline-"));
    try{
      const path=join(dir,"fixture.jpg");
      execFileSync("/usr/bin/ffmpeg",["-v","error","-nostdin","-f","lavfi","-i","color=c=blue:s=576x1024",
        "-frames:v","1","-c:v","mjpeg","-threads","1",path],{stdio:"pipe",timeout:20000,env:{PATH:"/usr/bin:/bin",LANG:"C",NODE_ENV:"test"}});
      const bytes=new Uint8Array(readFileSync(path)),digest=sha(bytes);
      expect(await inspectMediaBytes(bytes)).toEqual({mime:"image/jpeg",width:576,height:1024,durationSeconds:null});
      const moderate=vi.fn(async({sha256,policyVersion}:{sha256:string;policyVersion:string})=>{
        if(sha256!==digest||policyVersion!==MEDIA_POLICY_VERSION)throw new Error("Unrecognized fixture");
        return {sha256,policyVersion,content:"approved",rights:"confirmed"};
      });
      const inspect=createMediaInspector(moderate);
      const cdn="https://v3b.fal.media/files/ci.jpg",queue="https://queue.fal.run/fal-ai/flux/requests/"+requestId;
      const fetcher=vi.fn<typeof fetch>(async(input,init)=>{
        expect(init?.method).toBe("GET");expect(init?.redirect).toBe("error");
        if(String(input)===queue+"/status")return Response.json({status:"COMPLETED",request_id:requestId});
        if(String(input)===queue)return Response.json({request_id:requestId,images:[{url:cdn,width:576,height:1024,content_type:"image/jpeg"}],has_nsfw_concepts:[false]});
        if(String(input)===cdn){expect(init?.headers).toEqual({});return new Response(new Uint8Array(bytes),{headers:{"content-type":"image/jpeg","content-length":String(bytes.length)}});}
        throw new Error("Unexpected fixture URL");
      });
      const rpcConfig={projectUrl:base,serviceCredential:service};
      const legacy=createMediaRecoveryRpc(rpcConfig);
      await expect(legacy.load(claim.jobKey)).rejects.toThrow("Media recovery RPC failed");
      const foreign=createAccountMediaRecoveryRpc(rpcConfig,otherUser);
      expect(await foreign.load(claim.jobKey)).toBeNull();
      const rpc=createAccountMediaRecoveryRpc(rpcConfig,userId);
      expect(await rpc.load(claim.jobKey)).toMatchObject({kind:"verify",context:{jobKey:claim.jobKey,userId,provider:FLUX_IMAGE_PROVIDER,requestId,format:"image",revision:2,status:"dispatching"}});
      const storage=createPrivateMediaStore({projectUrl:base,serviceCredential:service});
      expect((await library.listHistory(workspace)).find(row=>row.jobKey===claim.jobKey)).toMatchObject(
        {status:"dispatching",creditState:"reserved",assetId:null});
      const worker=createFluxImageRecoveryWorker({rpc,storage,inspect,falKey:"fixture-only",fetcher});
      expect(await worker(claim.jobKey)).toEqual({kind:"confirmed",status:"succeeded"});
      expect(await worker(claim.jobKey)).toEqual({kind:"confirmed",status:"succeeded"});
      expect(await rpc.load(claim.jobKey)).toMatchObject({kind:"terminal",job:{status:"succeeded",revision:4}});
      expect(moderate).toHaveBeenCalledTimes(2);
      expect(fetcher).toHaveBeenCalledTimes(3);
      const asset=z.object({objectPath:z.string(),sha256:z.string(),byteLength:z.number(),mime:z.string()})
        .parse(await rpcCall("get_shopee_media_asset_context",{p_key:claim.jobKey,p_claim:claim.claimToken}));
      expect(asset).toMatchObject({sha256:digest,byteLength:bytes.length,mime:"image/jpeg"});
      for(const endpoint of ["public","authenticated"]){
        const r=await fetch(base+"/storage/v1/object/"+endpoint+"/"+MEDIA_BUCKET+"/"+asset.objectPath,
          {headers:{apikey:anon},redirect:"error",signal:AbortSignal.timeout(10000)});
        expect(r.ok).toBe(false);await r.body?.cancel();
      }
      const item=(await library.listHistory(workspace)).find(row=>row.jobKey===claim.jobKey);
      expect(item).toMatchObject({format:"image",status:"succeeded",creditState:"captured"});
      const assetId=z.string().uuid().parse(item?.assetId);
      const attachment=await library.download(workspace,assetId);
      expect(attachment.headers.get("content-type")).toBe("image/jpeg");
      expect(attachment.headers.get("cache-control")).toBe("private, no-store");
      expect(attachment.headers.get("content-disposition")).toBe('attachment; filename="luminar-'+assetId+'.jpg"');
      expect(new Uint8Array(await attachment.arrayBuffer())).toEqual(bytes);
      await expect(foreignLibrary.download(workspace,assetId)).rejects.toThrow("Private media unavailable");
    }finally{rmSync(dir,{recursive:true,force:true});}
  },120000);
});
