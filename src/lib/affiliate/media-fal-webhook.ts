import "server-only";
import { createHash, createPublicKey, verify, type KeyObject } from "node:crypto";

import { strictJson } from "./media-fal-billing-evidence";

const JWKS_URL = "https://rest.fal.ai/.well-known/jwks.json";
const MAX_JWKS = 32 * 1024;
const MAX_BODY = 256 * 1024;
const KEY_TTL_MS = 60 * 60 * 1000;
const id = /^[A-Za-z0-9_-]{1,160}$/;
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

type KeySource = () => Promise<readonly KeyObject[]>;
type Candidate = Readonly<{
  provider: "fal";
  requestId: string;
  bodySha256: string;
  evidenceSha256: string;
}>;
type Result = {kind: "authenticated_candidate"; evidence: Candidate} | {kind: "unverified"};
const unverified = (): Result => ({kind:"unverified"});

function asRecord(raw: unknown): Record<string, unknown> | undefined {
  return raw !== null && typeof raw === "object" && !Array.isArray(raw)
    ? raw as Record<string, unknown> : undefined;
}

function parseKeys(raw: unknown): KeyObject[] {
  const entries = asRecord(raw)?.keys;
  if (!Array.isArray(entries) || !entries.length || entries.length > 16) throw new Error("Invalid webhook key set");
  return entries.map(entry => {
    const k = asRecord(entry);
    if (!k || (k.kty !== undefined && k.kty !== "OKP") ||
        (k.crv !== undefined && k.crv !== "Ed25519") ||
        typeof k.x !== "string" || !/^[A-Za-z0-9_-]{43}=?$/.test(k.x)) throw new Error("Invalid webhook key");
    const bytes = Buffer.from(k.x, "base64url");
    if (bytes.length !== 32 || bytes.toString("base64url") !== k.x.replace(/=$/,"")) throw new Error("Invalid webhook key");
    return createPublicKey({format:"jwk", key:{kty:"OKP",crv:"Ed25519",x:bytes.toString("base64url")}});
  });
}

// Read-only public key discovery; never a generation request. Explicit
// transport injection; no environmental credentials or automatic route.
export function createFalWebhookKeySource(fetcher: typeof fetch, now = Date.now): KeySource {
  let cached: {loadedAt: number; keys: readonly KeyObject[]} | undefined;
  return async () => {
    const started = now();
    if (cached && started >= cached.loadedAt && started - cached.loadedAt < KEY_TTL_MS) return cached.keys;
    const signal = AbortSignal.timeout(5000);
    const response = await fetcher(JWKS_URL,{method:"GET",redirect:"error",credentials:"omit",cache:"no-store",signal});
    if (!response.ok || response.redirected || !response.body) {
      void response.body?.cancel().catch(()=>{});
      throw new Error("Webhook key set unavailable");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8",{fatal:true});
    let size = 0;
    let json = "";
    try {
      for (;;) {
        signal.throwIfAborted();
        const chunk = await reader.read();
        signal.throwIfAborted();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > MAX_JWKS) throw new Error("Webhook key set too large");
        json += decoder.decode(chunk.value,{stream:true});
      }
      const keys = Object.freeze(parseKeys(JSON.parse(json+decoder.decode())));
      cached = {loadedAt:started,keys};
      return keys;
    } finally {
      void reader.cancel().catch(()=>{});
      reader.releaseLock();
    }
  };
}

// This is evidence of fal origin, NOT of a Luminar job association, delivery,
// moderation, success or absence of output. No URL, payload, credit mutation,
// binding or retry. A separate trusted review must correlate an unbound ID
// with its exact durable dispatch; replay protection must be durable at ingress.
export function hashFalWebhookAccount(raw:unknown):string|null {
  return typeof raw==="string"&&id.test(raw)?hash(JSON.stringify(["fal-webhook-account-v1",raw])):null;
}
export function createFalWebhookVerifier(config: Readonly<{
  loadKeys: KeySource; now?: () => number;
}> & (Readonly<{providerUserId:string;providerUserIdSha256?:never}>|Readonly<{providerUserId?:never;providerUserIdSha256:string}>)) {
  const expected=config.providerUserId!==undefined?hashFalWebhookAccount(config.providerUserId):config.providerUserIdSha256;
  if (!expected||!/^[a-f0-9]{64}$/.test(expected)||
      (config.providerUserId!==undefined&&config.providerUserIdSha256!==undefined)) throw new Error("Invalid fal account identity");
  const now = config.now ?? Date.now;
  return async (headers: Headers, raw: Uint8Array): Promise<Result> => {
    if (!(raw instanceof Uint8Array) || !raw.byteLength || raw.byteLength > MAX_BODY) return unverified();
    const requestId = headers.get("x-fal-webhook-request-id") ?? "";
    const user = headers.get("x-fal-webhook-user-id") ?? "";
    const timestamp = headers.get("x-fal-webhook-timestamp") ?? "";
    const signature = headers.get("x-fal-webhook-signature") ?? "";
    if (!id.test(requestId) || hashFalWebhookAccount(user) !== expected ||
        !/^[0-9]{10}$/.test(timestamp) || !/^[a-fA-F0-9]{128}$/.test(signature) ||
        Math.abs(Math.floor(now()/1000)-Number(timestamp)) > 300) return unverified();
    // Copy before awaiting keys, so mutable buffers cannot change the proof.
    const body = new Uint8Array(raw);
    const bodySha256 = hash(body);
    const message = [requestId,user,timestamp,bodySha256].join("\n");
    try {
      const keys = await config.loadKeys();
      if (!keys.length || keys.length > 16 ||
          !keys.some(key=>key.type==="public" && key.asymmetricKeyType==="ed25519" &&
            verify(null,Buffer.from(message,"utf8"),key,Buffer.from(signature,"hex")))) return unverified();
      const event = asRecord(strictJson(new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(body)));
      if (!event || event.request_id !== requestId || (event.status !== "OK" && event.status !== "ERROR")) return unverified();
      // gateway_request_id may differ after a provider retry; the queue's
      // original request_id is the only ID that can be reviewed.
      return {kind:"authenticated_candidate",evidence:{
        provider:"fal",requestId,bodySha256,
        evidenceSha256:hash(JSON.stringify(["fal-signed-callback-v1",message,signature.toLowerCase()])),
      }};
    } catch { return unverified(); }
  };
}
