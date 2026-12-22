import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import { createDistributedMediaRecoveryController } from "@/lib/affiliate/media-recovery-distributed";
import { createAccountMediaRecoveryRpc, createMediaRecoveryRpc } from "@/lib/affiliate/media-recovery-rpc";

const a="a".repeat(64),b="b".repeat(64),c="c".repeat(64),d="d".repeat(64);
const token="11111111-1111-4111-8111-111111111111";
const nextToken="22222222-2222-4222-8222-222222222222";
let now:number;
function fixture(){
  const list=vi.fn(async(_limit:number,_after:string|null):Promise<unknown>=>[a,b,c]);
  const recover=vi.fn(async(_key:string):Promise<unknown>=>({kind:"confirmed",status:"succeeded"}));
  const acquire=vi.fn(async():Promise<unknown>=>({token,after:null}));
  const complete=vi.fn(async(_token:string,_outcome:string,_after:string|null):Promise<unknown>=>true);
  const tick=createDistributedMediaRecoveryController({list,recover},{acquire,complete});
  return {list,recover,acquire,complete,tick};
}
beforeEach(()=>{now=100;vi.spyOn(performance,"now").mockImplementation(()=>now);});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

describe("distributed media admission composition",()=>{
  it("uses durable cursor from another worker and completes exact token",async()=>{
    const f=fixture();
    f.acquire.mockResolvedValueOnce({token:nextToken,after:a});
    f.list.mockResolvedValueOnce([b,c,d]);
    expect(await f.tick()).toEqual({kind:"page",attempted:3,succeeded:3,failed:0,cancelled:0,deferred:0});
    expect(f.list).toHaveBeenCalledWith(3,a);
    expect(f.complete).toHaveBeenCalledWith(nextToken,"page",d);
    expect(await f.tick()).toEqual({kind:"cooldown",retryAfterMs:5000});
    expect(f.acquire).toHaveBeenCalledTimes(1);
  });
  it("never lists or recovers when another worker owns the gate",async()=>{
    const f=fixture();
    f.acquire.mockResolvedValueOnce(null);
    expect(await f.tick()).toEqual({kind:"distributed_busy",retryAfterMs:5000});
    expect(f.list).not.toHaveBeenCalled();
    expect(f.recover).not.toHaveBeenCalled();
    expect(f.complete).not.toHaveBeenCalled();
  });
  it("keeps single flight while completing a slow attempt",async()=>{
    const f=fixture();
    let resolve!:(value:unknown)=>void;
    let ready!:()=>void;
    const entered=new Promise<void>(r=>{ready=r;});
    f.complete.mockImplementationOnce(()=>new Promise(r=>{resolve=r;ready();}));
    const first=f.tick();
    await entered;
    now+=600_000;
    expect(await f.tick()).toEqual({kind:"busy"});
    expect(f.acquire).toHaveBeenCalledTimes(1);
    resolve(true);
    expect(await first).toMatchObject({kind:"page"});
  });
  it("persists exhausted sweep with null cursor",async()=>{
    const f=fixture();
    f.acquire.mockResolvedValueOnce({token,after:c});
    f.list.mockResolvedValueOnce([d]);
    expect(await f.tick()).toMatchObject({kind:"sweep_complete",attempted:1});
    expect(f.complete).toHaveBeenCalledWith(token,"sweep",null);
  });
  it("preserves cursor on failed list or budget exhaustion",async()=>{
    const f=fixture();
    f.acquire.mockResolvedValue({token,after:a});
    f.list.mockRejectedValueOnce(new Error("unknown"));
    expect(await f.tick()).toMatchObject({kind:"unavailable",attempted:0});
    expect(f.complete).toHaveBeenLastCalledWith(token,"unavailable",a);
    now+=5000;
    f.list.mockImplementationOnce(async()=>{now+=60_001;return [b];});
    expect(await f.tick()).toMatchObject({kind:"paused",attempted:0});
    expect(f.complete).toHaveBeenLastCalledWith(token,"unavailable",a);
    expect(f.recover).not.toHaveBeenCalled();
  });
  it("advances only through attempted keys when budget expires mid-page",async()=>{
    const f=fixture();
    f.recover.mockImplementationOnce(async()=>{now+=60_001;return {kind:"deferred",reason:"result_pending"};});
    expect(await f.tick()).toMatchObject({kind:"paused",attempted:1,deferred:1});
    expect(f.complete).toHaveBeenCalledWith(token,"page",a);
    expect(f.recover).toHaveBeenCalledTimes(1);
  });
  it.each([undefined,false,{}, {token,after:"invalid"}])("halts on malformed acquire response %j",async value=>{
    const f=fixture();
    f.acquire.mockResolvedValueOnce(value);
    expect(await f.tick()).toEqual({kind:"admission_unconfirmed"});
    now+=600_000;
    expect(await f.tick()).toEqual({kind:"admission_unconfirmed"});
    expect(f.acquire).toHaveBeenCalledTimes(1);
    expect(f.complete).not.toHaveBeenCalled();
    expect(f.list).not.toHaveBeenCalled();
  });
  it("does not retry a lost acquire response or guess a token",async()=>{
    const f=fixture();
    f.acquire.mockRejectedValueOnce(new Error("private data"));
    expect(await f.tick()).toEqual({kind:"admission_unconfirmed"});
    expect(await f.tick()).toEqual({kind:"admission_unconfirmed"});
    expect(f.acquire).toHaveBeenCalledTimes(1);
    expect(f.complete).not.toHaveBeenCalled();
  });
  it.each([false,null,{}])("halts on unconfirmed completion %j",async result=>{
    const f=fixture();
    f.complete.mockResolvedValueOnce(result);
    expect(await f.tick()).toEqual({kind:"admission_unconfirmed"});
    now+=600_000;
    expect(await f.tick()).toEqual({kind:"admission_unconfirmed"});
    expect(f.acquire).toHaveBeenCalledTimes(1);
    expect(f.complete).toHaveBeenCalledTimes(1);
    expect(f.recover).toHaveBeenCalledTimes(3);
  });
  it("does not replay after lost completion response",async()=>{
    const f=fixture();
    f.complete.mockRejectedValueOnce(new Error("lost response"));
    expect(await f.tick()).toEqual({kind:"admission_unconfirmed"});
    expect(await f.tick()).toEqual({kind:"admission_unconfirmed"});
    expect(f.complete).toHaveBeenCalledTimes(1);
    expect(f.acquire).toHaveBeenCalledTimes(1);
  });
  it("uses fixed service-only RPC paths and validates completion before I/O",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockImplementation(async()=>Response.json(true));
    vi.stubGlobal("fetch",fetcher);
    const rpc=createMediaRecoveryRpc({projectUrl:"https://example.invalid",serviceCredential:"sb_secret_fixture"});
    await rpc.acquireAdmission();
    await rpc.completeAdmission(token,"page",a);
    expect(fetcher.mock.calls.map(([url,init])=>[String(url),init?.body])).toEqual([
      ["https://example.invalid/rest/v1/rpc/acquire_shopee_media_recovery_admission","{}"],
      ["https://example.invalid/rest/v1/rpc/complete_shopee_media_recovery_admission",JSON.stringify({p_token:token,p_outcome:"page",p_after:a})]
    ]);
    await expect(rpc.completeAdmission("not-a-token","page",a)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe("independent account recovery composition",()=>{
  const user=(i:number)=>"abcdefab-1234-4234-8234-"+i.toString(16).padStart(12,"0");
  const config={projectUrl:"https://example.invalid",serviceCredential:"sb_secret_fixture"};
  it("binds every admission, page, snapshot and completion to one account",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockImplementation(async(url)=>{
      const endpoint=String(url).split("/").at(-1);
      return Response.json(endpoint==="list_shopee_media_account_recovery_jobs"?[{job_key:b}]:true);
    });
    vi.stubGlobal("fetch",fetcher);
    const rpc=createAccountMediaRecoveryRpc(config,user(1));
    await rpc.acquireAdmission();
    await rpc.list(1,a);
    await rpc.load(b);
    await rpc.completeAdmission(token,"sweep",null);
    expect(fetcher.mock.calls.map(([url,init])=>[String(url).split("/").at(-1),JSON.parse(String(init?.body))])).toEqual([
      ["acquire_shopee_media_account_recovery_admission",{p_user:user(1)}],
      ["list_shopee_media_account_recovery_jobs",{p_user:user(1),p_limit:1,p_after:a}],
      ["get_shopee_media_account_recovery_snapshot",{p_user:user(1),p_key:b}],
      ["complete_shopee_media_account_recovery_admission",{p_user:user(1),p_token:token,p_outcome:"sweep",p_after:null}]
    ]);
    expect(()=>createAccountMediaRecoveryRpc(config,"invalid")).toThrow();
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
  it("runs 500 account lanes without waiting for one stalled account or sharing cursor",async()=>{
    let release!:()=>void;
    const stalled=new Promise<void>(resolve=>{release=resolve;});
    const users=Array.from({length:500},(_,i)=>user(i+1));
    const seen=new Set<string>();
    const fetcher=vi.fn<typeof fetch>().mockImplementation(async(url,init)=>{
      const endpoint=String(url).split("/").at(-1);
      const body=JSON.parse(String(init?.body));
      if(endpoint==="acquire_shopee_media_account_recovery_admission"){
        seen.add(body.p_user);
        return Response.json({token:body.p_user,after:null});
      }
      if(endpoint==="list_shopee_media_account_recovery_jobs"){
        expect(body.p_after).toBeNull();
        if(body.p_user===users[0])await stalled;
        return Response.json([{job_key:a}]);
      }
      if(endpoint==="complete_shopee_media_account_recovery_admission"){
        expect(body.p_token).toBe(body.p_user);
        expect(body.p_outcome).toBe("sweep");
        return Response.json(true);
      }
      throw new Error("Unexpected RPC");
    });
    vi.stubGlobal("fetch",fetcher);
    const ticks=users.map(u=>{
      const rpc=createAccountMediaRecoveryRpc(config,u);
      return createDistributedMediaRecoveryController({list:rpc.list,recover:async()=>({kind:"confirmed",status:"succeeded"})},
        {acquire:rpc.acquireAdmission,complete:rpc.completeAdmission});
    });
    const first=ticks[0]();
    try {
      const rest=await Promise.all(ticks.slice(1).map(tick=>tick()));
      expect(rest.every(r=>r.kind==="sweep_complete"&&r.succeeded===1)).toBe(true);
      expect(seen.size).toBe(500);
      expect(await ticks[0]()).toEqual({kind:"busy"});
    } finally {release();}
    expect(await first).toMatchObject({kind:"sweep_complete",succeeded:1});
  });
});
