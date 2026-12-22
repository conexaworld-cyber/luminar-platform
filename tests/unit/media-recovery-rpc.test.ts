import { afterEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createMediaRecoveryRpc } from "@/lib/affiliate/media-recovery-rpc";
import { recoverMediaJob } from "@/lib/affiliate/media-recovery";

const key="a".repeat(64), next="b".repeat(64);
const config={projectUrl:"https://example.invalid",serviceCredential:"sb_secret_test"};
afterEach(()=>vi.unstubAllGlobals());
describe("private recovery RPC adapter",()=>{
  it("uses fixed endpoints, bounded page and service headers without redirects",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify([{job_key:next}])));
    vi.stubGlobal("fetch",fetcher);
    expect(await createMediaRecoveryRpc(config).list(1,key)).toEqual([next]);
    expect(fetcher).toHaveBeenCalledWith(config.projectUrl+"/rest/v1/rpc/list_shopee_media_recovery_jobs",expect.objectContaining({
      method:"POST",headers:{apikey:config.serviceCredential,"Content-Type":"application/json"},body:JSON.stringify({p_limit:1,p_after:key}),redirect:"error",cache:"no-store"
    }));
  });
  it("queries exact snapshot and settles at the given revision using legacy JWT",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockImplementation(async()=>new Response(JSON.stringify("succeeded")));
    vi.stubGlobal("fetch",fetcher);
    const rpc=createMediaRecoveryRpc({...config,serviceCredential:"synthetic-jwt"});
    await rpc.load(key);
    await rpc.settle(key,4);
    expect(fetcher).toHaveBeenNthCalledWith(1,config.projectUrl+"/rest/v1/rpc/get_shopee_media_recovery_snapshot",expect.objectContaining({body:JSON.stringify({p_key:key})}));
    expect(fetcher).toHaveBeenNthCalledWith(2,config.projectUrl+"/rest/v1/rpc/settle_shopee_media_job",expect.objectContaining({body:JSON.stringify({p_key:key,p_revision:4}),headers:expect.objectContaining({Authorization:"Bearer synthetic-jwt"})}));
  });
  it.each([0,101,1.5,NaN])("rejects page size %s without network",async limit=>{
    const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
    await expect(createMediaRecoveryRpc(config).list(limit)).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([{rows:[{job_key:key}]},{rows:[{job_key:next},{job_key:next}]},{rows:[{job_key:next,unexpected:true}]},{rows:[{job_key:"invalid"}]}])("rejects malformed or nonadvancing page %#",async ({rows})=>{
    vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify(rows))));
    await expect(createMediaRecoveryRpc(config).list(1,key)).rejects.toThrow();
  });
  it("does not retry uncertain writes or expose response body",async()=>{
    const fetcher=vi.fn(async()=>new Response("sensitive failure",{status:503}));vi.stubGlobal("fetch",fetcher);
    await expect(createMediaRecoveryRpc(config).settle(key,4)).rejects.toThrow("Media recovery RPC failed");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("rejects injected endpoints",()=>{
    for(const projectUrl of ["http://example.invalid","https://example.invalid/path","https://example.invalid/?key=1","https://user@example.invalid"])
      expect(()=>createMediaRecoveryRpc({...config,projectUrl})).toThrow();
  });
});

describe.skipIf(process.env.LUMINAR_MEDIA_RECOVERY_CI!=="yes")("disposable recovery RPC",()=>{
  it("resumes committed cancellation after response loss, verifies terminal capture without provider calls",async()=>{
    expect(process.env.GITHUB_ACTIONS).toBe("true");
    expect(process.env.LUMINAR_DISPOSABLE_DB).toBe("yes");
    expect(JSON.parse(readFileSync("supabase/config.jsonc","utf8")).project_id).toBe("luminar-platform-ci");
    const env=execFileSync("supabase",["status","-o","env"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]});
    const get=(name:string)=>env.split("\n").find(line=>line.startsWith(name+"="))?.slice(name.length+1).replace(/^"|"$/g,"");
    const base=get("API_URL")!;
    expect(["http://127.0.0.1:54321","http://localhost:54321"]).toContain(base);
    const service=get("SECRET_KEY")||get("SERVICE_ROLE_KEY")!;
    expect(Boolean(service)).toBe(true);
    const pending=process.env.LUMINAR_MEDIA_RECOVERY_JOB!,terminal=process.env.LUMINAR_MEDIA_RECOVERY_TERMINAL!;
    const rpc=createMediaRecoveryRpc({projectUrl:base,serviceCredential:service});
    const unavailable=vi.fn(async()=>{throw new Error("No provider call permitted");});
    const verification={poll:unavailable,readPrivate:unavailable,inspect:unavailable};
    expect(await rpc.list(100)).toEqual([pending]);
    expect(await rpc.load(pending)).toEqual({kind:"settle",job:{jobKey:pending,status:"release_pending",revision:2,releaseOutcome:"cancelled"}});
    expect(await recoverMediaJob(pending,{...rpc,verification,settle:async (...args)=>{
      expect(await rpc.settle(...args)).toBe("cancelled");
      throw new Error("Simulated lost response after committed settlement");
    }})).toEqual({kind:"deferred",reason:"settlement_unconfirmed"});
    expect(await rpc.load(pending)).toEqual({kind:"terminal",job:{jobKey:pending,status:"cancelled",revision:3}});
    expect(await rpc.list(100)).toEqual([]);
    expect(await recoverMediaJob(pending,{...rpc,verification})).toEqual({kind:"confirmed",status:"cancelled"});
    expect(await recoverMediaJob(terminal,{...rpc,verification})).toEqual({kind:"confirmed",status:"succeeded"});
    expect(unavailable).not.toHaveBeenCalled();
  },60_000);
});
