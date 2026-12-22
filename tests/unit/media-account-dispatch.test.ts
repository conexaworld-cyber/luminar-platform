import { afterEach,describe,expect,it,vi } from "vitest";
import { createAccountVideoDispatchRpc,dispatchAccountVideoEvent,runAccountVideoDispatchTick } from "@/lib/affiliate/media-account-dispatch";

const event=(i:number)=>({userId:"abcdefab-1234-4234-8234-"+i.toString(16).padStart(12,"0"),jobKey:i.toString(16).padStart(64,"0"),revision:1 as const});
const claim=(e:ReturnType<typeof event>)=>({...e,revision:2,claimToken:e.userId,
  claimExpiresAt:"2099-01-01T00:00:00Z",actionKey:"affiliate.shopee.video.grok_lite.generate",
  productName:"Produto sintético",benefit:"Benefício sintético",channel:"shopee"});
function fixture(){
  const claimed=new Set<string>(),intents=new Set<string>();
  const ports={
    claim:vi.fn(async(e:ReturnType<typeof event>):Promise<unknown>=>{
      if(claimed.has(e.jobKey))return null;
      claimed.add(e.jobKey);return claim(e);
    }),
    begin:vi.fn(async(_u:string,k:string):Promise<unknown>=>{
      if(intents.has(k))return false;
      intents.add(k);return true;
    }),
    submit:vi.fn(async(plan:{jobKey:string}):Promise<unknown>=>({request_id:"synthetic-"+plan.jobKey})),
    bind:vi.fn(async():Promise<unknown>=>true)
  };
  return ports;
}
afterEach(()=>vi.unstubAllGlobals());
describe("account video dispatch event",()=>{
  it("verifies identity and job from durable claim before intent",async()=>{
    for(const wrong of [{...claim(event(1)),userId:event(2).userId},{...claim(event(1)),jobKey:event(2).jobKey}]){
      const p=fixture();p.claim.mockResolvedValueOnce(wrong);
      expect(await dispatchAccountVideoEvent(event(1),p)).toEqual({kind:"deferred",reason:"invalid_claim"});
      expect(p.begin).not.toHaveBeenCalled();expect(p.submit).not.toHaveBeenCalled();
    }
  });
  it("rejects client supplied provider or revision before RPC",async()=>{
    const p=fixture();
    expect(await dispatchAccountVideoEvent({...event(1),provider:"grok"},p)).toMatchObject({reason:"invalid_event"});
    expect(await dispatchAccountVideoEvent({...event(1),revision:2},p)).toMatchObject({reason:"invalid_event"});
    expect(p.claim).not.toHaveBeenCalled();
  });
  it("duplicate delivery does not submit twice; receipt is not exposed",async()=>{
    const p=fixture(),e=event(1);
    const reports=await Promise.all([dispatchAccountVideoEvent(e,p),dispatchAccountVideoEvent(e,p)]);
    expect(reports).toContainEqual({kind:"bound"});
    expect(reports).toContainEqual({kind:"deferred",reason:"not_admitted"});
    expect(p.submit).toHaveBeenCalledTimes(1);
    expect(p.bind).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(reports)).not.toContain(e.jobKey);
  });
  it("lost claim and lost submission do not retry or fallback",async()=>{
    const p=fixture();
    p.claim.mockRejectedValueOnce(new Error("lost"));
    expect(await dispatchAccountVideoEvent(event(1),p)).toMatchObject({reason:"claim_unconfirmed"});
    expect(p.submit).not.toHaveBeenCalled();
    p.submit.mockRejectedValueOnce(new Error("lost"));
    expect(await dispatchAccountVideoEvent(event(2),p)).toMatchObject({reason:"submission_unconfirmed"});
    expect(await dispatchAccountVideoEvent(event(2),p)).toMatchObject({reason:"not_admitted"});
    expect(p.submit).toHaveBeenCalledTimes(1);expect(p.bind).not.toHaveBeenCalled();
  });
  it("499 independent accounts bind while the first submit is held",async()=>{
    const p=fixture(),events=Array.from({length:500},(_,i)=>event(i+1));
    let release!:()=>void,entered!:()=>void;
    const pending=new Promise<void>(r=>{release=r;});
    const started=new Promise<void>(r=>{entered=r;});
    p.submit.mockImplementationOnce(async plan=>{entered();await pending;return {request_id:"synthetic-"+plan.jobKey};});
    const first=dispatchAccountVideoEvent(events[0],p);
    await started;
    try {
      const rest=await Promise.all(events.slice(1).map(e=>dispatchAccountVideoEvent(e,p)));
      expect(rest.every(r=>r.kind==="bound")).toBe(true);
      expect(p.submit).toHaveBeenCalledTimes(500);
      expect(p.bind).toHaveBeenCalledTimes(499);
    }finally{release();}
    expect(await first).toEqual({kind:"bound"});
    expect(p.bind).toHaveBeenCalledTimes(500);
  });
  it("adapter uses exact service RPCs, scoped bodies and no provider call",async()=>{
    const e=event(1),f=vi.fn<typeof fetch>().mockImplementation(async url=>
      Response.json(String(url).endsWith("/claim_shopee_account_video_job")?claim(e):true));
    vi.stubGlobal("fetch",f);
    const rpc=createAccountVideoDispatchRpc({projectUrl:"https://example.invalid",serviceCredential:"sb_secret_fake"});
    const submit=vi.fn(async()=>({request_id:"synthetic"}));
    expect(await dispatchAccountVideoEvent(e,{...rpc,submit})).toEqual({kind:"bound"});
    expect(f.mock.calls.map(([url,init])=>[String(url).split("/").at(-1),JSON.parse(String(init?.body))])).toEqual([
      ["claim_shopee_account_video_job",{p_user:e.userId,p_key:e.jobKey,p_revision:1}],
      ["begin_shopee_account_video_dispatch",{p_user:e.userId,p_key:e.jobKey,p_claim:e.userId,p_provider:"grok-imagine-video-1.5-lite"}],
      ["bind_shopee_account_video_dispatch",{p_user:e.userId,p_key:e.jobKey,p_revision:2,p_claim:e.userId,p_provider:"grok-imagine-video-1.5-lite",p_request:"synthetic"}]
    ]);
    expect(submit).toHaveBeenCalledTimes(1);
  });
});

