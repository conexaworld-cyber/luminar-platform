import { afterEach, describe, expect, it, vi } from "vitest";
import { createPrivateMediaLibrary } from "@/lib/affiliate/media-private-storage";
import { creationStatusLabels } from "@/lib/affiliate/media-creation-history";
import { readStudioCreationHistory } from "@/app/actions/studio-creation-history";

const resolve = vi.hoisted(() => vi.fn());
vi.mock("@/lib/affiliate/media-library-access", () => ({ resolveMediaLibrary: resolve }));
const workspace = "ca200000-0000-4000-8000-000000000001";
const row = { jobKey: "a".repeat(64), productName: "Produto", format: "image", status: "reserved", creditState: "reserved", assetId: null, createdAt: "2026-12-28T00:00:00+00:00" };
const config = { projectUrl: "https://example.invalid", publishableKey: "sb_publishable_fake", accessToken: "user-fixture", serviceCredential: "sb_secret_fake" };
afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });

describe("creation history read-only transport", () => {
  it("reads bounded metadata with the user credential, not service role", async () => {
    const fetcher = vi.fn(async () => Response.json([row]));
    vi.stubGlobal("fetch", fetcher);
    expect(await createPrivateMediaLibrary(config).listHistory(workspace)).toEqual([row]);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith("https://example.invalid/rest/v1/rpc/list_shopee_media_creation_history", expect.objectContaining({
      method: "POST", cache: "no-store", redirect: "error",
      headers: { apikey: config.publishableKey, Authorization: "Bearer " + config.accessToken, "Content-Type": "application/json" },
      body: JSON.stringify({ p_workspace: workspace, p_limit: 20 }),
    }));
  });
  it.each([{ rows: [{...row,status:"unknown"}] }, { rows: [{...row,provider:"secret"}] }, { rows: [row,row] }, { rows: Array(21).fill(row) }])("rejects malformed, excess or duplicate metadata", async ({rows}) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(rows)));
    await expect(createPrivateMediaLibrary(config).listHistory(workspace)).rejects.toThrow();
  });
  it("allows the exact verified asset only on completed jobs", async () => {
    const assetId = "ca500000-0000-4000-8000-000000000001";
    const completed = {...row,status:"succeeded",creditState:"captured",assetId};
    const unavailable = {...row,jobKey:"b".repeat(64),status:"succeeded",creditState:"captured",assetId:null};
    vi.stubGlobal("fetch",vi.fn(async()=>Response.json([completed,unavailable])));
    expect(await createPrivateMediaLibrary(config).listHistory(workspace)).toEqual([completed,unavailable]);
  });
  it.each(["reserved","dispatching","capture_pending","release_pending","reconciliation_required","failed","cancelled"])("rejects a downloadable ID on %s",async status=>{
    vi.stubGlobal("fetch",vi.fn(async()=>Response.json([{...row,status,assetId:"ca500000-0000-4000-8000-000000000001"}])));
    await expect(createPrivateMediaLibrary(config).listHistory(workspace)).rejects.toThrow();
  });
  it.each([
    {status:"succeeded",creditState:"reserved"},
    {status:"failed",creditState:"captured"},
    {status:"dispatching",creditState:"released"},
    {status:"cancelled",creditState:"reserved"},
    {status:"reserved",creditState:"unknown"},
    {status:"reserved",creditState:undefined},
    {status:"succeeded",creditState:"unverified",assetId:"ca500000-0000-4000-8000-000000000001"},
  ])("rejects contradictory or missing credit state: %j",async patch=>{
    vi.stubGlobal("fetch",vi.fn(async()=>Response.json([{...row,...patch}])));
    await expect(createPrivateMediaLibrary(config).listHistory(workspace)).rejects.toThrow();
  });
  it.each([
    {status:"reconciliation_required",creditState:"reserved"},
    {status:"failed",creditState:"released"},
    {status:"cancelled",creditState:"released"},
    {status:"succeeded",creditState:"unverified"},
    {status:"release_pending",creditState:"reserved"},
  ])("preserves verified or uncertain credit state: %j",async patch=>{
    const fixture={...row,...patch};
    vi.stubGlobal("fetch",vi.fn(async()=>Response.json([fixture])));
    expect(await createPrivateMediaLibrary(config).listHistory(workspace)).toEqual([fixture]);
  });
  it("rejects an invalid asset UUID and duplicate asset association", async () => {
    const completed = {...row,status:"succeeded",creditState:"captured",assetId:"ca500000-0000-4000-8000-000000000001"};
    const fetcher=vi.fn().mockResolvedValueOnce(Response.json([{...completed,assetId:"../other"}]))
      .mockResolvedValueOnce(Response.json([completed,{...completed,jobKey:"b".repeat(64)}]));
    vi.stubGlobal("fetch",fetcher);
    await expect(createPrivateMediaLibrary(config).listHistory(workspace)).rejects.toThrow();
    await expect(createPrivateMediaLibrary(config).listHistory(workspace)).rejects.toThrow();
  });
  it("rejects invalid workspace before transport", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch",fetcher);
    await expect(createPrivateMediaLibrary(config).listHistory("foreign")).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("reports all durable statuses without inventing a percentage", () => {
    expect(Object.keys(creationStatusLabels)).toHaveLength(8);
    expect(creationStatusLabels.reconciliation_required).toBe("Em verificação");
  });
});

describe("creation history action", () => {
  it.each(["closed","denied","unavailable"])("passes %s without reading jobs",async status => {
    resolve.mockResolvedValue({status});
    expect(await readStudioCreationHistory()).toEqual({status});
  });
  it("passes only server-verified workspace", async () => {
    const listHistory = vi.fn().mockResolvedValue([row]);
    resolve.mockResolvedValue({status:"ready",workspaceId:workspace,library:{listHistory}});
    expect(await readStudioCreationHistory()).toEqual({status:"ready",items:[row]});
    expect(listHistory).toHaveBeenCalledExactlyOnceWith(workspace);
  });
  it("does not expose backend diagnostic on failure",async () => {
    const listHistory=vi.fn().mockRejectedValue(new Error("private diagnostic"));
    resolve.mockResolvedValue({status:"ready",workspaceId:workspace,library:{listHistory}});
    expect(await readStudioCreationHistory()).toEqual({status:"unavailable"});
  });
});
