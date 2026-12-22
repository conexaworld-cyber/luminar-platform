import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COMFY_PILOT_PROFILES,inspectLocalComfy } from "@/lib/affiliate/comfy-preflight";

const MiB=1024*1024;
const profiles=COMFY_PILOT_PROFILES;
const modelFiles={
  diffusion_models:[...profiles.image.files.diffusion_models,...profiles.video.files.diffusion_models],
  text_encoders:[...profiles.image.files.text_encoders,...profiles.video.files.text_encoders],
  vae:[...profiles.image.files.vae,...profiles.video.files.vae]
};
const nodeNames=new Set<string>([...profiles.image.nodes,...profiles.video.nodes]);
const stats={system:{ram_total:32*1024*MiB},devices:[{type:"cuda",vram_total:12*1024*MiB}]};
function mockData(path:string) {
  if(path==="/system_stats")return stats;
  if(path.startsWith("/models/"))return modelFiles[path.slice(8) as keyof typeof modelFiles];
  const name=path.slice(13);
  return nodeNames.has(name)?{[name]:{input:{},output:[]}}:{};
}
let server:Server|undefined;
afterEach(async()=>{
  vi.unstubAllGlobals();
  if(server){const closing=server;server=undefined;await new Promise<void>((resolve,reject)=>{
    closing.close(error=>error?reject(error):resolve());closing.closeAllConnections();
  });}
});
describe("dormant local ComfyUI inventory",()=>{
  it("preserves the product contract without asserting actual inference",()=>{
    expect(profiles.video.durationSeconds).toBe(8);
    expect(profiles.video.width*16).toBe(profiles.video.height*9);
    expect(profiles.video.outputFrames/profiles.video.fps).toBe(8);
  });
  it("queries an actual loopback HTTP fixture exclusively with GET, never submits a prompt",async()=>{
    const requests:string[]=[];
    server=createServer((req,res)=>{
      requests.push(req.method+" "+req.url);
      res.setHeader("Content-Type","application/json");
      res.end(JSON.stringify(mockData(req.url!)));
    });
    await new Promise<void>(resolve=>server!.listen(0,"127.0.0.1",resolve));
    const address=server.address();
    if(!address||typeof address==="string") throw new Error("No loopback address");
    expect(await inspectLocalComfy(address.port)).toEqual({status:"inventory_report",ramBytes:stats.system.ram_total,
      acceleratorReported:true,maxVramBytes:12*1024*MiB,
      image:{model:"FLUX.1 Schnell",inventoryComplete:true,missingFiles:[],missingNodes:[]},
      video:{model:"Wan2.2 TI2V 5B",inventoryComplete:true,missingFiles:[],missingNodes:[]},inferenceVerified:false});
    expect(requests.length).toBe(4+nodeNames.size);
    expect(requests.every(x=>/^GET \/(system_stats$|models\/|object_info\/)/.test(x))).toBe(true);
  });
  it("operator CLI prints an inventory without claiming generation and no prompt call",async()=>{
    server=createServer((req,res)=>{
      expect(req.method).toBe("GET");
      res.setHeader("Content-Type","application/json");
      res.end(JSON.stringify(mockData(req.url!)));
    });
    await new Promise<void>(resolve=>server!.listen(0,"127.0.0.1",resolve));
    const address=server.address();
    if(!address||typeof address==="string") throw new Error("No loopback address");
    const result=await promisify(execFile)(process.execPath,["--conditions=react-server","--experimental-strip-types",
      "scripts/comfy-preflight.mjs",String(address.port)],{timeout:20_000,maxBuffer:64*1024,encoding:"utf8"});
    expect(JSON.parse(result.stdout)).toMatchObject({status:"inventory_report",inferenceVerified:false,
      image:{inventoryComplete:true},video:{inventoryComplete:true}});
  },25_000);
  it("reports missing weights, native nodes and absence of GPU without declaring readiness",async()=>{
    vi.stubGlobal("fetch",vi.fn(async(url:string)=> {
      const path=new URL(url).pathname;
      const data=path==="/system_stats"?{system:stats.system,devices:[{type:"cpu",vram_total:0}]}:
        path==="/models/diffusion_models"?["flux1-schnell.safetensors"]:
        path==="/object_info/SaveVideo"?{}:mockData(path);
      return Response.json(data);
    }));
    const result=await inspectLocalComfy();
    expect(result).toMatchObject({status:"inventory_report",acceleratorReported:false,maxVramBytes:0,
      image:{inventoryComplete:true},video:{inventoryComplete:false,missingNodes:["SaveVideo"],
        missingFiles:["diffusion_models/wan2.2_ti2v_5B_fp16.safetensors"]},inferenceVerified:false});
  });
  it.each([0,-1,65536,NaN,8188.5])("rejects invalid port %s before fetch",async port=>{
    const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
    await expect(inspectLocalComfy(port)).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("never follows redirect or retries unknown worker",async()=>{
    const fetcher=vi.fn(async()=>new Response(null,{status:302,headers:{Location:"https://example.invalid/"}}));
    vi.stubGlobal("fetch",fetcher);
    expect(await inspectLocalComfy()).toEqual({status:"unavailable"});
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("http://127.0.0.1:8188/system_stats",expect.objectContaining({method:"GET",redirect:"error",cache:"no-store"}));
  });
  it("fails closed on malformed inventory, oversized response and network error",async()=>{
    for(const fetcher of [vi.fn(async()=>Response.json({system:{ram_total:"unknown"}})),
      vi.fn(async()=>new Response("x".repeat(256*1024+1),{headers:{"Content-Type":"application/json"}})),
      vi.fn(async()=>{throw new Error("offline");})]){
      vi.stubGlobal("fetch",fetcher);
      expect(await inspectLocalComfy()).toEqual({status:"unavailable"});
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  });
});
