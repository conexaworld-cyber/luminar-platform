import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { recoverMediaJob, type MediaRecoveryPorts } from "./media-recovery";
import type { MediaVerificationPorts } from "./media-outcome-verifier";
import type { createPrivateMediaStore } from "./media-private-storage";

const MAX_VIDEO = 50 * 1024 * 1024;
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const uuid = z.string().uuid();
const id = z.string().regex(/^[A-Za-z0-9_-]{1,160}$/);
const binding = z.object({
  jobKey: digest, fingerprint: digest, workspaceId: uuid, userId: uuid, claimToken: uuid,
  provider: z.enum(["grok-imagine-video-1.5-lite", "fal-minimax-h3-max"]), requestId: id,
});
const contextSchema = binding.extend({
  format: z.literal("video"), status: z.enum(["dispatching", "reconciliation_required"]),
  revision: z.union([z.literal(2), z.literal(3)]),
}).strict().refine(c => (c.status === "dispatching") === (c.revision === 2));
const sha = (input: string | Uint8Array) => createHash("sha256").update(input).digest("hex");
const stableUuid = (hash: string) => hash.slice(0,8)+"-"+hash.slice(8,12)+"-8"+hash.slice(13,16)+"-a"+hash.slice(17,20)+"-"+hash.slice(20,32);
const videoResult = z.object({url: z.string().max(4096), content_type: z.literal("video/mp4"),
  file_size: z.number().int().positive().max(MAX_VIDEO).optional()});
type Credentials = Readonly<{grokKey?: string; falKey?: string}>;
type Storage = Pick<ReturnType<typeof createPrivateMediaStore>, "store" | "readPrivate">;

