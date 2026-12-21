import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { verifyMediaOutcome, type MediaVerificationPorts } from "@/lib/affiliate/media-outcome-verifier";

const jobKey = "a".repeat(64);
const fingerprint = "b".repeat(64);
const workspaceId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const claimToken = "33333333-3333-4333-8333-333333333333";
const assetId = "44444444-4444-4444-8444-444444444444";
const binding = {jobKey, fingerprint, workspaceId, userId, claimToken, provider: "synthetic", requestId: "request-1"};
const context = {...binding, status: "dispatching", revision: 2, format: "image"};
// Synthetic bytes: inspection deliberately mocked, NOT a real image decoder.
const bytes = new Uint8Array([1, 2, 3, 4]);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const receipt = {...binding, receiptId: "receipt-1", status: "succeeded", outputId: "output-1", sha256, byteLength: bytes.length, mime: "image/png"};
const asset = {jobKey, workspaceId, userId, assetId, outputId: receipt.outputId, isPrivate: true, immutable: true, bytes};
const inspection = {mime: "image/png", width: 768, height: 1024, durationSeconds: null, approved: true};
function fixture(result: unknown = receipt, stored: unknown = asset, decoded: unknown = inspection) {
  return {poll: vi.fn(async () => result), readPrivate: vi.fn(async () => stored), inspect: vi.fn(async () => decoded)} satisfies MediaVerificationPorts;
}
describe("trusted media outcome verifier (synthetic ports)", () => {
  it("produces the exact settlement RPC shape and stable replay digest", async () => {
    const ports = fixture();
    const result = await verifyMediaOutcome(context, ports);
    expect(result).toEqual({kind: "verified", proof: {p_key: jobKey, p_revision: 2, p_claim: claimToken,
      p_event: expect.stringMatching(/^[a-f0-9-]{36}$/), p_outcome: "verified_output_stored", p_digest: expect.stringMatching(/^[a-f0-9]{64}$/), p_asset: assetId}});
    expect(await verifyMediaOutcome(context, ports)).toEqual(result);
    expect(ports.readPrivate).toHaveBeenCalledWith(context, "output-1", 10 * 1024 * 1024);
    expect(ports.inspect).toHaveBeenCalledWith(bytes);
  });
  it("reconciliation retains evidence identity but uses current revision", async () => {
    const ports = fixture();
    const a = await verifyMediaOutcome(context, ports);
    const b = await verifyMediaOutcome({...context, status: "reconciliation_required", revision: 3}, ports);
    if (a.kind !== "verified" || b.kind !== "verified") throw new Error("expected proof");
    expect(b.proof).toEqual({...a.proof, p_revision: 3});
  });
  it.each([{revision: 1}, {status: "succeeded"}, {workspaceId: "invalid"}, {url: "https://example.invalid"}])("invalid context stops before poll: %j", async change => {
    const ports = fixture();
    expect(await verifyMediaOutcome({...context, ...change}, ports)).toEqual({kind: "deferred", reason: "invalid_context"});
    expect(ports.poll).not.toHaveBeenCalled();
  });
  it.each([{jobKey: "c".repeat(64)}, {fingerprint: "c".repeat(64)}, {workspaceId: userId}, {userId: workspaceId},
    {claimToken: userId}, {provider: "other"}, {requestId: "other"}, {url: "https://example.invalid"}])("rejects mismatched receipt: %j", async change => {
    const ports = fixture({...receipt, ...change});
    expect(await verifyMediaOutcome(context, ports)).toEqual({kind: "deferred", reason: "invalid_receipt"});
    expect(ports.readPrivate).not.toHaveBeenCalled();
  });
  it.each(["pending", "unknown"])("does not settle %s", async status => {
    const ports = fixture({...binding, receiptId: "receipt-1", status});
    expect(await verifyMediaOutcome(context, ports)).toEqual({kind: "deferred", reason: status === "pending" ? "result_pending" : "result_unknown"});
    expect(ports.readPrivate).not.toHaveBeenCalled();
  });
  it.each([["failed", "verified_no_output"], ["cancelled", "verified_provider_cancelled"]])("requires definitive %s", async (status, outcome) => {
    const ports = fixture({...binding, receiptId: "receipt-1", status, definitiveNoOutput: true});
    expect(await verifyMediaOutcome(context, ports)).toMatchObject({kind: "verified", proof: {p_outcome: outcome, p_asset: null}});
    expect(ports.readPrivate).not.toHaveBeenCalled();
    expect(await verifyMediaOutcome(context, fixture({...binding, receiptId: "receipt-1", status, definitiveNoOutput: false}))).toEqual({kind: "deferred", reason: "invalid_receipt"});
  });
  it("does not release on provider timeout", async () => {
    const ports = fixture();
    ports.poll.mockRejectedValueOnce(new Error("timeout"));
    expect(await verifyMediaOutcome(context, ports)).toEqual({kind: "deferred", reason: "provider_unavailable"});
  });
  it.each([{byteLength: 11 * 1024 * 1024}, {mime: "video/mp4"}])("rejects output before storage read: %j", async change => {
    const ports = fixture({...receipt, ...change});
    expect(await verifyMediaOutcome(context, ports)).toEqual({kind: "deferred", reason: "invalid_output"});
    expect(ports.readPrivate).not.toHaveBeenCalled();
  });
  it.each([{jobKey: "c".repeat(64)}, {workspaceId: userId}, {userId: workspaceId}, {outputId: "other"},
    {isPrivate: false}, {immutable: false}, {bytes: new Uint8Array([4,3,2,1])}, {bytes: new Uint8Array([1])}])("rejects asset: %j", async change => {
    const ports = fixture(receipt, {...asset, ...change});
    expect(await verifyMediaOutcome(context, ports)).toEqual({kind: "deferred", reason: "asset_mismatch"});
    expect(ports.inspect).not.toHaveBeenCalled();
  });
  it("does not capture or release when private read fails", async () => {
    const ports = fixture();
    ports.readPrivate.mockRejectedValueOnce(new Error("storage unavailable"));
    expect(await verifyMediaOutcome(context, ports)).toEqual({kind: "deferred", reason: "asset_unavailable"});
  });
  it.each([{mime:"image/jpeg"}, {approved:false}, {width:0}, {durationSeconds:8}])("rejects failed inspection: %j", async change => {
    expect(await verifyMediaOutcome(context, fixture(receipt, asset, {...inspection, ...change}))).toEqual({kind:"deferred",reason:"inspection_failed"});
  });
  it("checks decoded video duration and aspect ratio", async () => {
    const c = {...context, format:"video"};
    const r = {...receipt, mime:"video/mp4"};
    const i = {...inspection, mime:"video/mp4", width:720, height:1280, durationSeconds:8};
    expect(await verifyMediaOutcome(c, fixture(r, asset, i))).toMatchObject({kind:"verified"});
    for (const change of [{durationSeconds:6},{width:1280},{durationSeconds:null}]) {
      expect(await verifyMediaOutcome(c, fixture(r, asset, {...i,...change}))).toEqual({kind:"deferred",reason:"inspection_failed"});
    }
  });
  it("does not accept decoder mutation or failure", async () => {
    const ports = fixture();
    ports.inspect.mockRejectedValueOnce(new Error("invalid media"));
    expect(await verifyMediaOutcome(context, ports)).toEqual({kind:"deferred",reason:"inspection_failed"});
    const mutating = {...ports, inspect: async (input: Uint8Array) => {input[0] = 0; return inspection;}};
    expect(await verifyMediaOutcome(context, mutating)).toEqual({kind:"deferred",reason:"inspection_failed"});
    expect(bytes[0]).toBe(1);
  });
});
