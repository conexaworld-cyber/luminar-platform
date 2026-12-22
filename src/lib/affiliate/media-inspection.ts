import "server-only";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import type { MediaVerificationPorts } from "./media-outcome-verifier";

const run = promisify(execFile);
const MiB = 1024 * 1024;
const maxPixels = 16 * MiB;
const MAX_FRAMES = 600;
type Mime = "image/png" | "image/jpeg" | "video/mp4";
export type MediaFacts = Readonly<{mime: Mime; width: number; height: number; durationSeconds: number | null}>;
const rejected = () => new Error("Media inspection rejected");
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

function detect(bytes: Uint8Array): Mime {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (b.length >= 20 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
    // Reject animated PNG and trailing data rather than inspecting only frame 1.
    let pos = 8;
    while (pos + 12 <= b.length) {
      const n = b.readUInt32BE(pos), type = b.toString("ascii",pos+4,pos+8);
      if (n > b.length-pos-12 || ["acTL","fcTL","fdAT"].includes(type)) throw rejected();
      pos += n+12;
      if (type === "IEND") {
        if (n !== 0 || pos !== b.length) throw rejected();
        return "image/png";
      }
    }
    throw rejected();
  }
  if (b.length >= 4 && b[0] === 255 && b[1] === 216 && b[2] === 255 &&
      b[b.length-2] === 255 && b[b.length-1] === 217) return "image/jpeg";
  if (b.length >= 16 && b.toString("ascii",4,8) === "ftyp") {
    // FFmpeg can play some truncated MP4s; validate the complete top-level
    // container before decoding. Pilot accepts only ordinary, nonfragmented
    // MP4 with explicit 32-bit box lengths (50 MiB ceiling).
    let pos=0, headers=0, metadata=0, payload=0;
    while (pos+8<=b.length) {
      const size=b.readUInt32BE(pos), type=b.toString("ascii",pos+4,pos+8);
      if (size<8 || size>b.length-pos || !["ftyp","free","skip","wide","moov","mdat"].includes(type)) throw rejected();
      if (type==="ftyp") { if (pos!==0 || size<16) throw rejected(); headers++; }
      if (type==="moov") metadata++;
      if (type==="mdat") { if (size===8) throw rejected(); payload++; }
      pos+=size;
    }
    if (pos!==b.length || headers!==1 || metadata!==1 || payload!==1) throw rejected();
    return "video/mp4";
  }
  throw rejected();
}
const dimension = z.number().int().positive().max(8192);
const frame = z.object({width:dimension,height:dimension});
const probeSchema = z.object({
  streams: z.array(z.object({
    codec_type:z.literal("video"),codec_name:z.string(),width:dimension,height:dimension,
    sample_aspect_ratio:z.string().optional(),duration:z.string().optional(),nb_frames:z.string().optional(),
    side_data_list:z.array(z.object({side_data_type:z.string().optional()})).optional(),
    tags:z.object({rotate:z.string().optional()}).optional()
  })).length(1),
  frames:z.array(frame).min(1).max(MAX_FRAMES),
  format:z.object({duration:z.string().optional()})
});

