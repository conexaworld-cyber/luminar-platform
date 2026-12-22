import { describe, expect, it, vi } from "vitest";
import { runMediaRecoveryBatch } from "@/lib/affiliate/media-recovery-batch";

const a="a".repeat(64), b="b".repeat(64), c="c".repeat(64);
function ports(keys:unknown) {
  return {list:vi.fn(async()=>keys),recover:vi.fn(async(_key:string):Promise<unknown>=>({kind:"confirmed",status:"succeeded"}))};
}
describe("bounded durable media recovery batch",()=>{
  it("processes a full page in order, exactly once and returns the resume cursor",async()=>{
    const p=ports([a,b,c]);
    p.recover.mockResolvedValueOnce({kind:"deferred",reason:"result_pending"})
      .mockResolvedValueOnce({kind:"confirmed",status:"cancelled"});
    expect(await runMediaRecoveryBatch({},p)).toEqual({
      kind:"completed",attempted:3,succeeded:1,failed:0,cancelled:1,deferred:1,nextAfter:c,sweepComplete:false});
    expect(p.list).toHaveBeenCalledWith(3,null);
    expect(p.recover.mock.calls).toEqual([[a],[b],[c]]);
  });
  it("resumes strictly after a cursor and resets only on an exhausted page",async()=>{
    const p=ports([b,c]);
    expect(await runMediaRecoveryBatch({after:a},p)).toMatchObject({kind:"completed",attempted:2,nextAfter:null,sweepComplete:true});
    expect(p.list).toHaveBeenCalledWith(3,a);
    expect(p.recover.mock.calls).toEqual([[b],[c]]);
    const q=ports([]);
    expect(await runMediaRecoveryBatch({after:c},q)).toMatchObject({kind:"completed",attempted:0,nextAfter:null,sweepComplete:true});
  });
  it.each([{maxJobs:11},{maxJobs:0},{after:"../evil"},{maxElapsedMs:200_000},{maxElapsedMs:0},{unexpected:true}])(
    "rejects invalid options %j without I/O",async options=>{
      const p=ports([]);
      expect(await runMediaRecoveryBatch(options,p)).toMatchObject({kind:"invalid_options",attempted:0,sweepComplete:false});
      expect(p.list).not.toHaveBeenCalled();
    });
  it.each([{keys:[b,a]},{keys:[a,a]},{keys:[a,b,c,"d".repeat(64)]},{keys:["invalid"]},{keys:null}])("rejects malformed page %j before recovery",async ({keys})=>{
    const p=ports(keys);
    expect(await runMediaRecoveryBatch({},p)).toMatchObject({kind:"unavailable",attempted:0,sweepComplete:false});
    expect(p.recover).not.toHaveBeenCalled();
  });
  it("rejects a regressing or repeated cursor",async()=>{
    const p=ports([a,b]);
    expect(await runMediaRecoveryBatch({after:a},p)).toMatchObject({kind:"unavailable",nextAfter:a});
    expect(p.recover).not.toHaveBeenCalled();
  });
  it("preserves cursor on failed list",async()=>{
    const p=ports([]);
    p.list.mockRejectedValueOnce(new Error("lost"));
    expect(await runMediaRecoveryBatch({after:a},p)).toMatchObject({kind:"unavailable",nextAfter:a,attempted:0});
  });
  it("continues after an uncertain or malformed recovery without retrying or exposing raw error",async()=>{
    const p=ports([a,b,c]);
    p.recover.mockRejectedValueOnce(new Error("secret"))
      .mockResolvedValueOnce({kind:"confirmed",status:"unknown"}).mockResolvedValueOnce({kind:"confirmed",status:"failed"});
    const result=await runMediaRecoveryBatch({},p);
    expect(result).toMatchObject({kind:"completed",attempted:3,deferred:2,failed:1,nextAfter:c});
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(p.recover).toHaveBeenCalledTimes(3);
  });
  it("stops admission between jobs, resumes from the last attempted key",async()=>{
    const time=vi.spyOn(performance,"now").mockReturnValueOnce(0).mockReturnValueOnce(10).mockReturnValueOnce(1100);
    try {
      const p=ports([a,b,c]);
      expect(await runMediaRecoveryBatch({maxElapsedMs:1000},p)).toMatchObject({kind:"paused",attempted:1,nextAfter:a,sweepComplete:false});
      expect(p.recover.mock.calls).toEqual([[a]]);
    } finally { time.mockRestore(); }
  });
  it("does not start a job when list itself exhausted admission budget",async()=>{
    const time=vi.spyOn(performance,"now").mockReturnValueOnce(0).mockReturnValueOnce(1200);
    try {
      const p=ports([b]);
      expect(await runMediaRecoveryBatch({after:a,maxElapsedMs:1000},p)).toMatchObject({kind:"paused",attempted:0,nextAfter:a});
      expect(p.recover).not.toHaveBeenCalled();
    } finally { time.mockRestore(); }
  });
});