function allowedAsset(raw: string, grok: boolean) {
  const url = new URL(raw);
  const host = grok ? "vidgen.x.ai" : "v3b.fal.media";
  const prefix = grok ? "/xai-vidgen-bucket/" : "/files/";
  if (url.protocol !== "https:" || url.hostname !== host || url.port || url.username || url.password ||
      url.hash || !url.pathname.startsWith(prefix) || !url.pathname.endsWith(".mp4"))
    throw new Error("Unapproved video origin");
  return url.href;
}
async function bounded(response: Response, max: number, expected?: number): Promise<Uint8Array> {
  const length = response.headers.get("content-length");
  const n = length === null ? undefined : Number(length);
  if (!response.ok || response.redirected || !response.body ||
      (n !== undefined && (!Number.isSafeInteger(n) || n <= 0 || n > max || (expected !== undefined && n !== expected)))) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Unavailable video response");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let count = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      count += value.byteLength;
      if (count > max || (expected !== undefined && count > expected)) throw new Error("Video exceeds size limit");
      chunks.push(value);
    }
    if (!count || (n !== undefined && count !== n) || (expected !== undefined && count !== expected))
      throw new Error("Incomplete video response");
    const bytes = new Uint8Array(count);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return bytes;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function createExternalVideoPoll(ports: Readonly<{
  credentials: Credentials;
  storage: Pick<Storage,"store">;
  // Trusted, digest-bound decoder and independent content/rights review.
  inspect: MediaVerificationPorts["inspect"];
  fetcher?: typeof fetch;
}>): MediaVerificationPorts["poll"] {
  const request = ports.fetcher ?? fetch;
  async function get(url: string, authorization?: string, timeout = 5000) {
    return request(url, {method:"GET", cache:"no-store", redirect:"error", credentials:"omit",
      referrerPolicy:"no-referrer", headers: authorization ? {Authorization:authorization} : {},
      signal:AbortSignal.timeout(timeout)});
  }
  async function json(url: string, auth: string) {
    const bytes = await bounded(await get(url, auth), 256*1024);
    return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)) as unknown;
  }
  // Only call from a trusted recovery snapshot; never from client input or a webhook.
  return async raw => {
    const parsed = contextSchema.safeParse(raw);
    if (!parsed.success) throw new Error("Invalid external video context");
    const c = parsed.data;
    const b = binding.parse(c);
    const receiptId = sha(JSON.stringify(["external-video-receipt-v1",c.jobKey,c.provider,c.requestId]));
    const unknown = () => ({...b,receiptId,status:"unknown" as const});
    const pending = () => ({...b,receiptId,status:"pending" as const});
    const grok = c.provider === "grok-imagine-video-1.5-lite";
    const key = grok ? ports.credentials.grokKey : ports.credentials.falKey;
    if (!key || /\s/.test(key)) return unknown();
    const auth = (grok ? "Bearer " : "Key ") + key;
    try {
      let asset: string;
      let expected: number | undefined;
      if (grok) {
        const info = z.object({status:z.string(),request_id:id.optional(),model:z.string().optional(),
          video:z.object({url:z.string().max(4096),respect_moderation:z.boolean()}).optional()})
          .parse(await json("https://api.grok.com/v1/videos/"+c.requestId,auth));
        if (info.request_id !== undefined && info.request_id !== c.requestId) return unknown();
        if (info.status === "pending") return pending();
        if (info.status !== "done" || info.model !== c.provider || info.video?.respect_moderation !== true) return unknown();
        asset = allowedAsset(info.video.url,true);
      } else {
        const base = "https://queue.fal.run/minimax/h3-max/requests/"+c.requestId;
        const status = z.object({status:z.string(),request_id:id}).parse(await json(base+"/status",auth));
        if (status.request_id !== c.requestId) return unknown();
        if (status.status === "IN_QUEUE" || status.status === "IN_PROGRESS") return pending();
        if (status.status !== "COMPLETED") return unknown();
        const result = z.object({request_id:id.optional(),video:videoResult}).parse(await json(base,auth));
        if (result.request_id !== undefined && result.request_id !== c.requestId) return unknown();
        asset = allowedAsset(result.video.url,false);
        expected = result.video.file_size;
      }
      // Never send API credentials to the CDN or use a provider-supplied status/result URL.
      const response = await get(asset,undefined,30_000);
      if (response.headers.get("content-type")?.split(";")[0]?.trim() !== "video/mp4") {
        await response.body?.cancel().catch(() => {}); return unknown();
      }
      const bytes = await bounded(response,MAX_VIDEO,expected);
      const hash = sha(bytes);
      const facts = z.object({mime:z.literal("video/mp4"),width:z.number().int().positive().max(8192),
        height:z.number().int().positive().max(8192), durationSeconds:z.number().finite(),approved:z.literal(true)})
        .strict().parse(await ports.inspect(bytes));
      if (Math.abs(facts.durationSeconds-8)>0.1 || facts.width*16!==facts.height*9 || sha(bytes)!==hash) return unknown();
      // Replay uses a deterministic job/output address. Different bytes for
      // this same request must conflict with the immutable registry, not replace it.
      const outputId = sha(JSON.stringify(["external-video-output-v1",c.jobKey,c.provider,c.requestId]));
      const assetId = stableUuid(sha(JSON.stringify(["external-video-asset-v1",outputId,hash])));
      const manifest = {assetId,outputId,sha256:hash,byteLength:bytes.byteLength,mime:"video/mp4" as const};
      const stored = await ports.storage.store(c,manifest,bytes);
      if (stored.assetId!==assetId) return unknown();
      return {...b,receiptId,status:"succeeded" as const,outputId,sha256:hash,byteLength:bytes.byteLength,mime:"video/mp4"};
    } catch {
      // No error (including provider failure/cancelled, expiration or HTTP 404)
      // proves the absence of a billable output. Never release or re-submit.
      return unknown();
    }
  };
}

// One dormant worker attempt, no schedule or dispatch. Existing recovery
// re-reads immutable storage, runs inspection again, records CAS proof, and
// settles only against the original reservation. No default moderation approval.
export function createExternalVideoRecoveryWorker(ports: Readonly<{
  rpc: Pick<MediaRecoveryPorts,"load"|"record"|"settle">;
  storage: Storage;
  inspect: MediaVerificationPorts["inspect"];
  credentials: Credentials;
  fetcher?: typeof fetch;
}>) {
  const poll = createExternalVideoPoll(ports);
  return (jobKey: unknown) => recoverMediaJob(jobKey,{
    ...ports.rpc, verification:{poll,readPrivate:ports.storage.readPrivate,inspect:ports.inspect},
  });
}
