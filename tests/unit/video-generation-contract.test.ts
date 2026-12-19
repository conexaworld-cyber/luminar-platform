import { describe, expect, it } from "vitest";
import {
  STANDARD_VIDEO_ASPECT_RATIO,
  STANDARD_VIDEO_DURATION_SECONDS,
  parseVideoGenerationRequest,
  videoGenerationRequestSchema
} from "@/lib/video-generation-contract";

describe("shared video-generation contract", () => {
  it("uses exactly 8 seconds, 9:16 and Grok Lite by default", () => {
    expect(parseVideoGenerationRequest({ prompt: "Vídeo de demonstração" })).toEqual({
      prompt: "Vídeo de demonstração",
      model: "grok_lite",
      durationSeconds: 8,
      aspectRatio: "9:16"
    });
    expect(STANDARD_VIDEO_DURATION_SECONDS).toBe(8);
    expect(STANDARD_VIDEO_ASPECT_RATIO).toBe("9:16");
  });

  it("accepts exactly 8 seconds", () => {
    expect(videoGenerationRequestSchema.safeParse({
      prompt: "Produto em fundo neutro",
      durationSeconds: 8,
      aspectRatio: "9:16"
    }).success).toBe(true);
  });

  it.each([7, 9, 10, 15, 0, -1])("rejects %s seconds", (durationSeconds) => {
    expect(videoGenerationRequestSchema.safeParse({
      prompt: "Produto em fundo neutro",
      durationSeconds,
      aspectRatio: "9:16"
    }).success).toBe(false);
  });

  it("rejects a different aspect ratio and unknown request fields", () => {
    expect(videoGenerationRequestSchema.safeParse({
      prompt: "Produto",
      aspectRatio: "16:9"
    }).success).toBe(false);

    expect(videoGenerationRequestSchema.safeParse({
      prompt: "Produto",
      durationSeconds: 8,
      aspectRatio: "9:16",
      providerPayload: { duration: 10 }
    }).success).toBe(false);
  });

  it("supports an explicit approved alternative model without changing duration", () => {
    expect(parseVideoGenerationRequest({
      prompt: "Produto",
      model: "minimax"
    })).toMatchObject({
      model: "minimax",
      durationSeconds: 8,
      aspectRatio: "9:16"
    });
  });

  it("fails with a clear validation error for non-eight-second requests", () => {
    expect(() => parseVideoGenerationRequest({
      prompt: "Produto",
      durationSeconds: 10
    })).toThrow("duração exata de 8 segundos");
  });
});
