import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { MediaDeliveryBusyError, MediaDownloadLimitError } from "./media-library-errors";
import { z } from "zod";
import { CREATION_HISTORY_LIMIT, creationHistoryItem } from "./media-creation-history";
import type { MediaVerificationContext, MediaVerificationPorts } from "./media-outcome-verifier";

// Private, service-only bucket; provision separately through Storage API.
// No request body can select the bucket, project, URL or object path.
export const MEDIA_BUCKET = "luminar-affiliate-media-private";
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const uuid = z.string().uuid().transform(v => v.toLowerCase());
const opaque = z.string().regex(/^[A-Za-z0-9_.:-]{1,160}$/);
const mime = z.enum(["image/png", "image/jpeg", "video/mp4"]);
const context = z.object({
  jobKey: digest, fingerprint: digest, workspaceId: uuid, userId: uuid, claimToken: uuid,
  provider: opaque, requestId: opaque, status: z.enum(["dispatching", "reconciliation_required"]),
  revision: z.union([z.literal(2), z.literal(3)]), format: z.enum(["image", "video"])
}).strict().refine(c => (c.status === "dispatching") === (c.revision === 2));
const manifest = z.object({assetId: uuid, outputId: opaque, sha256: digest, byteLength: z.number().int().positive(), mime}).strict();
const registered = manifest.extend({jobKey: digest, workspaceId: uuid, userId: uuid, objectPath: z.string().max(300)}).strict();
type Context = z.infer<typeof context>;
type Manifest = z.infer<typeof manifest>;
const limit = (c: Context) => c.format === "image" ? 10 * 1024 * 1024 : 50 * 1024 * 1024;
const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
function pathFor(c: Context, m: Manifest) {
  if (m.byteLength > limit(c) || (c.format === "image" ? !m.mime.startsWith("image/") : m.mime !== "video/mp4"))
    throw new Error("Invalid media format or size");
  const ext = m.mime === "image/png" ? "png" : m.mime === "image/jpeg" ? "jpg" : "mp4";
  return [c.workspaceId, c.userId, c.jobKey, m.sha256 + "." + ext].join("/");
}
function validBytes(bytes: Uint8Array, m: Manifest) {
  return bytes.byteLength === m.byteLength && hash(bytes) === m.sha256;
}
function sameContext(a: Context, b: Context) {
  return a.jobKey === b.jobKey && a.fingerprint === b.fingerprint && a.workspaceId === b.workspaceId &&
    a.userId === b.userId && a.claimToken === b.claimToken && a.provider === b.provider &&
    a.requestId === b.requestId && a.revision === b.revision && a.status === b.status && a.format === b.format;
}
function sameManifest(a: Manifest, b: Manifest) {
  return a.assetId === b.assetId && a.outputId === b.outputId && a.sha256 === b.sha256 &&
    a.byteLength === b.byteLength && a.mime === b.mime;
}

// Stream into an exactly bounded buffer. Content-Length alone is untrusted.
// Never return partial data or follow redirects; abort on timeout/oversize.
async function readBounded(response: Response, expected: number): Promise<Uint8Array> {
  const length = response.headers.get("content-length");
  if (!response.ok || !response.body || (length !== null && Number(length) !== expected)) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Private media unavailable");
  }
  const reader = response.body.getReader();
  const bytes = new Uint8Array(expected);
  let offset = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      if (offset + value.byteLength > expected) throw new Error("Private media exceeds expected size");
      bytes.set(value, offset);
      offset += value.byteLength;
    }
    if (offset !== expected) throw new Error("Private media size mismatch");
    return bytes;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// Trusted server configuration only. This module has no client endpoint,
