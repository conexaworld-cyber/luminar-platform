import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { recoverMediaJob, type MediaRecoveryPorts } from "@/lib/affiliate/media-recovery";

const jobKey = "a".repeat(64);
const otherKey = "c".repeat(64);
const binding = {
  jobKey, fingerprint: "b".repeat(64), workspaceId: "11111111-1111-4111-8111-111111111111",
  userId: "22222222-2222-4222-8222-222222222222", claimToken: "33333333-3333-4333-8333-333333333333",
  provider: "synthetic", requestId: "request-1"
};
const context = {...binding, status: "dispatching", revision: 2, format: "image"};
const verificationSnapshot = {kind: "verify", context};
const bytes = new Uint8Array([1, 2, 3, 4]);
const assetId = "44444444-4444-4444-8444-444444444444";
const outputId = "output-1";
const receipt = {...binding, receiptId: "receipt-1", status: "succeeded", outputId,
  sha256: createHash("sha256").update(bytes).digest("hex"), byteLength: bytes.length, mime: "image/png"};
const asset = {jobKey, workspaceId: binding.workspaceId, userId: binding.userId, assetId, outputId,
  isPrivate: true, immutable: true, bytes};
const inspected = {mime: "image/png", width: 768, height: 1024, durationSeconds: null, approved: true};
function fixture(snapshot: unknown = verificationSnapshot) {
  return {
    load: vi.fn(async (_key: string): Promise<unknown> => snapshot),
    verification: {
      poll: vi.fn(async (): Promise<unknown> => receipt),
      readPrivate: vi.fn(async (): Promise<unknown> => asset),
      inspect: vi.fn(async (): Promise<unknown> => inspected)
    },
    record: vi.fn(async (_proof: Parameters<MediaRecoveryPorts["record"]>[0]): Promise<unknown> => "capture_pending"),
    settle: vi.fn(async (_key: string, _revision: number): Promise<unknown> => "succeeded")
  } satisfies MediaRecoveryPorts;
}
const capturePending = {kind: "settle", job: {jobKey, status: "capture_pending", revision: 3, releaseOutcome: null}};
const terminal = {kind: "terminal", job: {jobKey, status: "succeeded", revision: 4}};

