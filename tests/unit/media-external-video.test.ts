import { describe, expect, it, vi } from "vitest";
import { dispatchExternalVideo, readExternalVideoStatus } from "@/lib/affiliate/media-external-video";

const claim = {
  jobKey: "a".repeat(64), revision: 2, claimToken: "a4b58118-5190-4d0a-9b2f-81cf3b42bb00",
  claimExpiresAt: "2099-01-01T00:00:00Z", actionKey: "affiliate.shopee.video.grok_lite.generate",
  productName: "Produto", benefit: "Benefício", channel: "shopee",
};
function ports() {
  return {begin: vi.fn(async () => true), submit: vi.fn(async () => ({request_id: "id-123"})),
    bind: vi.fn(async () => true)};
}
describe("external video dormant dispatch", () => {
  it("maps canonical Grok variant and reserves fixed economy settings", async () => {
    const p = ports();
    expect(await dispatchExternalVideo(claim, p)).toEqual({kind: "bound", provider: "grok-imagine-video-1.5-lite", requestId: "id-123"});
    expect(p.submit).toHaveBeenCalledWith(expect.objectContaining({
      jobKey: claim.jobKey, url: "https://api.grok.com/v1/videos/generations", method: "POST",
      body: expect.objectContaining({model: "grok-imagine-video-1.5-lite", duration: 8, aspect_ratio: "9:16", resolution: "480p", generate_audio: false}),
    }));
    expect(p.bind).toHaveBeenCalledWith(claim.jobKey, 2, claim.claimToken, "grok-imagine-video-1.5-lite", "id-123");
  });
  it("maps explicit alternative without automatic fallback", async () => {
    const p = ports();
    await dispatchExternalVideo({...claim, actionKey: "affiliate.shopee.video.minimax.generate"}, p);
    expect(p.submit).toHaveBeenCalledWith(expect.objectContaining({provider: "fal-minimax-h3-max",
      url: "https://queue.fal.run/minimax/h3-max/text-to-video", body: expect.objectContaining({
      duration: 8, aspect_ratio: "9:16", resolution: "480P", enable_safety_checker: true, sync_mode: false,
    })}));
  });
  it.each([{resolution: "720p"}, {duration: 10}, {actionKey: "image"}, {claimExpiresAt: "2000-01-01T00:00:00Z"}])(
    "rejects altered claim %j before any action", async change => {
      const p = ports();
      expect(await dispatchExternalVideo({...claim, ...change}, p)).toEqual({kind: "deferred", reason: "invalid_claim"});
      expect(p.begin).not.toHaveBeenCalled();
    });
  it("only sends once across concurrent attempts", async () => {
    const p = ports();
    p.begin.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const results = await Promise.all([dispatchExternalVideo(claim, p), dispatchExternalVideo(claim, p)]);
    expect(p.submit).toHaveBeenCalledTimes(1);
    expect(results).toContainEqual({kind: "deferred", reason: "existing_intent"});
  });
  it("never submits when intent is uncertain", async () => {
    const p = ports();
    p.begin.mockRejectedValueOnce(new Error("lost"));
    expect(await dispatchExternalVideo(claim, p)).toEqual({kind: "deferred", reason: "intent_unconfirmed"});
    expect(p.submit).not.toHaveBeenCalled();
  });
  it("never retries or binds after lost submit response", async () => {
    const p = ports();
    p.submit.mockRejectedValueOnce(new Error("lost"));
    expect(await dispatchExternalVideo(claim, p)).toEqual({kind: "deferred", reason: "submission_unconfirmed"});
    expect(p.submit).toHaveBeenCalledTimes(1);
    expect(p.bind).not.toHaveBeenCalled();
  });
  it("rejects unsafe provider IDs", async () => {
    const p = ports();
    p.submit.mockResolvedValueOnce({request_id: "../evil"});
    expect(await dispatchExternalVideo(claim, p)).toEqual({kind: "deferred", reason: "submission_unconfirmed"});
    expect(p.bind).not.toHaveBeenCalled();
  });
  it("defers unconfirmed binding without submitting again", async () => {
    const p = ports();
    p.bind.mockRejectedValueOnce(new Error("lost"));
    expect(await dispatchExternalVideo(claim, p)).toEqual({kind: "deferred", reason: "binding_unconfirmed"});
    expect(p.submit).toHaveBeenCalledTimes(1);
  });
  it("accepts an identical durable binding replay", async () => {
    const p = ports(); p.bind.mockResolvedValueOnce(false);
    expect((await dispatchExternalVideo(claim, p)).kind).toBe("bound");
  });
});

const grok = {provider: "grok-imagine-video-1.5-lite", requestId: "abc-123"};
const fal = {...grok, provider: "fal-minimax-h3-max"};
const credentials = {grokKey: "fake-grok", falKey: "fake-fal"};
const reply = (data: unknown) => vi.fn<typeof fetch>(async () => Response.json(data));
describe("external read-only status", () => {
  it("polls fixed Grok URL with auth and no redirects", async () => {
    const fetcher = reply({status: "pending"});
    expect(await readExternalVideoStatus(grok, credentials, fetcher)).toEqual({kind: "pending"});
    expect(fetcher).toHaveBeenCalledWith("https://api.grok.com/v1/videos/abc-123",
      expect.objectContaining({method: "GET", redirect: "error", cache: "no-store", headers: {Authorization: "Bearer fake-grok"}}));
  });
  it("polls fixed fal URL and never follows provider response URLs", async () => {
    const fetcher = reply({status: "COMPLETED", request_id: "abc-123", response_url: "https://evil.test"});
    expect(await readExternalVideoStatus(fal, credentials, fetcher)).toEqual({kind: "result_available"});
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("https://queue.fal.run/minimax/h3-max/requests/abc-123/status",
      expect.objectContaining({headers: {Authorization: "Key fake-fal"}}));
  });
  it("requires moderation flag for Grok candidate", async () => {
    expect(await readExternalVideoStatus(grok, credentials, reply({status: "done", video: {respect_moderation: false}}))).toEqual({kind: "unknown"});
    expect(await readExternalVideoStatus(grok, credentials, reply({status: "done", video: {respect_moderation: true, url: "https://example.test"}}))).toEqual({kind: "result_available"});
  });
  it("does not treat failure or mismatched identity as final evidence", async () => {
    expect(await readExternalVideoStatus(grok, credentials, reply({status: "failed"}))).toEqual({kind: "unknown"});
    expect(await readExternalVideoStatus(fal, credentials, reply({status: "COMPLETED", request_id: "wrong"}))).toEqual({kind: "unknown"});
  });
  it("blocks invalid ID and missing credentials", async () => {
    const fetcher = reply({});
    expect(await readExternalVideoStatus({...grok, requestId: "../x"}, credentials, fetcher)).toEqual({kind: "unknown"});
    expect(await readExternalVideoStatus(grok, {}, fetcher)).toEqual({kind: "unknown"});
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("defers oversized and non-success HTTP responses", async () => {
    const big = vi.fn<typeof fetch>(async () => new Response("x".repeat(262145)));
    const denied = vi.fn<typeof fetch>(async () => new Response("", {status: 403}));
    expect(await readExternalVideoStatus(grok, credentials, big)).toEqual({kind: "unknown"});
    expect(await readExternalVideoStatus(grok, credentials, denied)).toEqual({kind: "unknown"});
  });
});
