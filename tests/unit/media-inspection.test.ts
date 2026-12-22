import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createMediaInspector, inspectMediaBytes, MEDIA_POLICY_VERSION, type MediaModerationPort } from "@/lib/affiliate/media-inspection";

import { verifyMediaOutcome } from "@/lib/affiliate/media-outcome-verifier";

const enabled=process.env.LUMINAR_MEDIA_DECODER_CI==="yes";
describe("media inspection input boundaries",()=>{
  it("rejects empty, unsupported and oversized inputs",async()=>{
    for (const bytes of [new Uint8Array(),new Uint8Array([1,2,3,4]),new Uint8Array(50*1024*1024+1)])
      await expect(inspectMediaBytes(bytes)).rejects.toThrow("Media inspection rejected");
  });
  it("never asks moderation to approve invalid bytes",async()=>{
    const moderate=vi.fn<MediaModerationPort>();
    await expect(createMediaInspector(moderate)(new Uint8Array([1,2,3]))).rejects.toThrow();
    expect(moderate).not.toHaveBeenCalled();
  });
});

describe.skipIf(!enabled)("real FFmpeg decoder and fail-closed policy",()=>{
  let dir:string;
  let png:Uint8Array,jpeg:Uint8Array,video:Uint8Array,landscape:Uint8Array,audio:Uint8Array,short:Uint8Array;
  const fixture=(name:string,args:string[])=>{
    const path=join(dir,name);
    execFileSync("/usr/bin/ffmpeg",["-v","error","-nostdin",...args,path],{
      timeout:20_000,stdio:"pipe",env:{PATH:"/usr/bin:/bin",LANG:"C",NODE_ENV:"test"}
    });
    return new Uint8Array(readFileSync(path));
  };
  const movie=(size:string,seconds:string,extra:string[]=[])=>["-f","lavfi","-i","color=c=blue:s="+size+":r=10",...extra,
    "-t",seconds,"-c:v","libx264","-pix_fmt","yuv420p","-threads","1"];
  beforeAll(()=>{
    dir=mkdtempSync(join(tmpdir(),"luminar-decoder-fixtures-"));
    png=fixture("fixture.png",["-f","lavfi","-i","color=c=red:s=90x160","-frames:v","1","-threads","1","-c:v","png","-update","1"]);
    jpeg=fixture("fixture.jpg",["-f","lavfi","-i","color=c=red:s=90x160","-frames:v","1","-threads","1","-c:v","mjpeg","-update","1"]);
    video=fixture("portrait.mp4",movie("90x160","8"));
    short=fixture("short.mp4",movie("90x160","2"));
    landscape=fixture("landscape.mp4",movie("160x90","8"));
    audio=fixture("audio.mp4",[...movie("90x160","8",["-f","lavfi","-i","sine=frequency=440:sample_rate=44100"]),"-c:a","aac"]);
  },60_000);
  afterAll(()=>{if(dir)rmSync(dir,{recursive:true,force:true});});
  it("decodes actual PNG and JPEG",async()=>{
    expect(await inspectMediaBytes(png)).toEqual({mime:"image/png",width:90,height:160,durationSeconds:null});
    expect(await inspectMediaBytes(jpeg)).toEqual({mime:"image/jpeg",width:90,height:160,durationSeconds:null});
  },60_000);
  it("measures actual vertical video length, without inventing the product duration",async()=>{
    expect(await inspectMediaBytes(video)).toEqual({mime:"video/mp4",width:90,height:160,durationSeconds:8});
    expect(await inspectMediaBytes(short)).toEqual({mime:"video/mp4",width:90,height:160,durationSeconds:2});
  },60_000);
  it("accepts a larger vertical H.264 fixture with bounded decoder resources",async()=>{
    const bytes=fixture("larger.mp4",movie("432x768","8"));
    try {
      expect(await inspectMediaBytes(bytes)).toEqual({mime:"video/mp4",width:432,height:768,durationSeconds:8});
    } catch (error) {
      // Diagnostics restricted to this locally generated color fixture.
      const file=join(dir,"larger.mp4");
      const input=["-max_alloc","67108864","-max_pixels","16777216","-protocol_whitelist","file","-threads","1","-err_detect","crccheck+explode","-f","mov","-enable_drefs","0","-use_absolute_path","0"];
      const probe=[ "-v","error",...input,"-show_frames","-show_entries","frame=width,height:stream=codec_type,codec_name,width,height,sample_aspect_ratio,duration,nb_frames:stream_side_data=side_data_type:stream_tags=rotate:format=duration","-of","json",file];
      const decode=["-v","error","-nostdin","-xerror",...input,"-i",file,"-map","0:v:0","-an","-sn","-dn","-threads","1","-filter_threads","1","-fps_mode","passthrough","-frames:v","601","-t","13","-progress","pipe:1","-f","null","-"];
      for (const [binary,args] of [["ffprobe",probe],["ffmpeg",decode]] as const) {
        try {
          const output=execFileSync("/usr/bin/prlimit",["--as=1073741824","--cpu=15","--nofile=64","--fsize=0","--core=0","--","/usr/bin/"+binary,...args],{cwd:dir,env:{PATH:"/usr/bin:/bin",LANG:"C",LC_ALL:"C",NODE_ENV:"production"},timeout:20000,maxBuffer:256*1024,encoding:"utf8",stdio:["ignore","pipe","pipe"]});
          console.log("Synthetic decoder diagnostic "+binary, binary==="ffprobe"?JSON.stringify(JSON.parse(output).streams):output.trim().split(/\r?\n/).slice(-14).join(";"));
        } catch (failure) {
          const detail=failure as {status?:number;signal?:string;stderr?:string};
          console.log("Synthetic decoder diagnostic "+binary,detail.status,detail.signal,String(detail.stderr??"").replaceAll(dir,"<fixture>").slice(0,1000));
        }
      }
      throw error;
    }
  },60_000);
  it("rejects landscape and audio streams outside the pilot policy",async()=>{
    await expect(inspectMediaBytes(landscape)).rejects.toThrow();
    await expect(inspectMediaBytes(audio)).rejects.toThrow();
  },60_000);
  it("rejects truncated media, corrupt CRC and appended data",async()=>{
    const corrupt=Buffer.from(png);
    const idat=corrupt.indexOf(Buffer.from("IDAT"));
    expect(idat).toBeGreaterThan(0);
    corrupt[idat+4]^=255;
    for(const bytes of [png.slice(0,-8),corrupt,Buffer.concat([png,Buffer.from("junk")]),video.slice(0,-40),Buffer.concat([video,Buffer.from("junk")])])
      await expect(inspectMediaBytes(bytes)).rejects.toThrow();
  },60_000);
  it("requires exact digest, version, rights and content approval",async()=>{
    const digest=createHash("sha256").update(png).digest("hex");
    const report={sha256:digest,policyVersion:MEDIA_POLICY_VERSION,content:"approved",rights:"confirmed"};
    const moderate=vi.fn<MediaModerationPort>(async()=>report);
    expect(await createMediaInspector(moderate)(png)).toEqual({mime:"image/png",width:90,height:160,durationSeconds:null,approved:true});
    expect(moderate).toHaveBeenCalledWith(expect.objectContaining({sha256:digest,policyVersion:MEDIA_POLICY_VERSION,
      facts:{mime:"image/png",width:90,height:160,durationSeconds:null}}));
    for(const decision of [{...report,sha256:"0".repeat(64)},{...report,policyVersion:"old"},{...report,rights:"unknown"},{...report,content:"blocked"},null]) {
      await expect(createMediaInspector(async()=>decision)(png)).rejects.toThrow();
    }
  },60_000);
  it("connects real inspection to the outcome verifier without approving the wrong duration",async()=>{
    const binding={jobKey:"a".repeat(64),fingerprint:"b".repeat(64),
      workspaceId:"11111111-1111-4111-8111-111111111111",userId:"22222222-2222-4222-8222-222222222222",
      claimToken:"33333333-3333-4333-8333-333333333333",provider:"synthetic",requestId:"fixture-1"};
    const context={...binding,status:"dispatching",revision:2,format:"video"};
    async function verify(bytes:Uint8Array,allow:boolean) {
      return verifyMediaOutcome(context,{
        poll:async()=>({...binding,receiptId:"receipt-1",status:"succeeded",outputId:"output-1",
          sha256:createHash("sha256").update(bytes).digest("hex"),byteLength:bytes.byteLength,mime:"video/mp4"}),
        readPrivate:async()=>({jobKey:binding.jobKey,workspaceId:binding.workspaceId,userId:binding.userId,
          outputId:"output-1",assetId:"44444444-4444-4444-8444-444444444444",isPrivate:true,immutable:true,bytes}),
        inspect:createMediaInspector(async request=>({sha256:request.sha256,policyVersion:MEDIA_POLICY_VERSION,
          content:allow?"approved":"blocked",rights:"confirmed"}))
      });
    }
    expect((await verify(video,true)).kind).toBe("verified");
    expect(await verify(short,true)).toEqual({kind:"deferred",reason:"inspection_failed"});
    expect(await verify(video,false)).toEqual({kind:"deferred",reason:"inspection_failed"});
  },60_000);
  it("fails closed when moderation errors or mutates bytes",async()=>{
    await expect(createMediaInspector(async()=>{throw new Error("offline");})(png)).rejects.toThrow();
    await expect(createMediaInspector(async request=>{
      request.bytes[0]=0;
      return {sha256:request.sha256,policyVersion:MEDIA_POLICY_VERSION,content:"approved",rights:"confirmed"};
    })(png)).rejects.toThrow();
  },60_000);
});
