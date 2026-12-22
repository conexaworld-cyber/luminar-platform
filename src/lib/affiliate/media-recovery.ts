import "server-only";
import { z } from "zod";
import { verifyMediaOutcome, type MediaVerificationPorts } from "./media-outcome-verifier";

const jobKeySchema = z.string().regex(/^[a-f0-9]{64}$/);
const pendingSchema = z.discriminatedUnion("status", [
  z.object({status: z.literal("capture_pending"), jobKey: jobKeySchema, revision: z.union([z.literal(3), z.literal(4)]), releaseOutcome: z.null()}).strict(),
  z.object({status: z.literal("release_pending"), jobKey: jobKeySchema, revision: z.union([z.literal(2), z.literal(3), z.literal(4)]), releaseOutcome: z.enum(["failed", "cancelled"])}).strict()
]).refine(s => s.revision !== 2 || (s.status === "release_pending" && s.releaseOutcome === "cancelled"));
const terminalSchema = z.object({
  jobKey: jobKeySchema, status: z.enum(["succeeded", "failed", "cancelled"]),
  revision: z.union([z.literal(3), z.literal(4), z.literal(5)])
}).strict().refine(s => s.revision !== 3 || s.status === "cancelled");
const snapshotSchema = z.discriminatedUnion("kind", [
  z.object({kind: z.literal("verify"), context: z.object({jobKey: jobKeySchema}).passthrough()}).strict(),
  z.object({kind: z.literal("settle"), job: pendingSchema}).strict(),
  z.object({kind: z.literal("terminal"), job: terminalSchema}).strict()
]);
type Proof = Extract<Awaited<ReturnType<typeof verifyMediaOutcome>>, {kind: "verified"}>["proof"];
type VerificationDeferred = Extract<Awaited<ReturnType<typeof verifyMediaOutcome>>, {kind: "deferred"}>;
type Terminal = "succeeded" | "failed" | "cancelled";

export type MediaRecoveryPorts = Readonly<{
  // Trusted DB snapshot, selected by exact durable job key. Future worker
  // adapters must derive the state/context from the private job + registry,
  // never a client request, callback body or cached browser state.
  load: (jobKey: string) => Promise<unknown>;
  verification: MediaVerificationPorts;
  // Exact record_verified_shopee_media_outcome RPC. A replay may return a
  // pending OR terminal status. Errors (including lost response) are unknown.
  record: (proof: Proof) => Promise<unknown>;
  // Exact settle_shopee_media_job RPC; replay checks the durable ledger.
  settle: (jobKey: string, expectedRevision: number) => Promise<unknown>;
}>;
type Result = {kind: "confirmed"; status: Terminal} | VerificationDeferred |
  {kind: "deferred"; reason: "invalid_key" | "snapshot_unavailable" | "invalid_snapshot" |
    "record_unconfirmed" | "settlement_unconfirmed"};

const expectedFor = (proof: Proof): Terminal => proof.p_outcome === "verified_output_stored" ?
  "succeeded" : proof.p_outcome === "verified_no_output" ? "failed" : "cancelled";

// One bounded attempt. No claim acquisition, dispatch, provider resubmission,
// retries, timeout-based release, or direct credit mutation. All mutations are
// the existing job-bound CAS RPCs, not separate balance/ledger writes.
// A later invocation MUST obtain a fresh durable snapshot. A crash after
// proof recording or settlement is handled from pending or terminal state;
// never try to create another job or reconstruct evidence from an error.
export async function recoverMediaJob(rawKey: unknown, ports: MediaRecoveryPorts): Promise<Result> {
  const key = jobKeySchema.safeParse(rawKey);
  if (!key.success) return {kind: "deferred", reason: "invalid_key"};
  const jobKey = key.data;
  let raw: unknown;
  try { raw = await ports.load(jobKey); } catch { return {kind: "deferred", reason: "snapshot_unavailable"}; }
  const parsed = snapshotSchema.safeParse(raw);
  if (!parsed.success) return {kind: "deferred", reason: "invalid_snapshot"};
  const snapshot = parsed.data;
  const loadedKey = snapshot.kind === "verify" ? snapshot.context.jobKey : snapshot.job.jobKey;
  if (loadedKey !== jobKey) return {kind: "deferred", reason: "invalid_snapshot"};

  let expected: Terminal;
  let revision: number;
  if (snapshot.kind === "verify") {
    const verified = await verifyMediaOutcome(snapshot.context, ports.verification);
    if (verified.kind === "deferred") return verified;
    const proof = verified.proof;
    expected = expectedFor(proof);
    revision = proof.p_revision + 1;
    let recorded: unknown;
    try { recorded = await ports.record(proof); } catch { return {kind: "deferred", reason: "record_unconfirmed"}; }
    const pending = expected === "succeeded" ? "capture_pending" : "release_pending";
    if (recorded !== pending && recorded !== expected) return {kind: "deferred", reason: "record_unconfirmed"};
  } else if (snapshot.kind === "settle") {
    const job = snapshot.job;
    expected = job.status === "capture_pending" ? "succeeded" : job.releaseOutcome;
    revision = job.revision;
  } else {
    // Never report completion from a terminal snapshot alone. Replaying at
    // the preceding revision asks the DB to verify the exact ledger receipt.
    expected = snapshot.job.status;
    revision = snapshot.job.revision - 1;
  }
  try {
    const status = await ports.settle(jobKey, revision);
    if (status === expected) return {kind: "confirmed", status: expected};
  } catch { /* uncertain result; a later recovery reads again */ }
  return {kind: "deferred", reason: "settlement_unconfirmed"};
}
