import "server-only";
import { z } from "zod";

const providerSchema = z.enum(["grok-imagine-video-1.5-lite", "fal-minimax-h3-max"]);
type Provider = z.infer<typeof providerSchema>;
const requestIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,160}$/);
const actionSchema = z.enum(["affiliate.shopee.video.grok_lite.generate", "affiliate.shopee.video.minimax.generate"]);
export const externalVideoClaimSchema = z.object({
  jobKey: z.string().regex(/^[a-f0-9]{64}$/),
  revision: z.literal(2),
  claimToken: z.string().uuid(),
  claimExpiresAt: z.iso.datetime({offset: true}),
  actionKey: actionSchema,
  productName: z.string().trim().min(1).max(300),
  benefit: z.string().trim().min(1).max(1000),
  channel: z.string().trim().min(1).max(80),
}).strict();

type Claim = z.infer<typeof externalVideoClaimSchema>;
type Plan = Readonly<{
  provider: Provider;
  jobKey: string;
  url: string;
  method: "POST";
  body: Readonly<Record<string, string | number | boolean>>;
}>;
function planFor(claim: Claim): Plan {
  const prompt = [
    "Crie um vídeo publicitário vertical de produto. Não invente características, preços ou avaliações.",
    "Produto: " + claim.productName,
    "Benefício informado: " + claim.benefit,
    "Canal editorial: " + claim.channel,
  ].join("\n");
  if (claim.actionKey === "affiliate.shopee.video.grok_lite.generate") {
    return {provider: "grok-imagine-video-1.5-lite", jobKey: claim.jobKey,
      url: "https://api.grok.com/v1/videos/generations", method: "POST",
      body: {model: "grok-imagine-video-1.5-lite", prompt, duration: 8,
        aspect_ratio: "9:16", resolution: "480p", generate_audio: false}};
  }
  return {provider: "fal-minimax-h3-max", jobKey: claim.jobKey,
    url: "https://queue.fal.run/minimax/h3-max/text-to-video", method: "POST",
    body: {prompt, duration: 8, aspect_ratio: "9:16", resolution: "480P",
      generate_audio: false, enable_safety_checker: true, prompt_expansion_mode: "disabled", sync_mode: false}};
}

// Read-only preview of exactly the plan the dispatcher would use.
// Reject expired or altered persisted claims before providing any digest.
export function previewExternalVideoPlan(rawClaim:unknown):Plan {
  const parsed=externalVideoClaimSchema.safeParse(rawClaim);
  if(!parsed.success||Date.parse(parsed.data.claimExpiresAt)<=Date.now())
    throw new Error("Invalid video claim");
  return planFor(parsed.data);
}

export type ExternalVideoDispatchPorts = Readonly<{
  // All calls are server-side; the claim MUST be from freshly persisted RPC data.
  begin: (jobKey: string, claimToken: string, provider: Provider) => Promise<unknown>;
  // Dormant boundary: no default HTTP POST. A production adapter requires
  // provider-side idempotency or lookup by jobKey, and explicit release approval.
  submit: (plan: Plan) => Promise<unknown>;
  bind: (jobKey: string, revision: 2, token: string, provider: Provider, requestId: string) => Promise<unknown>;
}>;
type DispatchResult = {kind: "bound"; provider: Provider; requestId: string} |
  {kind: "deferred"; reason: "invalid_claim" | "intent_unconfirmed" | "existing_intent" |
    "submission_unconfirmed" | "binding_unconfirmed"};

export async function dispatchExternalVideo(rawClaim: unknown, ports: ExternalVideoDispatchPorts): Promise<DispatchResult> {
  const parsed = externalVideoClaimSchema.safeParse(rawClaim);
  if (!parsed.success || Date.parse(parsed.data.claimExpiresAt) <= Date.now()) {
    return {kind: "deferred", reason: "invalid_claim"};
  }
  const claim = parsed.data;
  const plan = planFor(claim);
  try {
    const started = await ports.begin(claim.jobKey, claim.claimToken, plan.provider);
    if (started === false) return {kind: "deferred", reason: "existing_intent"};
    if (started !== true) return {kind: "deferred", reason: "intent_unconfirmed"};
  } catch {
    return {kind: "deferred", reason: "intent_unconfirmed"};
  }

  // Never retry or fall back after intent. Uncertain submissions must reconcile.
  let requestId: string;
  try {
    const result = z.object({request_id: requestIdSchema}).safeParse(await ports.submit(plan));
    if (!result.success) return {kind: "deferred", reason: "submission_unconfirmed"};
    requestId = result.data.request_id;
  } catch {
    return {kind: "deferred", reason: "submission_unconfirmed"};
  }
  try {
    const bound = await ports.bind(claim.jobKey, claim.revision, claim.claimToken, plan.provider, requestId);
    // False means the identical provider/request binding was already persisted.
    if (bound !== true && bound !== false) return {kind: "deferred", reason: "binding_unconfirmed"};
    return {kind: "bound", provider: plan.provider, requestId};
  } catch {
    return {kind: "deferred", reason: "binding_unconfirmed"};
  }
}

const statusContext = z.object({provider: providerSchema, requestId: requestIdSchema}).strict();
type Status = {kind: "pending" | "result_available" | "unknown"};
const unknown = (): Status => ({kind: "unknown"});

// Read only; not a verified outcome, no URL returned, no asset or ledger writes.
export async function readExternalVideoStatus(
  rawContext: unknown,
  credentials: Readonly<{grokKey?: string; falKey?: string}>,
  fetcher: typeof fetch = fetch,
): Promise<Status> {
  const ctx = statusContext.safeParse(rawContext);
  if (!ctx.success) return unknown();
  const {provider, requestId} = ctx.data;
  const grok = provider === "grok-imagine-video-1.5-lite";
  const key = grok ? credentials.grokKey : credentials.falKey;
  if (!key || /[\r\n]/.test(key)) return unknown();
  const url = grok ? "https://api.grok.com/v1/videos/" + requestId :
    "https://queue.fal.run/minimax/h3-max/requests/" + requestId + "/status";
  const signal = AbortSignal.timeout(5000);
  try {
    const response = await fetcher(url, {
      method: "GET", headers: {Authorization: (grok ? "Bearer " : "Key ") + key},
      cache: "no-store", redirect: "error", signal,
    });
    if (!response.ok || response.redirected || !response.body) return unknown();
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", {fatal: true});
    let count = 0;
    let body = "";
    try {
      while (true) {
        signal.throwIfAborted();
        const chunk = await reader.read();
        if (chunk.done) break;
        count += chunk.value.byteLength;
        if (count > 256 * 1024) { void reader.cancel().catch(() => {}); return unknown(); }
        body += decoder.decode(chunk.value, {stream: true});
      }
      body += decoder.decode();
    } finally {
      reader.releaseLock();
    }
    const result = z.object({status: z.string(), request_id: requestIdSchema.optional(),
      video: z.object({respect_moderation: z.boolean()}).optional()}).safeParse(JSON.parse(body));
    if (!result.success || (result.data.request_id !== undefined && result.data.request_id !== requestId)) return unknown();
    if (!grok && result.data.request_id !== requestId) return unknown();
    const status = result.data.status;
    if (grok ? status === "pending" : status === "IN_QUEUE" || status === "IN_PROGRESS") return {kind: "pending"};
    if (grok ? status === "done" && result.data.video?.respect_moderation === true : status === "COMPLETED") {
      return {kind: "result_available"};
    }
    // Failure, cancellation, missing evidence and HTTP errors are not proof of no output.
    return unknown();
  } catch {
    return unknown();
  }
}
