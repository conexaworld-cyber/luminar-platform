import { createHash } from "node:crypto";
import { z } from "zod";
import { channels } from "./content-briefing";
import { creditIdempotencyKeySchema, reserveHubCreditsSchema } from "../credit-ledger-contracts";

const uuid = z.string().uuid().transform(value => value.toLowerCase());
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const base = z.object({
  idempotencyKey: creditIdempotencyKeySchema,
  productName: z.string().trim().min(1).max(100),
  benefit: z.string().trim().min(1).max(240),
  channel: z.enum(channels)
});

// Untrusted request: a single media item, no URL, workspace, price, balance,
// raw provider model, credential, or client-controlled authorization.
export const mediaGenerationInputSchema = z.discriminatedUnion("format", [
  base.extend({format: z.literal("image")}).strict(),
  base.extend({format: z.literal("video"), variant: z.enum(["grok_lite", "minimax"])}).strict()
]);
export type MediaGenerationInput = z.infer<typeof mediaGenerationInputSchema>;

// Only the future authenticated server coordinator may supply this scope.
// Parsing scope does not constitute authorization.
const scopeSchema = z.object({
  workspaceId: uuid, userId: uuid,
  hub: z.literal("affiliate"), marketplace: z.literal("shopee")
}).strict();
type MediaScope = z.infer<typeof scopeSchema>;

type Status = "pending_reservation" | "reserved" | "dispatching" | "processing" |
  "reconciliation_required" | "capture_pending" | "release_pending" |
  "succeeded" | "failed" | "cancelled";

export type MediaJob = Readonly<{
  key: string;
  fingerprint: string;
  scope: Readonly<MediaScope>;
  input: Readonly<MediaGenerationInput>;
  reservation: Readonly<z.infer<typeof reserveHubCreditsSchema>>;
  outputSpec: Readonly<{format: "image"} | {format: "video"; durationSeconds: 8; aspectRatio: "9:16"}>;
  status: Status;
  revision: number;
  reservationId: string | null;
  assetId: string | null;
  releaseOutcome: "failed" | "cancelled" | null;
}>;

function hash(parts: readonly unknown[]) {
  return createHash("sha256").update(JSON.stringify(parts), "utf8").digest("hex");
}

// Pure preparation, not a job insert, ledger RPC, provider invocation or grant.
// Keep the key stable when a client retries, but bind it to the authenticated
// user & workspace. A changed request with the same key must conflict.
export function prepareMediaJob(rawScope: unknown, rawInput: unknown): MediaJob {
  const scope = scopeSchema.parse(rawScope);
  const input = mediaGenerationInputSchema.parse(rawInput);
  const key = hash(["luminar-media-v1", scope.workspaceId, scope.userId, scope.hub, scope.marketplace, input.idempotencyKey]);
  const variant = input.format === "video" ? input.variant : null;
  const fingerprint = hash(["luminar-media-input-v1", key, input.productName, input.benefit, input.channel, input.format, variant]);
  const actionKey = input.format === "image" ? "affiliate.shopee.image.generate" :
    input.variant === "grok_lite" ? "affiliate.shopee.video.grok_lite.generate" : "affiliate.shopee.video.minimax.generate";
  const reservation = reserveHubCreditsSchema.parse({hub: "affiliate", actionKey, idempotencyKey: "media:" + key});
  return {
    key, fingerprint, scope, input, reservation,
    outputSpec: input.format === "image" ? {format: "image"} : {format: "video", durationSeconds: 8, aspectRatio: "9:16"},
    status: "pending_reservation", revision: 0, reservationId: null, assetId: null, releaseOutcome: null
  };
}

// Caller must look up by the unique job key in its own authorized workspace,
// atomically insert-or-read, and reject conflicts; no in-memory dedupe.
export function mediaReplay(existing: MediaJob, candidate: MediaJob): "different_job" | "replay" | "conflict" {
  if (existing.key !== candidate.key) return "different_job";
  return existing.fingerprint === candidate.fingerprint ? "replay" : "conflict";
}

const eventBase = z.object({jobKey: digest, expectedRevision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER - 1)});
const simpleEvent = <T extends string>(type: T) => eventBase.extend({type: z.literal(type)}).strict();
const mediaEventSchema = z.discriminatedUnion("type", [
  eventBase.extend({type: z.literal("reservation_confirmed"), reservationId: uuid}).strict(),
  simpleEvent("reservation_rejected"),
  simpleEvent("dispatch_claimed"),
  simpleEvent("provider_accepted"),
  simpleEvent("provider_outcome_unknown"),
  eventBase.extend({type: z.literal("verified_output_stored"), assetId: uuid}).strict(),
  simpleEvent("verified_no_output"),
  simpleEvent("verified_provider_cancelled"),
  simpleEvent("cancel_before_dispatch"),
  eventBase.extend({type: z.literal("capture_confirmed"), reservationId: uuid}).strict(),
  eventBase.extend({type: z.literal("release_confirmed"), reservationId: uuid}).strict()
]);

// Private worker/coordinator events only, never accept them directly from a
// client or unsigned webhook. Persist with compare-and-swap on revision.
// "Confirmed" events mean a durable ledger/provider/storage receipt was verified
// for this exact job; this reducer does not verify those external receipts.
export function transitionMediaJob(job: MediaJob, rawEvent: unknown): MediaJob | null {
  const result = mediaEventSchema.safeParse(rawEvent);
  if (!result.success) return null;
  const event = result.data;
  if (event.jobKey !== job.key || event.expectedRevision !== job.revision) return null;
  const next = (changes: Partial<MediaJob>): MediaJob => ({...job, ...changes, revision: job.revision + 1});
  const awaitingProvider = job.status === "dispatching" || job.status === "processing" || job.status === "reconciliation_required";
  const release = (releaseOutcome: "failed" | "cancelled") => next({status: "release_pending", releaseOutcome});

  switch (event.type) {
    case "reservation_confirmed":
      return job.status === "pending_reservation" && !job.reservationId ?
        next({status: "reserved", reservationId: event.reservationId}) : null;
    case "reservation_rejected":
      return job.status === "pending_reservation" && !job.reservationId ? next({status: "failed"}) : null;
    case "dispatch_claimed":
      return job.status === "reserved" && job.reservationId ? next({status: "dispatching"}) : null;
    case "provider_accepted":
      return job.status === "dispatching" && job.reservationId ? next({status: "processing"}) : null;
    case "provider_outcome_unknown":
      return (job.status === "dispatching" || job.status === "processing") && job.reservationId ?
        next({status: "reconciliation_required"}) : null;
    case "verified_output_stored":
      return awaitingProvider && job.reservationId && !job.assetId ?
        next({status: "capture_pending", assetId: event.assetId}) : null;
    case "verified_no_output":
      return awaitingProvider && job.reservationId && !job.assetId ? release("failed") : null;
    case "verified_provider_cancelled":
      return awaitingProvider && job.reservationId && !job.assetId ? release("cancelled") : null;
    case "cancel_before_dispatch":
      // Pending reservation may be uncertain; reconcile before allowing cancellation.
      return job.status === "reserved" && job.reservationId ? release("cancelled") : null;
    case "capture_confirmed":
      return job.status === "capture_pending" && job.assetId && job.reservationId === event.reservationId ?
        next({status: "succeeded"}) : null;
    case "release_confirmed":
      return job.status === "release_pending" && job.releaseOutcome && !job.assetId && job.reservationId === event.reservationId ?
        next({status: job.releaseOutcome}) : null;
  }
}