// default credentials, dispatch, signed URL, deletion or update operation.
export function createPrivateMediaStore(config: Readonly<{projectUrl: string; serviceCredential: string}>) {
  const origin = new URL(config.projectUrl);
  const local = origin.protocol === "http:" && ["127.0.0.1", "localhost"].includes(origin.hostname);
  if ((!local && origin.protocol !== "https:") || origin.username || origin.password ||
    origin.pathname !== "/" || origin.search || origin.hash || !config.serviceCredential)
    throw new Error("Invalid private storage configuration");
  const credential = config.serviceCredential;
  const auth: Record<string, string> = {apikey: credential};
  // Modern secret key goes only in apikey; legacy service-role JWT also
  // authenticates via Authorization. Never use browser credentials.
  if (!credential.startsWith("sb_secret_")) auth.Authorization = "Bearer " + credential;
  const request = (path: string, init: RequestInit = {}) => fetch(origin.origin + path, {
    ...init, headers: {...auth, ...init.headers}, redirect: "error", cache: "no-store",
    signal: AbortSignal.timeout(30_000)
  });
  const rpc = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    const r = await request("/rest/v1/rpc/" + name, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(args)});
    if (!r.ok) { await r.body?.cancel(); throw new Error("Private media registry request failed"); }
    return r.json();
  };
  async function privateBucket() {
    const r = await request("/storage/v1/bucket/" + MEDIA_BUCKET);
    if (!r.ok) { await r.body?.cancel(); throw new Error("Private media bucket unavailable"); }
    const parsed = z.object({id: z.literal(MEDIA_BUCKET), public: z.literal(false)}).safeParse(await r.json());
    if (!parsed.success) throw new Error("Media bucket is not private");
  }
  const object = (path: string) => MEDIA_BUCKET + "/" + path;
  async function read(path: string, m: Manifest) {
    const r = await request("/storage/v1/object/authenticated/" + object(path));
    if (r.headers.get("content-type")?.split(";")[0]?.trim() !== m.mime) {
      await r.body?.cancel(); throw new Error("Private media MIME mismatch");
    }
    const bytes = await readBounded(r, m.byteLength);
    if (!validBytes(bytes, m)) throw new Error("Private media digest mismatch");
    return bytes;
  }
  async function durableContext(raw: unknown) {
    const c = context.parse(raw);
    const actual = context.parse(await rpc("get_shopee_media_verification_context", {p_key: c.jobKey, p_claim: c.claimToken}));
    if (!sameContext(c, actual)) throw new Error("Media verification context changed");
    return actual;
  }
  async function registry(c: Context) {
    const raw = await rpc("get_shopee_media_asset_context", {p_key: c.jobKey, p_claim: c.claimToken});
    if (raw === null) return null;
    const a = registered.parse(raw);
    if (a.jobKey !== c.jobKey || a.workspaceId !== c.workspaceId || a.userId !== c.userId || a.objectPath !== pathFor(c, a))
      throw new Error("Private media registry binding mismatch");
    return a;
  }
  async function store(rawContext: unknown, rawManifest: unknown, input: Uint8Array) {
    const c = await durableContext(rawContext);
    const m = manifest.parse(rawManifest);
    const path = pathFor(c, m);
    if (!(input instanceof Uint8Array) || input.byteLength !== m.byteLength || input.byteLength > limit(c))
      throw new Error("Invalid media input");
    const bytes = new Uint8Array(input);
    if (!validBytes(bytes, m)) throw new Error("Media input digest mismatch");
    await privateBucket();
    const existing = await registry(c);
    if (existing && !sameManifest(existing, m)) throw new Error("Media registry conflict");
    if (!existing) {
      // Upload exactly once per content address; no upsert. On any ambiguous
      // response, read back this exact object, never overwrite or delete it.
      try {
        const r = await request("/storage/v1/object/" + object(path), {
          method: "POST", headers: {"Content-Type": m.mime, "x-upsert": "false", "Cache-Control": "no-store"},
          body: bytes
        });
        await r.body?.cancel();
      } catch { /* upload might have succeeded before a lost response */ }
    }
    await read(path, m);
    // A lost upload/registration response is safe to retry: the immutable
    // address and original manifest must match. DB enforces the claim/CAS.
    const result = await rpc("register_shopee_media_asset", {
      p_key: c.jobKey, p_revision: c.revision, p_claim: c.claimToken, p_asset: m.assetId,
      p_output: m.outputId, p_sha: m.sha256, p_bytes: m.byteLength, p_mime: m.mime
    });
    if (result !== path) throw new Error("Unexpected media registration path");
    return {assetId: m.assetId, objectPath: path};
  }
  const readPrivate: MediaVerificationPorts["readPrivate"] = async (rawContext: Readonly<MediaVerificationContext>, outputId, maxBytes) => {
    const c = await durableContext(rawContext);
    const a = await registry(c);
    if (!a || a.outputId !== outputId || !Number.isSafeInteger(maxBytes) || maxBytes <= 0 || a.byteLength > Math.min(limit(c), maxBytes))
      throw new Error("Registered media unavailable");
    await privateBucket();
    const bytes = await read(a.objectPath, a);
    return {jobKey: c.jobKey, workspaceId: c.workspaceId, userId: c.userId, outputId: a.outputId,
      assetId: a.assetId, isPrivate: true, immutable: true, bytes};
  };
  return {store, readPrivate};
}


