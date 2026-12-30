import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createFalWebhookVerifier } from "@/lib/affiliate/media-fal-webhook";
import { createFalVideoCallbackRpc, ingestFalVideoCallback } from "@/lib/affiliate/media-fal-callback-ingress";
import { describeVideoPilotRequest } from "@/lib/affiliate/media-external-video-submit";
import { createAccountVideoPilot, createVideoSubmissionRpc } from "@/lib/affiliate/media-video-submission-rpc";
import { createExternalVideoRecoveryWorker } from "@/lib/affiliate/media-external-video-recovery";
import { createMediaInspector, inspectMediaBytes, MEDIA_POLICY_VERSION } from "@/lib/affiliate/media-inspection";
import { createMediaRecoveryRpc } from "@/lib/affiliate/media-recovery-rpc";
import { createPrivateMediaLibrary, createPrivateMediaStore, MEDIA_BUCKET } from "@/lib/affiliate/media-private-storage";

const sha=(bytes:Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
const claimSchema=z.object({jobKey:z.string().regex(/^[a-f0-9]{64}$/),claimToken:z.string().uuid(),actionKey:z.string()}).passthrough();
const configSchema=z.array(claimSchema).length(3);
const grok="grok-imagine-video-1.5-lite",fal="fal-minimax-h3-max";
const enabled=process.env.LUMINAR_VIDEO_PIPELINE_CI==="yes";

// No provider calls: only the injected synthetic HTTP fixtures.
// The actual DB, Storage, crypto, decoder and recovery/dispatch adapters run.
describe.skipIf(!enabled)("offline full video pipeline on disposable Supabase",()=>{
  it("settles two valid provider fixtures, rejects short media, survives lost proof without duplicate capture",async()=>{
    expect(process.env.GITHUB_ACTIONS).toBe("true");
    expect(process.env.LUMINAR_DISPOSABLE_DB).toBe("yes");
    expect(process.env.LUMINAR_VIDEO_WIRE_SIMULATION).toBe("yes");
    expect(JSON.parse(readFileSync("supabase/config.jsonc","utf8")).project_id).toBe("luminar-platform-ci");
    const env=execFileSync("supabase",["status","-o","env"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]});
    const get=(key:string)=>env.split("\n").find(l=>l.startsWith(key+"="))?.slice(key.length+1).replace(/^"|"$/g,"");
    const base=get("API_URL")!;
    expect(["http://127.0.0.1:54321","http://localhost:54321"]).toContain(base);
    const service=get("SECRET_KEY")||get("SERVICE_ROLE_KEY")!;
    const anon=get("PUBLISHABLE_KEY")||get("ANON_KEY")!;
    expect(Boolean(service&&anon)).toBe(true);
    const userId=z.string().uuid().parse(process.env.LUMINAR_VIDEO_PIPELINE_USER);
    const workspace=z.string().uuid().parse(process.env.LUMINAR_VIDEO_PIPELINE_WORKSPACE);
    const ownerToken=z.string().min(1).parse(process.env.LUMINAR_VIDEO_PIPELINE_OWNER_TOKEN);
    const otherToken=z.string().min(1).parse(process.env.LUMINAR_VIDEO_PIPELINE_OTHER_TOKEN);
    expect(ownerToken===otherToken).toBe(false);
    const library=createPrivateMediaLibrary({projectUrl:base,publishableKey:anon,serviceCredential:service,accessToken:ownerToken});
    const foreignLibrary=createPrivateMediaLibrary({projectUrl:base,publishableKey:anon,serviceCredential:service,accessToken:otherToken});
    const claims=configSchema.parse(JSON.parse(process.env.LUMINAR_VIDEO_PIPELINE_CLAIMS??"null"));
    expect(new Set(claims.map(c=>c.jobKey)).size).toBe(3);
    expect(claims.map(c=>c.actionKey)).toEqual(["affiliate.shopee.video.grok_lite.generate","affiliate.shopee.video.minimax.generate","affiliate.shopee.video.grok_lite.generate"]);
    const headers:Record<string,string>={apikey:service,"Content-Type":"application/json"};
    if(!service.startsWith("sb_secret_"))headers.Authorization="Bearer "+service;
    async function rpcCall(name:string,body:object):Promise<unknown>{
      const response=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",redirect:"error",cache:"no-store",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
      expect(response.ok,"local RPC "+name+" HTTP "+response.status).toBe(true);
      return response.json();
    }
    const rpc=createMediaRecoveryRpc({projectUrl:base,serviceCredential:service});
    const storage=createPrivateMediaStore({projectUrl:base,serviceCredential:service});
    const dir=mkdtempSync(join(tmpdir(),"luminar-video-pipeline-"));
    try{
      const fixture=(name:string,seconds:string,color:string)=>{
        const path=join(dir,name);
        execFileSync("/usr/bin/ffmpeg",["-v","error","-nostdin","-f","lavfi","-i","color=c="+color+":s=432x768:r=10",
          "-t",seconds,"-c:v","libx264","-pix_fmt","yuv420p","-threads","1",path],{timeout:20000,stdio:"pipe",env:{PATH:"/usr/bin:/bin",LANG:"C",NODE_ENV:"test"}});
        return new Uint8Array(readFileSync(path));
      };
      const valid=fixture("valid.mp4","8","blue"),short=fixture("short.mp4","2","red");
      expect(await inspectMediaBytes(valid)).toEqual({mime:"video/mp4",width:432,height:768,durationSeconds:8});
      const allowed=new Set([sha(valid),sha(short)]);
      // This approval is exclusively for the exact generated color fixtures;
      // it is not a content moderation service or a production rights decision.
      const moderate=vi.fn(async({sha256,policyVersion}:{sha256:string;policyVersion:string})=>{
        if(!allowed.has(sha256)||policyVersion!==MEDIA_POLICY_VERSION)throw new Error("Unrecognized fixture");
        return {sha256,policyVersion,content:"approved",rights:"confirmed"};
      });
      const inspect=createMediaInspector(moderate);
      for(const [index,c] of claims.entries()){
        const p=index===1?fal:grok,requestId="ci-video-"+index,bytes=index===2?short:valid;
        const started=performance.now();
        const fixtureSubmit=vi.fn(async(request:Request)=>{
          expect(request.url).toBe(p===grok?"https://api.grok.com/v1/videos/generations":"https://queue.fal.run/minimax/h3-max/text-to-video");
          expect(request.method).toBe("POST");
          expect(request.headers.get("authorization")).toBe(p===grok?"Bearer fixture-only":"Key fixture-only");
          const raw=await request.text();
          expect(createHash("sha256").update(raw).digest("hex")).toBe(describeVideoPilotRequest(c).requestSha256);
          expect(JSON.parse(raw)).toMatchObject({duration:8,aspect_ratio:"9:16",resolution:p===grok?"480p":"480P",generate_audio:false});
          return Response.json({request_id:requestId});
        });
        const submission=createVideoSubmissionRpc({projectUrl:base,serviceCredential:service,fetcher:fetch,
          scope:{userId,jobKey:c.jobKey,claimToken:c.claimToken}});
        const intent=describeVideoPilotRequest(c);
        expect(intent.provider).toBe(p);
        let admissionCalls=0;
        const localFetch=vi.fn<typeof fetch>(async(input,init)=>{
          const url=String(input);
          // The pilot's database transport is restricted to this disposable
          // loopback API. The independent provider transport is a fixture.
          expect(new URL(url).origin).toBe(base);
          if(url.endsWith("/consume_shopee_video_submission_grant")){
            admissionCalls++;
            expect(await submission.authorize({...intent,requestSha256:"0".repeat(64)})).toBe(false);
            const response=await fetch(input,init);
            expect(await submission.authorize(intent)).toBe(false);
            return response;
          }
          return fetch(input,init);
        });
        const foreign=createVideoSubmissionRpc({projectUrl:base,serviceCredential:service,fetcher:fetch,
          scope:{userId:"00000000-0000-4000-8000-000000000099",jobKey:c.jobKey,claimToken:c.claimToken}});
        await expect(foreign.begin(c.jobKey,c.claimToken,p)).rejects.toThrow("unconfirmed");
        const run=createAccountVideoPilot({mode:"approved-pilot",projectUrl:base,serviceCredential:service,
          scope:{userId,jobKey:c.jobKey,claimToken:c.claimToken},fetcher:localFetch,
          credentials:{grokKey:"fixture-only",falKey:"fixture-only"},transport:fixtureSubmit});
        expect(await createAccountVideoPilot({mode:"disabled"})(c)).toEqual({kind:"disabled"});
        expect(await run(c)).toEqual({kind:"bound",provider:p,requestId});
        expect(await run(c)).toEqual({kind:"deferred",reason:"existing_intent"});
        expect(fixtureSubmit).toHaveBeenCalledOnce();
        expect(admissionCalls).toBe(1);
        const persisted={...intent,requestId,responseSha256:createHash("sha256").update(JSON.stringify({request_id:requestId})).digest("hex")};
        expect(await submission.recordReceipt(persisted)).toBe(true);
        expect(await submission.recordReceipt({...persisted,responseSha256:"0".repeat(64)})).toBe(false);
        expect(await submission.authorize({jobKey:"0".repeat(64),provider:p,requestSha256:persisted.requestSha256})).toBe(false);
        if(p===fal){
          const keys=generateKeyPairSync("ed25519"), actor="fixture-fal-user", now=Date.now();
          const verify=createFalWebhookVerifier({providerUserId:actor,loadKeys:async()=>[keys.publicKey],now:()=>now});
          const record=createFalVideoCallbackRpc({projectUrl:base,serviceCredential:service,fetcher:fetch});
          const owner=z.object({context:z.object({userId:z.string().uuid()})}).parse(await rpc.load(c.jobKey)).context.userId;
          const wake=vi.fn(async(event:unknown)=>{
            expect(event).toEqual({kind:"account-video-recovery",jobKey:c.jobKey,userId:owner});
            return true;
          });
          const send=async(id:string,status:"OK"|"ERROR",tamper=false)=>{
            const body=new TextEncoder().encode(JSON.stringify({request_id:id,status,payload:{url:"https://untrusted.invalid"}}));
            const timestamp=String(Math.floor(now/1000));
            const message=[id,actor,timestamp,sha(body)].join("\n");
            const signature=sign(null,Buffer.from(message),keys.privateKey).toString("hex");
            const h=new Headers({"x-fal-webhook-request-id":id,"x-fal-webhook-user-id":actor,
              "x-fal-webhook-timestamp":timestamp,"x-fal-webhook-signature":signature});
            if(tamper)body.fill(0);
            return ingestFalVideoCallback(h,body,{verify,record,wake});
          };
          expect(await send("ci-video-0","OK")).toEqual({kind:"unmatched"}); // Grok ID
          expect(await send("missing-id","OK")).toEqual({kind:"unmatched"});
          expect(await send(requestId,"OK",true)).toEqual({kind:"unverified"});
          expect(wake).not.toHaveBeenCalled();
          const accepted=await Promise.all([send(requestId,"OK"),send(requestId,"OK")]);
          expect(accepted).toEqual([{kind:"wake_acknowledged"},{kind:"wake_acknowledged"}]);
          expect(wake).toHaveBeenCalledTimes(2);
          expect(await send(requestId,"ERROR")).toEqual({kind:"conflict"});
          expect(wake).toHaveBeenCalledTimes(2);
          expect(await rpc.load(c.jobKey)).toMatchObject({kind:"verify",context:{status:"dispatching",revision:2}});
        }
        const cdn=p===grok?"https://vidgen.x.ai/xai-vidgen-bucket/ci.mp4":"https://v3b.fal.media/files/ci.mp4";
        const falPath="https://queue.fal.run/minimax/h3-max/requests/"+requestId;
        const grokPath="https://api.grok.com/v1/videos/"+requestId;
        const fetcher=vi.fn<typeof fetch>(async (input,init)=>{
          const url=String(input);
          expect(init?.method).toBe("GET");
          expect(init?.redirect).toBe("error");
          if(url===cdn){
            expect(init?.headers).toEqual({});
            return new Response(new Uint8Array(bytes),{headers:{"content-type":"video/mp4","content-length":String(bytes.length)}});
          }
          if(p===grok&&url===grokPath)return Response.json({status:"done",model:grok,video:{url:cdn,respect_moderation:true}});
          if(p===fal&&url===falPath+"/status")return Response.json({status:"COMPLETED",request_id:requestId});
          if(p===fal&&url===falPath)return Response.json({video:{url:cdn,content_type:"video/mp4",file_size:bytes.length}});
          throw new Error("Unexpected external fixture URL");
        });
        const stages:string[]=[];
        const config={rpc,storage:{...storage,store:async (...args:Parameters<typeof storage.store>)=>{
          stages.push("store_started");
          try{const result=await storage.store(...args);stages.push("store_ok");return result;}
          catch(error){stages.push("store_rejected:"+(error instanceof Error?error.message:"unknown"));throw error;}
        }},inspect:async(bytes:Uint8Array)=>{
          stages.push("inspect_started");
          try{const result=await inspect(bytes);stages.push("inspect_ok");return result;}
          catch(error){stages.push("inspect_rejected");throw error;}
        },credentials:{grokKey:"fixture-only",falKey:"fixture-only"},fetcher};
        if(index===0){
          const lost=createExternalVideoRecoveryWorker({...config,rpc:{...rpc,record:async proof=>{
            expect(await rpc.record(proof)).toBe("capture_pending");
            throw new Error("Simulated lost response after committed proof");
          }}});
          const outcome=await lost(c.jobKey);
          expect(outcome,"fixture stages: "+stages.join(",")+"; mock GETs="+fetcher.mock.calls.length).toEqual({kind:"deferred",reason:"record_unconfirmed"});
          expect(await rpc.load(c.jobKey)).toMatchObject({kind:"settle",job:{status:"capture_pending",revision:3}});
          expect((await library.listHistory(workspace)).find(row=>row.jobKey===c.jobKey)).toMatchObject(
            {status:"capture_pending",creditState:"reserved",assetId:null});
        }
        const worker=createExternalVideoRecoveryWorker(config);
        if(index===2){
          expect(await worker(c.jobKey)).toEqual({kind:"deferred",reason:"result_unknown"});
          expect(await rpc.load(c.jobKey)).toMatchObject({kind:"verify",context:{status:"dispatching",revision:2}});
          expect(await rpcCall("get_shopee_media_asset_context",{p_key:c.jobKey,p_claim:c.claimToken})).toBeNull();
          expect((await library.listHistory(workspace)).find(row=>row.jobKey===c.jobKey)).toMatchObject(
            {status:"dispatching",creditState:"reserved",assetId:null});
        }else{
          expect(await worker(c.jobKey),"fixture stages: "+stages.join(",")).toEqual({kind:"confirmed",status:"succeeded"});
          expect(await worker(c.jobKey)).toEqual({kind:"confirmed",status:"succeeded"});
          expect(await rpc.load(c.jobKey)).toMatchObject({kind:"terminal",job:{status:"succeeded",revision:4}});
          const stored=z.object({objectPath:z.string(),sha256:z.string(),byteLength:z.number(),mime:z.string()})
            .parse(await rpcCall("get_shopee_media_asset_context",{p_key:c.jobKey,p_claim:c.claimToken}));
          expect(stored).toMatchObject({sha256:sha(valid),byteLength:valid.length,mime:"video/mp4"});
          const path=MEDIA_BUCKET+"/"+stored.objectPath;
          const publicResponse=await fetch(base+"/storage/v1/object/public/"+path,{redirect:"error",signal:AbortSignal.timeout(10000)});
          expect(publicResponse.ok).toBe(false);
          await publicResponse.body?.cancel();
          const anonResponse=await fetch(base+"/storage/v1/object/authenticated/"+path,{redirect:"error",headers:{apikey:anon},signal:AbortSignal.timeout(10000)});
          expect(anonResponse.ok).toBe(false);
          await anonResponse.body?.cancel();
          // The same authenticated adapter used by Studio downloads must
          // deliver the exact recovered MP4, not just its registry metadata.
          const item=(await library.listHistory(workspace)).find(row=>row.jobKey===c.jobKey);
          expect(item).toMatchObject({format:"video",status:"succeeded",creditState:"captured"});
          const assetId=z.string().uuid().parse(item?.assetId);
          const attachment=await library.download(workspace,assetId);
          expect(attachment.headers.get("content-type")).toBe("video/mp4");
          expect(attachment.headers.get("cache-control")).toBe("private, no-store");
          expect(attachment.headers.get("content-disposition")).toBe('attachment; filename="luminar-'+assetId+'.mp4"');
          expect(new Uint8Array(await attachment.arrayBuffer())).toEqual(valid);
          await expect(foreignLibrary.download(workspace,assetId)).rejects.toThrow("Private media unavailable");
        }
        expect(fetcher).toHaveBeenCalledTimes(p===grok?2:3);
        console.log("Offline video pipeline: "+p+", "+(index===2?"short rejected":"8s fixture verified")+", bytes="+bytes.length+", local_ms="+Math.round(performance.now()-started));
      }
      expect(moderate).toHaveBeenCalledTimes(5);
    }finally{rmSync(dir,{recursive:true,force:true});}
  },120_000);
});