describe("durable account event source and tick",()=>{
  it("rejects invalid identity and entire foreign, duplicate or oversized page before claim",async()=>{
    const p=fixture(),a=event(1);
    const takeDue=vi.fn(async():Promise<unknown>=>[]);
    const ports={...p,takeDue};
    expect(await runAccountVideoDispatchTick("invalid",ports)).toMatchObject({kind:"invalid_account"});
    expect(takeDue).not.toHaveBeenCalled();
    for(const page of [[a,event(2)],[a,a],[a,a,a,a],[{...a,revision:2}]]){
      takeDue.mockResolvedValueOnce(page);
      expect(await runAccountVideoDispatchTick(a.userId,ports)).toEqual({kind:"unavailable",attempted:0,bound:0,deferred:0});
    }
    expect(p.claim).not.toHaveBeenCalled();
  });
  it("lost delivery response stops tick; later durable event can be processed once",async()=>{
    const p=fixture(),a=event(1);
    const takeDue=vi.fn(async():Promise<unknown>=>[a]).mockRejectedValueOnce(new Error("lost"));
    const ports={...p,takeDue};
    expect(await runAccountVideoDispatchTick(a.userId,ports)).toMatchObject({kind:"unavailable",attempted:0});
    expect(p.claim).not.toHaveBeenCalled();
    expect(await runAccountVideoDispatchTick(a.userId,ports)).toEqual({kind:"completed",attempted:1,bound:1,deferred:0});
    expect(await runAccountVideoDispatchTick(a.userId,ports)).toEqual({kind:"completed",attempted:1,bound:0,deferred:1});
    expect(p.submit).toHaveBeenCalledTimes(1);
  });
  it("500 independent event ticks, 499 finish while one account submit is suspended",async()=>{
    const p=fixture();
    const events=Array.from({length:500},(_,i)=>event(i+1));
    const byUser=new Map(events.map(e=>[e.userId,e]));
    const takeDue=vi.fn(async(u:string,limit:number)=>{expect(limit).toBe(3);return [byUser.get(u)];});
    const ports={...p,takeDue};
    let release!:()=>void,entered!:()=>void;
    const hold=new Promise<void>(r=>{release=r;});
    const started=new Promise<void>(r=>{entered=r;});
    p.submit.mockImplementationOnce(async plan=>{entered();await hold;return {request_id:"synthetic-"+plan.jobKey};});
    const first=runAccountVideoDispatchTick(events[0].userId,ports);
    await started;
    try{
      const rest=await Promise.all(events.slice(1).map(e=>runAccountVideoDispatchTick(e.userId,ports)));
      expect(rest.every(r=>r.kind==="completed"&&r.bound===1)).toBe(true);
      expect(p.bind).toHaveBeenCalledTimes(499);
      expect(takeDue).toHaveBeenCalledTimes(500);
    }finally{release();}
    expect(await first).toMatchObject({kind:"completed",bound:1});
    expect(p.bind).toHaveBeenCalledTimes(500);
  });
  it("reads repair discovery with strict keyset and exact account delivery RPC",async()=>{
    const a=event(1),b=event(2);
    const f=vi.fn<typeof fetch>().mockImplementation(async url=>Response.json(
      String(url).endsWith("/take_due_shopee_account_video_events")?[a]:[{userId:b.userId}]));
    vi.stubGlobal("fetch",f);
    const rpc=createAccountVideoDispatchRpc({projectUrl:"https://example.invalid",serviceCredential:"sb_secret_fake"});
    expect(await rpc.listDueAccounts(a.userId,1)).toEqual([b.userId]);
    expect(await rpc.takeDue(a.userId,3)).toEqual([a]);
    expect(f.mock.calls.map(([url,init])=>[String(url).split("/").at(-1),JSON.parse(String(init?.body))])).toEqual([
      ["list_due_shopee_video_accounts",{p_after:a.userId,p_limit:1}],
      ["take_due_shopee_account_video_events",{p_user:a.userId,p_limit:3}]
    ]);
    await expect(rpc.listDueAccounts(b.userId,1)).rejects.toThrow("Invalid due account page");
    await expect(rpc.takeDue(a.userId,11)).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(3);
  });
});
