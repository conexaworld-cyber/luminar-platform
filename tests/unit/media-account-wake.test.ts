import { afterEach,describe,expect,it,vi } from "vitest";
import { consumeAccountVideoWake,publishAccountVideoWake,repairAccountVideoWakesPage } from "@/lib/affiliate/media-account-wake";

const id=(i:number)=>"abcdefab-1234-4234-8234-"+i.toString(16).padStart(12,"0");
const wake=(i:number)=>({kind:"account-video-wake",version:1,userId:id(i)});
const event=(i:number)=>({userId:id(i),jobKey:i.toString(16).padStart(64,"0"),revision:1 as const});
function fixture(count=500){
  const events=Array.from({length:count},(_,i)=>event(i+1));
  const claimed=new Set<string>();
  const takeDue=vi.fn(async(u:string)=>events.filter(e=>e.userId===u&&!claimed.has(e.jobKey)));
  const claim=vi.fn(async(e:ReturnType<typeof event>)=>{
    if(claimed.has(e.jobKey))return null;
    claimed.add(e.jobKey);
    return {...e,revision:2,claimToken:e.userId,claimExpiresAt:"2099-01-01T00:00:00Z",
      actionKey:"affiliate.shopee.video.grok_lite.generate",productName:"Sintético",benefit:"Teste",channel:"shopee"};
  });
  const begin=vi.fn(async()=>true);
  const submit=vi.fn(async(plan:{jobKey:string})=>({request_id:"synthetic-"+plan.jobKey}));
  const bind=vi.fn(async()=>true);
  const listDueAccounts=vi.fn(async(after:string|null,limit:number)=>events
    .filter(e=>!claimed.has(e.jobKey)&&(after===null||e.userId>after)).slice(0,limit).map(e=>e.userId));
  return {takeDue,claim,begin,submit,bind,listDueAccounts};
}
afterEach(()=>vi.useRealTimers());
describe("trusted account video wake",()=>{
  it("accepts only the exact account envelope; never calls worker on invalid input",async()=>{
    const p=fixture();
    for(const raw of [{...wake(1),jobKey:event(1).jobKey},{...wake(1),version:2},{...wake(1),userId:"invalid"},null]){
      expect(await consumeAccountVideoWake(raw,p)).toMatchObject({kind:"invalid_wake",attempted:0});
    }
    expect(p.takeDue).not.toHaveBeenCalled();
    expect(await consumeAccountVideoWake(wake(1),p)).toMatchObject({kind:"completed",bound:1});
    expect(p.takeDue).toHaveBeenCalledWith(id(1),3);
    expect(p.submit).toHaveBeenCalledTimes(1);
  });
  it("publishes only account identity, with strict acknowledgement",async()=>{
    const publish=vi.fn(async():Promise<unknown>=>true);
    expect(await publishAccountVideoWake("bad",{publish})).toEqual({kind:"invalid_account"});
    expect(publish).not.toHaveBeenCalled();
    expect(await publishAccountVideoWake(id(1),{publish})).toEqual({kind:"acknowledged"});
    expect(publish).toHaveBeenCalledWith(wake(1),expect.any(AbortSignal));
    publish.mockResolvedValueOnce({ok:true});
    expect(await publishAccountVideoWake(id(1),{publish})).toEqual({kind:"unconfirmed"});
    publish.mockRejectedValueOnce(new Error("private transport detail"));
    expect(await publishAccountVideoWake(id(1),{publish})).toEqual({kind:"unconfirmed"});
  });
  it("recovers a missed wake from durable discovery; duplicate delivery cannot double-submit",async()=>{
    const p=fixture(1);
    const publish=vi.fn(async():Promise<unknown>=>{throw new Error("lost before acceptance");});
    expect(await publishAccountVideoWake(id(1),{publish})).toMatchObject({kind:"unconfirmed"});
    const tasks:ReturnType<typeof consumeAccountVideoWake>[]=[];
    publish.mockImplementation(async()=>{tasks.push(consumeAccountVideoWake(wake(1),p));return true;});
    expect(await repairAccountVideoWakesPage(null,{...p,publish})).toMatchObject({kind:"completed",acknowledged:1,sweepComplete:true});
    await Promise.all(tasks);
    await consumeAccountVideoWake(wake(1),p);
    expect(p.submit).toHaveBeenCalledTimes(1);
    expect(await repairAccountVideoWakesPage(null,{...p,publish})).toMatchObject({attempted:0,sweepComplete:true});
  });
  it("500 independent wakes over pages while the first worker remains held",async()=>{
    const p=fixture(),tasks=new Map<string,ReturnType<typeof consumeAccountVideoWake>>();
    let release!:()=>void,entered!:()=>void;
    const hold=new Promise<void>(r=>{release=r;});
    const started=new Promise<void>(r=>{entered=r;});
    p.submit.mockImplementationOnce(async plan=>{entered();await hold;return {request_id:"synthetic-"+plan.jobKey};});
    const publish=vi.fn(async(raw:unknown)=>{
      const u=(raw as {userId:string}).userId;
      tasks.set(u,consumeAccountVideoWake(raw,p));return true;
    });
    let cursor:string|null=null;
    try{
      for(let page=0;page<5;page++){
        const report=await repairAccountVideoWakesPage(cursor,{...p,publish});
        expect(report).toMatchObject({kind:"completed",attempted:100,acknowledged:100,sweepComplete:false});
        cursor=report.nextAfter;
        if(page===0)await started;
      }
      expect(await repairAccountVideoWakesPage(cursor,{...p,publish})).toMatchObject({attempted:0,sweepComplete:true,nextAfter:null});
      expect(tasks.size).toBe(500);
      const rest=await Promise.all([...tasks].filter(([u])=>u!==id(1)).map(([,task])=>task));
      expect(rest.every(r=>r.kind==="completed"&&r.bound===1)).toBe(true);
      expect(p.bind).toHaveBeenCalledTimes(499);
    }finally{release();}
    expect(await tasks.get(id(1))).toMatchObject({kind:"completed",bound:1});
    expect(p.bind).toHaveBeenCalledTimes(500);
  });
  it("rejects a malformed, repeated or backwards page without publishing",async()=>{
    const publish=vi.fn(async()=>true),listDueAccounts=vi.fn(async():Promise<unknown>=>[]);
    expect(await repairAccountVideoWakesPage("bad",{publish,listDueAccounts})).toMatchObject({kind:"invalid_cursor"});
    expect(listDueAccounts).not.toHaveBeenCalled();
    for(const page of [[id(2),id(2)],[id(3),id(2)],[id(1)],["bad"],Array.from({length:101},(_,i)=>id(i+2))]){
      listDueAccounts.mockResolvedValueOnce(page);
      expect(await repairAccountVideoWakesPage(id(1),{publish,listDueAccounts})).toMatchObject({kind:"unavailable",nextAfter:id(1),attempted:0});
    }
    listDueAccounts.mockRejectedValueOnce(new Error("lost"));
    expect(await repairAccountVideoWakesPage(id(1),{publish,listDueAccounts})).toMatchObject({kind:"unavailable",nextAfter:id(1)});
    expect(publish).not.toHaveBeenCalled();
  });
  it("one stalled ACK does not stop other wakes; deadline permits subsequent pages",async()=>{
    vi.useFakeTimers();
    const users=Array.from({length:100},(_,i)=>id(i+1));
    const signals:AbortSignal[]=[];
    const publish=vi.fn(async(raw:{userId:string},signal:AbortSignal)=>{
      signals.push(signal);
      return raw.userId===id(1)?new Promise<never>(()=>{}):true;
    });
    const listDueAccounts=vi.fn(async()=>users);
    const pending=repairAccountVideoWakesPage(null,{publish,listDueAccounts});
    await vi.advanceTimersByTimeAsync(0);
    expect(publish).toHaveBeenCalledTimes(100);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await pending).toEqual({kind:"completed",nextAfter:id(100),sweepComplete:false,attempted:100,acknowledged:99,unconfirmed:1});
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
  });
  it("late accepted-but-unconfirmed wake is safe on repeat delivery",async()=>{
    const p=fixture(1);
    const publish=vi.fn(async(raw:unknown)=>{await consumeAccountVideoWake(raw,p);throw new Error("ack lost");});
    expect(await publishAccountVideoWake(id(1),{publish})).toMatchObject({kind:"unconfirmed"});
    expect(await consumeAccountVideoWake(wake(1),p)).toMatchObject({bound:0});
    expect(p.submit).toHaveBeenCalledTimes(1);
  });
});
