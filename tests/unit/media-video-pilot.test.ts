import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readdir, readFile, rm, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createLocalPilotJournal, planSyntheticVideoPilot, runSyntheticVideoPilot } from "@/lib/affiliate/media-video-pilot";

const pilotId="a4b58118-5190-4d0a-9b2f-81cf3b42bb00";
const grok="grok-imagine-video-1.5-lite",fal="fal-minimax-h3-max";
const spec={pilotId,providers:[grok,fal],budgetCents:200};
const approval={pilotId,budgetCents:200,priceReviewedOn:"2026-12-22",mode:"simulation_only"};
const dirs:string[]=[];
async function journal() {
  const dir=await mkdtemp(join(tmpdir(),"luminar-pilot-test-"));
  dirs.push(dir);
  return {dir,journal:await createLocalPilotJournal(dir)};
}
afterEach(async()=>{await Promise.all(dirs.splice(0).map(dir=>rm(dir,{recursive:true,force:true})));});
describe("offline synthetic video pilot",()=>{
  it("computes transparent 8s estimates and a conservative non-guaranteed allowance",()=>{
    const p=planSyntheticVideoPilot(spec);
    expect(p).toMatchObject({estimatedCents:56,allowanceCents:105,withinAllowance:true,priceDate:"2026-12-22"});
    expect(p.items[0]).toMatchObject({provider:grok,estimatedCents:16,request:{url:"https://api.grok.com/v1/videos/generations",
      body:{model:grok,duration:8,aspect_ratio:"9:16",resolution:"480p",generate_audio:false}}});
    expect(p.items[1]).toMatchObject({provider:fal,estimatedCents:40,request:{url:"https://queue.fal.run/minimax/h3-max/text-to-video",
      body:{duration:8,aspect_ratio:"9:16",resolution:"480P",generate_audio:false,enable_safety_checker:true}}});
  });
  it.each([{providers:[grok,grok]},{providers:["arbitrary"]},{budgetCents:201},{prompt:"user data"},{duration:10}])(
    "rejects an invalid plan %j",change=>expect(()=>planSyntheticVideoPilot({...spec,...change})).toThrow());
  it("blocks insufficient allowance or mismatched approval before I/O",async()=>{
    const ports={journal:{start:vi.fn(),claim:vi.fn(),bind:vi.fn()},simulateSubmit:vi.fn()};
    expect(await runSyntheticVideoPilot({...spec,budgetCents:104},{...approval,budgetCents:104},ports)).toEqual({kind:"blocked",attempts:[]});
    expect(await runSyntheticVideoPilot(spec,{...approval,mode:"live"},ports)).toEqual({kind:"blocked",attempts:[]});
    expect(await runSyntheticVideoPilot(spec,{...approval,budgetCents:100},ports)).toEqual({kind:"blocked",attempts:[]});
    expect(ports.journal.start).not.toHaveBeenCalled();expect(ports.simulateSubmit).not.toHaveBeenCalled();
  });
  it("records one immutable plan, intents and receipts; replay cannot submit again",async()=>{
    const f=await journal();
    const submit=vi.fn(async()=>({request_id:"synthetic-id"}));
    const p={journal:f.journal,simulateSubmit:submit};
    expect(await runSyntheticVideoPilot(spec,approval,p)).toEqual({kind:"recorded",attempts:[
      {provider:grok,state:"bound"},{provider:fal,state:"bound"}]});
    const files=await readdir(f.dir);
    expect(files).toHaveLength(5);
    const persisted=JSON.parse(await readFile(join(f.dir,pilotId+"-"+grok+".receipt.json"),"utf8"));
    expect(persisted).toMatchObject({pilotId,provider:grok,requestId:"synthetic-id"});
    const reloaded=await createLocalPilotJournal(f.dir);
    expect(await runSyntheticVideoPilot(spec,approval,{journal:reloaded,simulateSubmit:submit})).toMatchObject({kind:"held"});
    expect(submit).toHaveBeenCalledTimes(2);
    expect(await readdir(f.dir)).toEqual(files);
  });
  it("stops the pilot on a lost response, no fallback, same pilot stays held after restart",async()=>{
    const f=await journal();
    const submit=vi.fn(async()=>{throw new Error("secret");});
    const result=await runSyntheticVideoPilot(spec,approval,{journal:f.journal,simulateSubmit:submit});
    expect(result).toEqual({kind:"held",attempts:[{provider:grok,state:"held"},{provider:fal,state:"not_attempted"}]});
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(await readdir(f.dir)).toHaveLength(2);
    const again=await createLocalPilotJournal(f.dir);
    expect(await runSyntheticVideoPilot(spec,approval,{journal:again,simulateSubmit:submit})).toMatchObject({kind:"held"});
    expect(submit).toHaveBeenCalledOnce();
  });
  it("rejects unsafe provider identifiers and holds instead of sending to alternative",async()=>{
    const f=await journal();const submit=vi.fn(async()=>({request_id:"../other"}));
    expect(await runSyntheticVideoPilot(spec,approval,{journal:f.journal,simulateSubmit:submit})).toMatchObject({kind:"held"});
    expect(submit).toHaveBeenCalledOnce();expect(await readdir(f.dir)).toHaveLength(2);
  });
  it("two concurrent processes/instances using the same pilot directory admit only one plan",async()=>{
    const f=await journal(),other=await createLocalPilotJournal(f.dir);
    const submit=vi.fn(async()=>({request_id:"synthetic-id"}));
    const r=await Promise.all([runSyntheticVideoPilot(spec,approval,{journal:f.journal,simulateSubmit:submit}),
      runSyntheticVideoPilot({...spec,providers:[fal]},approval,{journal:other,simulateSubmit:submit})]);
    expect(r.map(x=>x.kind).sort()).toEqual(["held","recorded"]);
    expect(submit.mock.calls.length).toBeLessThanOrEqual(2);
  });
  it("rejects a conflicting receipt digest and a non-private folder",async()=>{
    const f=await journal();
    expect(await f.journal.claim(pilotId,grok,"a".repeat(64))).toBe(true);
    expect(await f.journal.bind(pilotId,grok,"b".repeat(64),"synthetic-id")).toBe(false);
    await chmod(f.dir,0o755);
    await expect(createLocalPilotJournal(f.dir)).rejects.toThrow("Private Linux pilot directory required");
    await chmod(f.dir,0o700);
  });
  it.each(["plan","simulate","simulate-loss"])("CLI %s is offline and reports no real generation",async mode=>{
    const r=await promisify(execFile)(process.execPath,["--conditions=react-server","--experimental-strip-types",
      "scripts/studio-video-pilot.mjs",mode],{encoding:"utf8",timeout:15_000,maxBuffer:64*1024});
    const result=JSON.parse(r.stdout);
    expect(result).toMatchObject({mode,actualCostCents:0,realGeneration:false,estimatedCents:56});
    if(mode==="simulate") expect(result).toMatchObject({first:{kind:"recorded"},replay:{kind:"held"},simulatedCalls:2});
    if(mode==="simulate-loss") expect(result).toMatchObject({first:{kind:"held"},replay:{kind:"held"},simulatedCalls:1});
  },20_000);
});