// Private library coordinator. Use the CURRENT authenticated JWT for each
// descriptor call, never a service JWT or client-supplied asset manifest.
// The privileged read is exact, bounded and verified; authorization is checked
// again immediately before returning bytes. No signed URLs or live route.
const libraryDescriptor=z.object({assetId:uuid,workspaceId:uuid,userId:uuid,jobKey:digest,sha256:digest,
  byteLength:z.number().int().positive().max(52428800),mime}).strict()
  .refine(a=>a.mime==="video/mp4"||a.byteLength<=10485760);
const libraryItem=z.object({assetId:uuid,productName:z.string().min(1).max(100),mime,
  byteLength:z.number().int().positive().max(52428800),registeredAt:z.iso.datetime({offset:true})}).strict();
const libraryCursor=z.object({registeredAt:z.iso.datetime({offset:true}),assetId:uuid}).strict().nullable();
// Retain the exact slot until the application body is drained or cancelled.
 // This measures application delivery, not last-byte receipt by the client:
 // Next/proxies/OS may buffer downstream after the stream is consumed.
function deliveryBody(bytes: Uint8Array, release: () => Promise<void>): ReadableStream<Uint8Array> {
  let payload: Uint8Array | null = bytes;
  let offset = 0;
  let cancelled = false;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!payload || cancelled) return;
      const end = Math.min(offset + 64 * 1024, payload.byteLength);
      controller.enqueue(payload.slice(offset, end));
      offset = end;
      if (offset === payload.byteLength) {
        payload = null;
        await release();
        if (!cancelled) controller.close();
      }
    },
    async cancel() { cancelled = true; payload = null; await release(); }
  }, { highWaterMark: 0 });
}

