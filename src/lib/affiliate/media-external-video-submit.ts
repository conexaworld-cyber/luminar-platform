import "server-only";
import { z } from "zod";
import type { ExternalVideoDispatchPorts } from "./media-external-video";

const common = {
  prompt: z.string().min(1).max(2000),
  duration: z.literal(8),
  aspect_ratio: z.literal("9:16"),
  generate_audio: z.literal(false),
};
const grokBody = z.object({...common, model: z.literal("grok-imagine-video-1.5-lite"),
  resolution: z.literal("480p")}).strict();
const falBody = z.object({...common, resolution: z.literal("480P"),
  enable_safety_checker: z.literal(true), prompt_expansion_mode: z.literal("disabled"),
  sync_mode: z.literal(false)}).strict();
const planSchema = z.discriminatedUnion("provider", [
  z.object({provider: z.literal("grok-imagine-video-1.5-lite"), jobKey: z.string().regex(/^[a-f0-9]{64}$/),
    method: z.literal("POST"), url: z.literal("https://api.grok.com/v1/videos/generations"), body: grokBody}).strict(),
  z.object({provider: z.literal("fal-minimax-h3-max"), jobKey: z.string().regex(/^[a-f0-9]{64}$/),
    method: z.literal("POST"), url: z.literal("https://queue.fal.run/minimax/h3-max/text-to-video"), body: falBody}).strict(),
]);
const replySchema = z.object({request_id: z.string().regex(/^[A-Za-z0-9_-]{1,160}$/)});
const maxReplyBytes = 64 * 1024;

// The wire contract is executable only through an explicitly injected fixture.
// Do not wire a real transport or read provider credentials here. The paid
// submission release gate requires reconciliation evidence and cost approval.
export function createSyntheticExternalVideoSubmit(
  fixture: (request: Request) => Promise<Response>,
): ExternalVideoDispatchPorts["submit"] {
  return async (rawPlan) => {
    const plan = planSchema.parse(rawPlan);
    const signal = AbortSignal.timeout(5000);
    const request = new Request(plan.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: (plan.provider === "grok-imagine-video-1.5-lite" ? "Bearer " : "Key ") + "fixture-only",
      },
      body: JSON.stringify(plan.body),
      cache: "no-store", redirect: "error", credentials: "omit", signal,
    });
    const response = await fixture(request);
    signal.throwIfAborted();
    if (!response.ok || response.redirected || !response.body) {
      await response.body?.cancel();
      throw new Error("Video submission unconfirmed");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", {fatal: true});
    let size = 0;
    let json = "";
    try {
      while (true) {
        signal.throwIfAborted();
        const chunk = await reader.read();
        signal.throwIfAborted();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > maxReplyBytes) throw new Error("Video submission response too large");
        json += decoder.decode(chunk.value, {stream: true});
      }
      json += decoder.decode();
      // Never propagate response/status URLs or unrelated provider data.
      return replySchema.parse(JSON.parse(json));
    } finally {
      void reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  };
}
