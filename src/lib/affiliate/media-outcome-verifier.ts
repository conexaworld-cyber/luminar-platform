import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const uuid = z.string().uuid().transform(value => value.toLowerCase());
const opaque = z.string().regex(/^[A-Za-z0-9_.:-]{1,160}$/);
const binding = z.object({
  jobKey: digest, fingerprint: digest, workspaceId: uuid, userId: uuid,
  claimToken: uuid, provider: opaque, requestId: opaque
});
const contextSchema = z.discriminatedUnion("status", [
  binding.extend({status: z.literal("dispatching"), revision: z.literal(2), format: z.enum(["image", "video"])}).strict(),
  binding.extend({status: z.literal("reconciliation_required"), revision: z.literal(3), format: z.enum(["image", "video"])}).strict()
]);
export type MediaVerificationContext = z.infer<typeof contextSchema>;
const receiptBinding = binding.extend({receiptId: opaque});
const receiptSchema = z.discriminatedUnion("status", [
  receiptBinding.extend({status: z.literal("pending")}).strict(),
  receiptBinding.extend({status: z.literal("unknown")}).strict(),
  receiptBinding.extend({status: z.literal("failed"), definitiveNoOutput: z.literal(true)}).strict(),
  receiptBinding.extend({status: z.literal("cancelled"), definitiveNoOutput: z.literal(true)}).strict(),
  receiptBinding.extend({
    status: z.literal("succeeded"), outputId: opaque, sha256: digest,
    byteLength: z.number().int().positive(), mime: z.enum(["image/png", "image/jpeg", "video/mp4"])
  }).strict()
]);
const storedSchema = z.object({
  jobKey: digest, workspaceId: uuid, userId: uuid, outputId: opaque,
  assetId: uuid, isPrivate: z.literal(true), immutable: z.literal(true),
  bytes: z.instanceof(Uint8Array)
}).strict();
const inspectionSchema = z.object({
  mime: z.enum(["image/png", "image/jpeg", "video/mp4"]),
  width: z.number().int().positive().max(8192), height: z.number().int().positive().max(8192),
  durationSeconds: z.number().finite().positive().nullable(), approved: z.literal(true)
}).strict();

// Provisional defensive ceilings for the dormant verifier; not product quotas.
const maxBytes = {image: 10 * 1024 * 1024, video: 50 * 1024 * 1024} as const;
export type MediaVerificationPorts = Readonly<{
  // Authenticate the provider, poll its persisted request ID (not a webhook
  // body), and bind the response to the durable dispatch. Terminal evidence
  // must be stable and definitive. Failed HTTP calls are NOT no-output proof.
  poll: (context: Readonly<MediaVerificationContext>) => Promise<unknown>;
  // Read ONLY the immutable private artifact registered for this exact job
  // and output. Enforce a streaming byte cap BEFORE allocating a buffer.
  readPrivate: (context: Readonly<MediaVerificationContext>, outputId: string, maxBytes: number) => Promise<unknown>;
  // Decode/probe actual bytes with bounded resources and enforce content,
  // rights and moderation policy. No browser MIME or file extension trust.
  inspect: (bytes: Uint8Array) => Promise<unknown>;
}>;

type Proof = Readonly<{
  p_key: string; p_revision: 2 | 3; p_claim: string; p_event: string;
  p_outcome: "verified_output_stored" | "verified_no_output" | "verified_provider_cancelled";
  p_digest: string; p_asset: string | null;
}>;
type DeferredReason = "invalid_context" | "provider_unavailable" | "invalid_receipt" |
  "result_pending" | "result_unknown" | "invalid_output" | "asset_unavailable" | "asset_mismatch" | "inspection_failed";
type Result = {kind: "deferred"; reason: DeferredReason} | {kind: "verified"; proof: Proof};
const defer = (reason: DeferredReason): Result => ({kind: "deferred", reason});
const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