describe("dormant media recovery coordinator (synthetic ports)", () => {
  it("verifies private bytes and records proof before asking the DB to settle", async () => {
    const p = fixture();
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "confirmed", status: "succeeded"});
    expect(p.load).toHaveBeenCalledWith(jobKey);
    expect(p.record).toHaveBeenCalledWith(expect.objectContaining({
      p_key: jobKey, p_revision: 2, p_claim: binding.claimToken, p_outcome: "verified_output_stored", p_asset: assetId
    }));
    expect(p.settle).toHaveBeenCalledWith(jobKey, 3);
    expect(p.record).toHaveBeenCalledTimes(1);
    expect(p.settle).toHaveBeenCalledTimes(1);
    expect(p.record.mock.invocationCallOrder[0]).toBeLessThan(p.settle.mock.invocationCallOrder[0]);
  });
  it("uses revision 3 evidence after claim expiry", async () => {
    const p = fixture({kind: "verify", context: {...context, status: "reconciliation_required", revision: 3}});
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "confirmed", status: "succeeded"});
    expect(p.record).toHaveBeenCalledWith(expect.objectContaining({p_revision: 3}));
    expect(p.settle).toHaveBeenCalledWith(jobKey, 4);
  });
  it.each(["failed", "cancelled"] as const)("records definitive %s before release", async status => {
    const p = fixture();
    p.verification.poll.mockResolvedValue({...binding, receiptId: "receipt-2", status, definitiveNoOutput: true});
    p.record.mockResolvedValue("release_pending");
    p.settle.mockResolvedValue(status);
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "confirmed", status});
    expect(p.record).toHaveBeenCalledWith(expect.objectContaining({p_asset: null,
      p_outcome: status === "failed" ? "verified_no_output" : "verified_provider_cancelled"}));
    expect(p.verification.readPrivate).not.toHaveBeenCalled();
    expect(p.settle).toHaveBeenCalledWith(jobKey, 3);
  });
  it.each(["pending", "unknown"] as const)("does not settle %s", async status => {
    const p = fixture();
    p.verification.poll.mockResolvedValue({...binding, receiptId: "receipt-2", status});
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "deferred", reason: status === "pending" ? "result_pending" : "result_unknown"});
    expect(p.record).not.toHaveBeenCalled();
    expect(p.settle).not.toHaveBeenCalled();
  });
  it("does not release after timeout or failed inspection", async () => {
    const p = fixture();
    p.verification.poll.mockRejectedValueOnce(new Error("timeout"));
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "deferred", reason: "provider_unavailable"});
    p.verification.inspect.mockResolvedValueOnce({...inspected, approved: false});
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "deferred", reason: "inspection_failed"});
    expect(p.record).not.toHaveBeenCalled();
    expect(p.settle).not.toHaveBeenCalled();
  });
  it.each([null, "", "A".repeat(64), {jobKey}])("rejects invalid selector before load", async input => {
    const p = fixture();
    expect(await recoverMediaJob(input, p)).toEqual({kind: "deferred", reason: "invalid_key"});
    expect(p.load).not.toHaveBeenCalled();
  });
  it.each([null, {kind: "verify", context: {...context, jobKey: otherKey}},
    {kind: "settle", job: {...capturePending.job, jobKey: otherKey}},
    {kind: "terminal", job: {...terminal.job, jobKey: otherKey}},
    {kind: "settle", job: {...capturePending.job, revision: 2}},
    {kind: "settle", job: {jobKey, status: "release_pending", revision: 2, releaseOutcome: "failed"}},
    {kind: "settle", job: {...capturePending.job, amount: 100}},
    {kind: "terminal", job: {...terminal.job, revision: 3}},
    {kind: "settle", job: {...capturePending.job, status: "reserved"}}
  ])("rejects invalid or mismatched durable snapshot %#", async snapshot => {
    const p = fixture(snapshot);
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "deferred", reason: "invalid_snapshot"});
    expect(p.verification.poll).not.toHaveBeenCalled();
    expect(p.record).not.toHaveBeenCalled();
    expect(p.settle).not.toHaveBeenCalled();
  });
  it("defers when load is unavailable", async () => {
    const p = fixture();
    p.load.mockRejectedValue(new Error("DB unavailable"));
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "deferred", reason: "snapshot_unavailable"});
    expect(p.record).not.toHaveBeenCalled();
  });
  it("recovers after a committed proof loses its response, without repolling", async () => {
    const p = fixture();
    p.record.mockImplementationOnce(async () => {
      p.load.mockResolvedValue(capturePending);
      throw new Error("response lost after commit");
    });
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "deferred", reason: "record_unconfirmed"});
    expect(p.settle).not.toHaveBeenCalled();
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "confirmed", status: "succeeded"});
    expect(p.verification.poll).toHaveBeenCalledTimes(1);
    expect(p.record).toHaveBeenCalledTimes(1);
    expect(p.settle).toHaveBeenCalledWith(jobKey, 3);
  });
  it("recovers after a committed settlement loses its response by replaying the same revision", async () => {
    const p = fixture(capturePending);
    p.settle.mockImplementationOnce(async () => {
      p.load.mockResolvedValue(terminal);
      throw new Error("response lost after commit");
    });
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "deferred", reason: "settlement_unconfirmed"});
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "confirmed", status: "succeeded"});
    expect(p.settle.mock.calls).toEqual([[jobKey, 3], [jobKey, 3]]);
    expect(p.record).not.toHaveBeenCalled();
    expect(p.verification.poll).not.toHaveBeenCalled();
  });
  it("rechecks a terminal receipt instead of blindly claiming success", async () => {
    const p = fixture(terminal);
    p.settle.mockResolvedValue("failed");
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "deferred", reason: "settlement_unconfirmed"});
    expect(p.settle).toHaveBeenCalledWith(jobKey, 3);
  });
  it("does not mutate again if record returns a conflicting state", async () => {
    const p = fixture();
    p.record.mockResolvedValue("release_pending");
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "deferred", reason: "record_unconfirmed"});
    expect(p.settle).not.toHaveBeenCalled();
  });
  it("replays settlement if concurrent record has already reached expected terminal", async () => {
    const p = fixture();
    p.record.mockResolvedValue("succeeded");
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "confirmed", status: "succeeded"});
    expect(p.settle).toHaveBeenCalledWith(jobKey, 3);
  });
  it("handles a pre-dispatch cancellation from the durable state without provider access", async () => {
    const p = fixture({kind: "settle", job: {jobKey, status: "release_pending", revision: 2, releaseOutcome: "cancelled"}});
    p.settle.mockResolvedValue("cancelled");
    expect(await recoverMediaJob(jobKey, p)).toEqual({kind: "confirmed", status: "cancelled"});
    expect(p.settle).toHaveBeenCalledWith(jobKey, 2);
    expect(p.verification.poll).not.toHaveBeenCalled();
    expect(p.record).not.toHaveBeenCalled();
  });
});