export function createPrivateMediaLibrary(config:Readonly<{projectUrl:string;publishableKey:string;accessToken:string;serviceCredential:string}>) {
  const origin=new URL(config.projectUrl);
  if((origin.protocol!=="https:"&&!(origin.protocol==="http:"&&["127.0.0.1","localhost"].includes(origin.hostname)))||
    origin.pathname!=="/"||origin.username||origin.password||origin.search||origin.hash||
    [config.publishableKey,config.accessToken,config.serviceCredential].some(v=>!v||/\s/.test(v))||
    config.publishableKey.startsWith("sb_secret_")||config.publishableKey===config.serviceCredential||
    config.accessToken===config.serviceCredential)throw new Error("Invalid media library configuration");
  const sessionHeaders={apikey:config.publishableKey,Authorization:"Bearer "+config.accessToken,"Content-Type":"application/json"};
  const serviceHeaders:Record<string,string>={apikey:config.serviceCredential};
  if(!config.serviceCredential.startsWith("sb_secret_"))serviceHeaders.Authorization="Bearer "+config.serviceCredential;
  const request=(path:string,init:RequestInit)=>fetch(origin.origin+path,{...init,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30_000)});
  async function userRpc(name:string,body:object){
    const response=await request("/rest/v1/rpc/"+name,{method:"POST",headers:sessionHeaders,body:JSON.stringify(body)});
    if(!response.ok||response.redirected){await response.body?.cancel().catch(()=>{});throw new Error("Media library unavailable");}
    return response.json() as Promise<unknown>;
  }
  async function slotRpc(name:string,user:string,token:string) {
    const response=await request("/rest/v1/rpc/"+name,{method:"POST",
      headers:{...serviceHeaders,"Content-Type":"application/json"},body:JSON.stringify({p_user:user,p_token:token})});
    if(!response.ok||response.redirected){await response.body?.cancel().catch(()=>{});throw new Error("Private delivery unavailable");}
    return z.boolean().parse(await response.json());
  }
  async function descriptor(workspace:string,asset:string){
    const parsed=libraryDescriptor.parse(await userRpc("get_shopee_media_library_asset",{p_workspace:workspace,p_asset:asset}));
    if(parsed.workspaceId!==workspace||parsed.assetId!==asset)throw new Error("Media library unavailable");
    return parsed;
  }
  return {
    async list(rawWorkspace:unknown,rawCursor:unknown=null,rawLimit:unknown=20,rawKind:unknown="todos"){
      const workspace=uuid.parse(rawWorkspace),cursor=libraryCursor.parse(rawCursor),limit=z.number().int().min(1).max(50).parse(rawLimit);
      const kind=z.enum(["todos","imagens","videos"]).parse(rawKind);
      const rows=z.array(libraryItem).max(limit).parse(await userRpc("list_shopee_media_library",{
        p_workspace:workspace,p_before:cursor?.registeredAt??null,p_before_id:cursor?.assetId??null,p_limit:limit,p_kind:kind}));
      if(rows.some(r=>kind==="videos"?r.mime!=="video/mp4":kind==="imagens"?r.mime==="video/mp4":false)||new Set(rows.map(r=>r.assetId)).size!==rows.length)throw new Error("Media library unavailable");
      return rows;
    },
    async listHistory(rawWorkspace:unknown){
      const workspace=uuid.parse(rawWorkspace);
      const rows=z.array(creationHistoryItem).max(CREATION_HISTORY_LIMIT).parse(await userRpc("list_shopee_media_creation_history",{
        p_workspace:workspace,p_limit:CREATION_HISTORY_LIMIT}));
      const assets=rows.flatMap(r=>r.assetId===null?[]:[r.assetId]);
      if(new Set(rows.map(r=>r.jobKey)).size!==rows.length||new Set(assets).size!==assets.length)throw new Error("Media history unavailable");
      return rows;
    },
    async download(rawWorkspace:unknown,rawAsset:unknown):Promise<Response>{
      let release: (()=>Promise<void>)|undefined;
      let handedOff=false;
      try{
        const workspace=uuid.parse(rawWorkspace),asset=uuid.parse(rawAsset);
        const a=await descriptor(workspace,asset);
        const token=randomUUID();
        // Only the trusted adapter may acquire/release a slot. If the
        // acquisition acknowledgement is ambiguous, do not start I/O or
        // attempt to recycle a possibly committed slot automatically.
        if(!await slotRpc("acquire_shopee_media_delivery_slot",a.userId,token))throw new MediaDeliveryBusyError();
        let releasePromise:Promise<void>|undefined;
        release=()=>releasePromise??=slotRpc("release_shopee_media_delivery_slot",a.userId,token)
          .then(ok=>{if(!ok)throw new Error("Private delivery release uncertain");})
          .catch(()=>{ /* fail closed: a possibly held slot is never reused by age */ });
        // Reserve the exact registered byte allowance before any privileged
        // Storage request. An uncertain RPC response fails closed, no retry.
        const admission=z.enum(["allowed","limited","denied"]).parse(await userRpc("admit_shopee_media_library_download",{p_workspace:workspace,p_asset:asset}));
        if(admission==="limited")throw new MediaDownloadLimitError();
        if(admission!=="allowed")throw new Error("Private media unavailable");
        const bucket=await request("/storage/v1/bucket/"+MEDIA_BUCKET,{headers:serviceHeaders});
        if(!bucket.ok||bucket.redirected){await bucket.body?.cancel().catch(()=>{});throw new Error("Private bucket unavailable");}
        z.object({id:z.literal(MEDIA_BUCKET),public:z.literal(false)}).parse(await bucket.json());
        const ext=a.mime==="image/png"?"png":a.mime==="image/jpeg"?"jpg":"mp4";
        const path=[a.workspaceId,a.userId,a.jobKey,a.sha256+"."+ext].join("/");
        const response=await request("/storage/v1/object/authenticated/"+MEDIA_BUCKET+"/"+path,{headers:serviceHeaders});
        if(response.redirected||response.headers.get("content-type")?.split(";")[0]?.trim()!==a.mime){
          await response.body?.cancel().catch(()=>{});throw new Error("Private media unavailable");
        }
        const bytes=await readBounded(response,a.byteLength);
        if(hash(bytes)!==a.sha256)throw new Error("Private media unavailable");
        // Revocation during I/O is checked before release; already downloaded
        // bytes cannot be recalled. Never cache authorization or output.
        const current=await descriptor(workspace,asset);
        if(JSON.stringify(current)!==JSON.stringify(a))throw new Error("Private media unavailable");
        const result=new Response(deliveryBody(bytes,release),{headers:{"Content-Type":a.mime,"Content-Length":String(a.byteLength),
          "Content-Disposition":'attachment; filename="luminar-'+a.assetId+'.'+ext+'"',
          "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
        handedOff=true;
        return result;
      }catch(error){
        if(error instanceof MediaDownloadLimitError||error instanceof MediaDeliveryBusyError)throw error;
        throw new Error("Private media unavailable");
      }finally{if(release&&!handedOff)await release();}
    }
  };
}