// Run only on a dedicated Linux worker/CI, NOT a Next route or shared hosting.
// These process limits are defense in depth, not a complete security sandbox.
// Deployment still requires a patched decoder, networkless least-privilege
// container, aggregate limits, concurrency quota and operational review.
async function tool(binary: "ffprobe"|"ffmpeg", args: string[], cwd: string) {
  try {
    const result = await run("/usr/bin/prlimit", [
      "--as=1073741824","--cpu=15","--nofile=64","--fsize=0","--core=0","--",
      "/usr/bin/"+binary,...args
    ], {cwd,env:{PATH:"/usr/bin:/bin",LANG:"C",LC_ALL:"C",NODE_ENV:"production"},timeout:20_000,
      killSignal:"SIGKILL",maxBuffer:256*1024,encoding:"utf8",windowsHide:true});
    if (result.stderr.trim()) throw rejected();
    return result.stdout;
  } catch { throw rejected(); } // Never forward raw decoder diagnostics or file paths.
}
export async function inspectMediaBytes(input: Uint8Array): Promise<MediaFacts> {
  if (process.platform !== "linux" || !(input instanceof Uint8Array) ||
      !input.byteLength || input.byteLength > 50*MiB) throw rejected();
  const bytes = new Uint8Array(input);
  const mime = detect(bytes);
  const video = mime === "video/mp4";
  if (!video && bytes.byteLength > 10*MiB) throw rejected();
  const dir = await mkdtemp(join(tmpdir(),"luminar-inspect-"));
  try {
    const file = join(dir,"input");
    await writeFile(file,bytes,{flag:"wx",mode:0o600});
    const demuxer = video ? "mov" : mime === "image/png" ? "png_pipe" : "jpeg_pipe";
    const inputOptions = ["-max_alloc","67108864","-max_pixels",String(maxPixels),"-protocol_whitelist","file",
      "-threads","1","-err_detect","crccheck+explode","-f",demuxer,
      ...(video ? ["-enable_drefs","0","-use_absolute_path","0"] : [])];
    const response = await tool("ffprobe",["-v","error",...inputOptions,
      "-show_frames","-show_entries",
      "frame=width,height:stream=codec_type,codec_name,width,height,sample_aspect_ratio,duration,nb_frames:stream_side_data=side_data_type:stream_tags=rotate:format=duration",
      "-of","json",file],dir);
    const parsed=probeSchema.safeParse(JSON.parse(response));
    if (!parsed.success) throw rejected();
    const {streams:[s],frames,format}=parsed.data;
    if (s.width*s.height > maxPixels || frames.some(f=>f.width!==s.width || f.height!==s.height) ||
      s.side_data_list?.some(d=>d.side_data_type==="Display Matrix") || s.tags?.rotate!==undefined ||
      s.codec_name!==(video?"h264":mime==="image/png"?"png":"mjpeg")) throw rejected();
    // Only silent H.264 and single-frame PNG/JPEG are accepted in this pilot.
    // Audio and other streams require an explicit future moderation contract.
    let durationSeconds: number | null = null;
    if (video) {
      const duration=Number(s.duration), container=Number(format.duration);
      if (!s.duration || !format.duration || !Number.isFinite(duration) || !Number.isFinite(container) ||
        duration<=0 || duration>12 || Math.abs(duration-container)>0.05 ||
        s.sample_aspect_ratio!=="1:1" || s.width*16!==s.height*9 ||
        Number(s.nb_frames)!==frames.length || frames.length/duration>60) throw rejected();
      durationSeconds=duration;
    } else if (frames.length!==1) throw rejected();
    const progress=await tool("ffmpeg",["-v","error","-nostdin","-xerror",...inputOptions,"-i",file,
      "-map","0:v:0","-an","-sn","-dn","-threads","1","-filter_threads","1",
      "-fps_mode","passthrough","-frames:v",String(MAX_FRAMES+1),"-t","13","-progress","pipe:1","-f","null","-"],dir);
    const final=progress.trim().split(/\r?\n/);
    const framesDecoded=Number(final.filter(x=>x.startsWith("frame=")).at(-1)?.slice(6));
    const timeUs=Number(final.filter(x=>x.startsWith("out_time_us=")).at(-1)?.slice(12));
    if (final.at(-1)!=="progress=end" || framesDecoded!==frames.length ||
      (video && (!Number.isFinite(timeUs) || Math.abs(timeUs/1e6-durationSeconds!)>0.05))) throw rejected();
    return Object.freeze({mime,width:s.width,height:s.height,durationSeconds});
  } catch { throw rejected(); }
  finally { await rm(dir,{recursive:true,force:true}); }
}

export const MEDIA_POLICY_VERSION = "luminar-media-policy-v1";
const approval=z.object({
  sha256:z.string().regex(/^[a-f0-9]{64}$/),policyVersion:z.literal(MEDIA_POLICY_VERSION),
  content:z.literal("approved"),rights:z.literal("confirmed")
}).strict();
export type MediaModerationPort = (request: Readonly<{bytes:Uint8Array; sha256:string; facts:MediaFacts;
  policyVersion:typeof MEDIA_POLICY_VERSION; signal:AbortSignal}>)=>Promise<unknown>;

// Policy is deliberately fail-closed: a technical decode is NOT moderation,
// rights verification or permission to charge. A trusted, versioned review
// port must approve the precise byte digest. No default allow or paid adapter.
export function createMediaInspector(moderate: MediaModerationPort): MediaVerificationPorts["inspect"] {
  return async input=>{
    if (!(input instanceof Uint8Array) || !input.byteLength || input.byteLength>50*MiB) throw rejected();
    const bytes=new Uint8Array(input);
    const facts=await inspectMediaBytes(bytes);
    const hash=sha256(bytes);
    const controller=new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result=await Promise.race([
        moderate({bytes,sha256:hash,facts,policyVersion:MEDIA_POLICY_VERSION,signal:controller.signal}),
        new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(rejected());},10_000);})
      ]);
      const parsed=approval.safeParse(result);
      if (!parsed.success || parsed.data.sha256!==hash || sha256(bytes)!==hash || sha256(input)!==hash) throw rejected();
      return {...facts,approved:true as const};
    } catch { throw rejected(); } finally { clearTimeout(timer); }
  };
}
