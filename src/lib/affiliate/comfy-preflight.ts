import "server-only";
import { z } from "zod";

// Dormant local diagnostics only. No /prompt, /queue, /view, upload, model
// download, external URL, user payload, generation or billing. ComfyUI must
// be on the SAME isolated worker, not publicly reachable.
const sharedNodes = ["UNETLoader","VAELoader","CLIPTextEncode","KSampler","VAEDecode"] as const;
export const COMFY_PILOT_PROFILES = {
  image: {
    model:"FLUX.1 Schnell", width:576,height:1024,steps:4,
    nodes:[...sharedNodes,"DualCLIPLoader","EmptySD3LatentImage","SaveImage"],
    files:{
      diffusion_models:["flux1-schnell.safetensors"],
      text_encoders:["clip_l.safetensors","t5xxl_fp8_e4m3fn_scaled.safetensors"],
      vae:["ae.safetensors"]
    }
  },
  video: {
    model:"Wan2.2 TI2V 5B", width:576,height:1024,
    durationSeconds:8,fps:24,outputFrames:192,candidateLatentFrames:193,
    nodes:[...sharedNodes,"CLIPLoader","Wan22ImageToVideoLatent","CreateVideo","SaveVideo"],
    files:{
      diffusion_models:["wan2.2_ti2v_5B_fp16.safetensors"],
      text_encoders:["umt5_xxl_fp8_e4m3fn_scaled.safetensors"],
      vae:["wan2.2_vae.safetensors"]
    }
  }
} as const;
// Inventory != workflow compatibility, license audit, benchmark or approval.
// Candidate input frames (4n+1) still need GPU proof and exact 192-frame
// output normalization. No weights, graph or actual inference are installed.
type Folder = keyof typeof COMFY_PILOT_PROFILES.image.files;
const folders: Folder[] = ["diffusion_models","text_encoders","vae"];
const nodes = [...new Set([...COMFY_PILOT_PROFILES.image.nodes,...COMFY_PILOT_PROFILES.video.nodes])];
const MAX_RESPONSE = 256*1024;
const statsSchema = z.object({
  system:z.object({ram_total:z.number().int().positive().max(Number.MAX_SAFE_INTEGER)}),
  devices:z.array(z.object({
    type:z.string().max(64),
    vram_total:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
  })).max(32)
});
const namesSchema=z.array(z.string().max(1024)).max(4096);
const nodeSchema=z.object({input:z.record(z.string(),z.unknown()),output:z.array(z.unknown())});
type ProfileReport = Readonly<{model:string;missingFiles:readonly string[];missingNodes:readonly string[];inventoryComplete:boolean}>;
export type ComfyPreflightReport =
  | {status:"unavailable"}
  | {status:"inventory_report"; ramBytes:number; acceleratorReported:boolean; maxVramBytes:number;
      image:ProfileReport;video:ProfileReport;inferenceVerified:false};

function endpoint(port:number) {
  if (!Number.isInteger(port)||port<1||port>65535) throw new Error("Invalid local ComfyUI port");
  return "http://127.0.0.1:"+port;
}
async function boundedJson(response:Response):Promise<unknown> {
  if (!response.ok || !response.body || !response.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    await response.body?.cancel();
    throw new Error("Unavailable ComfyUI response");
  }
  const reader=response.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>MAX_RESPONSE)throw new Error("ComfyUI response exceeds limit");
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks,size).toString("utf8"));
  } finally {
    await reader.cancel().catch(()=>undefined);
    reader.releaseLock();
  }
}

export async function inspectLocalComfy(port=8188):Promise<ComfyPreflightReport> {
  const base=endpoint(port);
  const signal=AbortSignal.timeout(15_000);
  const get=async(path:string)=>boundedJson(await fetch(base+path,{
    method:"GET",redirect:"error",cache:"no-store",signal,headers:{Accept:"application/json"}
  }));
  try {
    const stats=statsSchema.parse(await get("/system_stats"));
    const inventory=new Map<Folder,Set<string>>();
    for(const folder of folders) inventory.set(folder,new Set(namesSchema.parse(await get("/models/"+folder))));
    const installed=new Set<string>();
    for(const node of nodes) {
      const response=z.record(z.string(),z.unknown()).parse(await get("/object_info/"+node));
      if(Object.hasOwn(response,node) && nodeSchema.safeParse(response[node]).success)installed.add(node);
    }
    const report=(kind:"image"|"video"):ProfileReport=>{
      const spec=COMFY_PILOT_PROFILES[kind];
      const missingFiles=folders.flatMap(folder=>spec.files[folder].filter(name=>!inventory.get(folder)?.has(name)).map(name=>folder+"/"+name));
      const missingNodes=spec.nodes.filter(node=>!installed.has(node));
      return {model:spec.model,missingFiles,missingNodes,inventoryComplete:!missingFiles.length&&!missingNodes.length};
    };
    const accelerators=stats.devices.filter(device=>["cuda","xpu","mps"].includes(device.type)&&device.vram_total>0);
    return {status:"inventory_report",ramBytes:stats.system.ram_total,acceleratorReported:accelerators.length>0,
      maxVramBytes:Math.max(0,...accelerators.map(device=>device.vram_total)),
      image:report("image"),video:report("video"),inferenceVerified:false};
  } catch {return {status:"unavailable"};}
}