function eventId(hash: string) {
  // Deterministic custom UUIDv8 derived from the evidence, not a provider UUID.
  return hash.slice(0, 8) + "-" + hash.slice(8, 12) + "-8" + hash.slice(13, 16) +
    "-a" + hash.slice(17, 20) + "-" + hash.slice(20, 32);
}

// No endpoint, provider adapter, storage implementation, ledger call, or
// dispatch. Only the trusted server coordinator may supply context/ports;
// these interfaces cannot by themselves authenticate the provider or storage.
// The caller persists the exact proof once, then uses DB revision CAS; if a
// write is uncertain, read/replay the original proof, never dispatch again.
export async function verifyMediaOutcome(rawContext: unknown, ports: MediaVerificationPorts): Promise<Result> {
  const parsed = contextSchema.safeParse(rawContext);
  if (!parsed.success) return defer("invalid_context");
  const c = Object.freeze(parsed.data);
  let raw: unknown;
  try { raw = await ports.poll(c); } catch { return defer("provider_unavailable"); }
  const response = receiptSchema.safeParse(raw);
  if (!response.success) return defer("invalid_receipt");
  const r = response.data;
  if (r.jobKey !== c.jobKey || r.fingerprint !== c.fingerprint || r.workspaceId !== c.workspaceId ||
    r.userId !== c.userId || r.claimToken !== c.claimToken || r.provider !== c.provider ||
    r.requestId !== c.requestId) return defer("invalid_receipt");
  if (r.status === "pending") return defer("result_pending");
  if (r.status === "unknown") return defer("result_unknown");

  const proof = (outcome: Proof["p_outcome"], assetId: string | null, evidence: readonly unknown[]): Result => {
    const hash = sha256(JSON.stringify(["luminar-media-proof-v1", c.jobKey, c.fingerprint, c.workspaceId,
      c.userId, c.claimToken, c.provider, c.requestId, r.receiptId, outcome, assetId, evidence]));
    return {kind: "verified", proof: {p_key: c.jobKey, p_revision: c.revision, p_claim: c.claimToken,
      p_event: eventId(hash), p_outcome: outcome, p_digest: hash, p_asset: assetId}};
  };
  if (r.status === "failed") return proof("verified_no_output", null, []);
  if (r.status === "cancelled") return proof("verified_provider_cancelled", null, []);
  if (r.status !== "succeeded") return defer("invalid_receipt");

  const limit = maxBytes[c.format];
  if (r.byteLength > limit || (c.format === "image" ? !r.mime.startsWith("image/") : r.mime !== "video/mp4"))
    return defer("invalid_output");
  let rawAsset: unknown;
  try { rawAsset = await ports.readPrivate(c, r.outputId, limit); } catch { return defer("asset_unavailable"); }
  const asset = storedSchema.safeParse(rawAsset);
  if (!asset.success) return defer("asset_mismatch");
  const a = asset.data;
  if (a.jobKey !== c.jobKey || a.workspaceId !== c.workspaceId || a.userId !== c.userId ||
    a.outputId !== r.outputId || a.bytes.byteLength !== r.byteLength || a.bytes.byteLength > limit ||
    sha256(a.bytes) !== r.sha256) return defer("asset_mismatch");
  // Isolate the decoded bytes from the storage adapter's mutable buffer.
  const bytes = new Uint8Array(a.bytes);
  if (sha256(bytes) !== r.sha256) return defer("asset_mismatch");
  let rawInspection: unknown;
  try { rawInspection = await ports.inspect(bytes); } catch { return defer("inspection_failed"); }
  const inspection = inspectionSchema.safeParse(rawInspection);
  if (!inspection.success || sha256(bytes) !== r.sha256) return defer("inspection_failed");
  const i = inspection.data;
  if (i.mime !== r.mime || (c.format === "image" ? i.durationSeconds !== null :
    i.durationSeconds === null || Math.abs(i.durationSeconds - 8) > 0.1 || i.width * 16 !== i.height * 9))
    return defer("inspection_failed");
  return proof("verified_output_stored", a.assetId, [r.outputId, r.sha256, r.byteLength, r.mime]);
}
