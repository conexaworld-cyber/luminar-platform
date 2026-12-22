import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMediaRecoveryController } from "@/lib/affiliate/media-recovery-controller";

const a="a".repeat(64),b="b".repeat(64),c="c".repeat(64),d="d".repeat(64);
const success={kind:"confirmed",status:"succeeded"};
const pending={kind:"deferred",reason:"result_pending"};
let now:number;
function fixture(keys:unknown=[]){
  const list=vi.fn(async(_limit:number,_after:string|null):Promise<unknown>=>keys);
  const recover=vi.fn(async(_key:string):Promise<unknown>=>success);
  return {list,recover,tick:createMediaRecoveryController({list,recover})};
}
beforeEach(()=>{now=100;vi.spyOn(performance,"now").mockImplementation(()=>now);});
afterEach(()=>vi.restoreAllMocks());

describe("local single-flight media recovery controller",()=>{
  it("admits only one invocation while the list is in flight",async()=>{
    const f=fixture();
    let resolve!: (value:unknown)=>void;
    f.list.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
    const first=f.tick();
    expect(await f.tick()).toEqual({kind:"busy"});
    expect(f.list).toHaveBeenCalledTimes(1);
    resolve([a]);
    expect(await first).toMatchObject({kind:"sweep_complete",attempted:1,succeeded:1,retryAfterMs:60_000});
    expect(f.recover).toHaveBeenCalledTimes(1);
    expect(f.recover).toHaveBeenCalledWith(a);
  });
  it("keeps the admission slot during slow recovery even beyond the budget",async()=>{
    const f=fixture([a,b,c]);
    let resolve!: (value:unknown)=>void;
    let started!:()=>void;
    const entered=new Promise<void>(r=>{started=r;});
    f.recover.mockImplementationOnce(()=>new Promise(r=>{resolve=r;started();}));
    const first=f.tick();
    await entered;
    now+=180_000;
    expect(await f.tick()).toEqual({kind:"busy"});
    resolve(success);
    expect(await first).toMatchObject({kind:"paused",attempted:1,retryAfterMs:5_000});
    expect(f.recover).toHaveBeenCalledTimes(1);
    expect(await f.tick()).toEqual({kind:"cooldown",retryAfterMs:5_000});
    now+=5_000;
    f.list.mockResolvedValueOnce([b,c]);
    expect(await f.tick()).toMatchObject({kind:"sweep_complete",attempted:2});
    expect(f.list).toHaveBeenLastCalledWith(3,a);
  });
  it("advances pages, waits after a sweep, then revisits earlier pending jobs",async()=>{
    const f=fixture([a,b,c]);
    f.recover.mockResolvedValueOnce(pending);
    expect(await f.tick()).toEqual({kind:"page",attempted:3,succeeded:2,failed:0,cancelled:0,deferred:1,retryAfterMs:5_000});
    now+=4_999;
    expect(await f.tick()).toEqual({kind:"cooldown",retryAfterMs:1});
    now++;
    f.list.mockResolvedValueOnce([d]);
    expect(await f.tick()).toMatchObject({kind:"sweep_complete",retryAfterMs:60_000});
    expect(f.list).toHaveBeenLastCalledWith(3,c);
    now+=59_999;
    expect(await f.tick()).toEqual({kind:"cooldown",retryAfterMs:1});
    now++;
    f.list.mockResolvedValueOnce([a]);
    expect(await f.tick()).toMatchObject({kind:"sweep_complete",attempted:1});
    expect(f.list).toHaveBeenLastCalledWith(3,null);
    expect(f.recover.mock.calls).toEqual([[a],[b],[c],[d],[a]]);
  });
  it("backs off list failures with a cap and resets after a valid page",async()=>{
    const f=fixture();
    const delays=[30_000,60_000,120_000,240_000,300_000,300_000];
    for(const delay of delays){
      f.list.mockRejectedValueOnce(new Error("private detail"));
      const result=await f.tick();
      expect(result).toMatchObject({kind:"unavailable",attempted:0,retryAfterMs:delay});
      expect(JSON.stringify(result)).not.toContain("private detail");
      expect(await f.tick()).toEqual({kind:"cooldown",retryAfterMs:delay});
      now+=delay;
    }
    expect(f.recover).not.toHaveBeenCalled();
    expect(await f.tick()).toMatchObject({kind:"sweep_complete",retryAfterMs:60_000});
    now+=60_000;
    f.list.mockResolvedValueOnce([b,a]);
    expect(await f.tick()).toMatchObject({kind:"unavailable",retryAfterMs:30_000});
  });
  it("keeps the last cursor when list is unavailable, without skipping jobs",async()=>{
    const f=fixture([a,b,c]);
    await f.tick();
    now+=5_000;
    f.list.mockRejectedValueOnce(new Error("unavailable"));
    expect(await f.tick()).toMatchObject({kind:"unavailable",retryAfterMs:30_000});
    expect(f.list).toHaveBeenLastCalledWith(3,c);
    now+=30_000;
    f.list.mockResolvedValueOnce([d]);
    expect(await f.tick()).toMatchObject({kind:"sweep_complete",attempted:1});
    expect(f.list).toHaveBeenLastCalledWith(3,c);
  });
  it("backs off when list exhausts admission before any job starts",async()=>{
    const f=fixture([a]);
    f.list.mockImplementationOnce(async()=>{now+=60_001;return [a];});
    expect(await f.tick()).toMatchObject({kind:"paused",attempted:0,retryAfterMs:30_000});
    expect(f.recover).not.toHaveBeenCalled();
    now+=30_000;
    expect(await f.tick()).toMatchObject({kind:"sweep_complete",attempted:1});
    expect(f.list).toHaveBeenLastCalledWith(3,null);
  });
  it("never retries uncertain work in the same page or exposes job keys",async()=>{
    const f=fixture([a,b,c]);
    f.recover.mockRejectedValueOnce(new Error("secret")).mockResolvedValueOnce({kind:"confirmed",status:"cancelled"});
    const result=await f.tick();
    expect(result).toEqual({kind:"page",attempted:3,succeeded:1,cancelled:1,failed:0,deferred:1,retryAfterMs:5_000});
    expect(JSON.stringify(result)).not.toContain(a);
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(f.recover.mock.calls).toEqual([[a],[b],[c]]);
  });
  it("does not start list or recovery at construction and treats new process as fresh sweep",async()=>{
    const f=fixture([a,b,c]);
    expect(f.list).not.toHaveBeenCalled();
    expect(f.recover).not.toHaveBeenCalled();
    await f.tick();
    const restarted=createMediaRecoveryController(f);
    f.list.mockResolvedValueOnce([]);
    expect(await restarted()).toMatchObject({kind:"sweep_complete",attempted:0});
    expect(f.list).toHaveBeenLastCalledWith(3,null);
  });
});
