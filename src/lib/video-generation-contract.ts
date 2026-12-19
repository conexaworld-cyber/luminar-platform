import { z } from "zod";

export const STANDARD_VIDEO_DURATION_SECONDS = 8 as const;
export const STANDARD_VIDEO_ASPECT_RATIO = "9:16" as const;

export const VIDEO_GENERATION_MODELS = ["grok_lite", "minimax"] as const;

export const videoGenerationRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(12_000),
  model: z.enum(VIDEO_GENERATION_MODELS).default("grok_lite"),
  durationSeconds: z.literal(STANDARD_VIDEO_DURATION_SECONDS)
    .default(STANDARD_VIDEO_DURATION_SECONDS),
  aspectRatio: z.literal(STANDARD_VIDEO_ASPECT_RATIO)
    .default(STANDARD_VIDEO_ASPECT_RATIO)
}).strict();

export type VideoGenerationRequest = z.infer<typeof videoGenerationRequestSchema>;

/**
 * Normalizes the shared video-generation contract before any provider adapter
 * is called. The 8-second duration is mandatory; callers cannot override it.
 */
export function parseVideoGenerationRequest(input: unknown): VideoGenerationRequest {
  const parsed = videoGenerationRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("A geração de vídeo exige duração exata de 8 segundos e formato 9:16.");
  }

  return parsed.data;
}
