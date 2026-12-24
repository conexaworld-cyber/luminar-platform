import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { dispatchExternalVideo, type ExternalVideoDispatchPorts } from "@/lib/affiliate/media-external-video";
import { createSyntheticExternalVideoSubmit, createPreparedExternalVideoSubmit, describeVideoPilotRequest } from "@/lib/affiliate/media-external-video-submit";

const claim = {
  jobKey: "a".repeat(64), revision: 2, claimToken: "a4b58118-5190-4d0a-9b2f-81cf3b42bb00",
  claimExpiresAt: "2099-01-01T00:00:00Z", actionKey: "affiliate.shopee.video.grok_lite.generate",
  productName: "Produto", benefit: "Benefício", channel: "shopee",
};
const alt = "affiliate.shopee.video.minimax.generate";
function ports(fixture: (request: Request) => Promise<Response>) {
  return {begin: vi.fn(async () => true), bind: vi.fn(async () => true),
    submit: createSyntheticExternalVideoSubmit(fixture)};
}

describe("offline engine HTTP submission", () => {
  it.each([false, true])("serializes exact selected engine contract; alternate=%s", async alternate => {
    const fixture = vi.fn(async (request: Request) => {
      expect(request.url).toBe(alternate ? "https://queue.fal.run/minimax/h3-max/text-to-video" : "https://api.grok.com/v1/videos/generations");
      expect(request.method).toBe("POST");
      expect(request.redirect).toBe("error");
      expect(request.credentials).toBe("omit");
      expect(request.cache).toBe("no-store");
      expect(request.headers.get("authorization")).toBe(alternate ? "Key fixture-only" : "Bearer fixture-only");
      expect(request.headers.get("X-Fal-No-Retry")).toBe(alternate ? "1" : null);
      expect(request.headers.get("content-type")).toBe("application/json");
      const body: unknown = await request.json();
      expect(body).toEqual({
        prompt: expect.stringContaining("Produto"), duration: 8, aspect_ratio: "9:16",
        resolution: alternate ? "480P" : "480p", generate_audio: false,
        ...(alternate ? {enable_safety_checker: true, prompt_expansion_mode: "disabled", sync_mode: false} :
          {model: "grok-imagine-video-1.5-lite"}),
      });
      return Response.json({request_id: "fixture-id", response_url: "https://untrusted.invalid"});
    });
    const p = ports(fixture);
    expect(await dispatchExternalVideo({...claim, actionKey: alternate ? alt : claim.actionKey}, p)).toEqual({
      kind: "bound", provider: alternate ? "fal-minimax-h3-max" : "grok-imagine-video-1.5-lite", requestId: "fixture-id",
    });
    expect(fixture).toHaveBeenCalledOnce();
    expect(p.bind).toHaveBeenCalledOnce();
  });

  it.each([
    () => new Response("", {status: 429}),
    () => new Response("", {status: 503}),
    () => Response.redirect("https://untrusted.invalid"),
    () => Response.json({request_id: "../unsafe"}),
    () => new Response("x".repeat(65537)),
    () => new Response("{invalid-json"),
  ])("fails closed on ambiguous provider response without retry or fallback", async reply => {
    const fixture = vi.fn(async () => reply());
    const p = ports(fixture);
    p.begin.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await dispatchExternalVideo(claim, p)).toEqual({kind: "deferred", reason: "submission_unconfirmed"});
    expect(await dispatchExternalVideo(claim, p)).toEqual({kind: "deferred", reason: "existing_intent"});
    expect(fixture).toHaveBeenCalledOnce();
    expect(p.bind).not.toHaveBeenCalled();
  });

  it("rejects changed destinations and payload before invoking fixture", async () => {
    const fixture = vi.fn(async () => Response.json({request_id: "id"}));
    const submit = createSyntheticExternalVideoSubmit(fixture);
    const captured = vi.fn<ExternalVideoDispatchPorts["submit"]>(async () => ({request_id: "id"}));
    await dispatchExternalVideo(claim, {...ports(fixture), submit: captured});
    const plan = captured.mock.calls[0][0];
    await expect(submit({...plan, url: "https://untrusted.invalid"})).rejects.toThrow();
    await expect(submit({...plan, body: {...plan.body, duration: 10}})).rejects.toThrow();
    await expect(submit({...plan, body: {...plan.body, extra: true}})).rejects.toThrow();
    expect(fixture).not.toHaveBeenCalled();
  });

  it("allows 500 independent synthetic submissions to enter the transport before any completes", async () => {
    let entered = 0;
    let release!: () => void;
    const barrier = new Promise<void>(resolve => { release = resolve; });
    const jobs = Array.from({length: 500}, (_, i) => {
      const key = i.toString(16).padStart(64, "0");
      const p = ports(async () => {
        entered++;
        if (entered === 500) release();
        await barrier;
        return Response.json({request_id: "fixture-" + i});
      });
      return dispatchExternalVideo({...claim, jobKey: key, actionKey: i % 2 ? alt : claim.actionKey}, p);
    });
    const results = await Promise.all(jobs);
    expect(entered).toBe(500);
    expect(results.every(result => result.kind === "bound")).toBe(true);
    expect(new Set(results.map(result => result.kind === "bound" ? result.requestId : "")).size).toBe(500);
  }, 10_000);
});

describe("prepared paid transport (mocked network only)",()=>{
  function config(){
    const responseText=JSON.stringify({request_id:"fixture-real-id",response_url:"https://untrusted.invalid"});
    return {
      mode:"approved-pilot" as const,
      credentials:{grokKey:"fake-grok",falKey:"fake-fal"},
      authorize:vi.fn<(_:unknown)=>Promise<unknown>>(async()=>true),
      recordReceipt:vi.fn<(_:unknown)=>Promise<unknown>>(async()=>true),
      transport:vi.fn(async(_request:Request)=>new Response(responseText)),
      responseText,
    };
  }
  it("has a closed default and does not bind",async()=>{
    const p=ports(async()=>{throw new Error("unexpected network");});
    expect(await dispatchExternalVideo(claim,{...p,submit:createPreparedExternalVideoSubmit({mode:"disabled"})})).toEqual({kind:"deferred",reason:"submission_unconfirmed"});
    expect(p.bind).not.toHaveBeenCalled();
  });
  it.each([false,true])("authorizes exact plan, sends only once, journals before binding; alternate=%s",async alternate=>{
    const c=config();
    const p=ports(c.transport);
    const result=await dispatchExternalVideo({...claim,actionKey:alternate?alt:claim.actionKey},{...p,submit:createPreparedExternalVideoSubmit(c)});
    const provider=alternate?"fal-minimax-h3-max":"grok-imagine-video-1.5-lite";
    expect(result).toEqual({kind:"bound",provider,requestId:"fixture-real-id"});
    const request=c.transport.mock.calls[0][0];
    expect(request.headers.get("authorization")).toBe(alternate?"Key fake-fal":"Bearer fake-grok");
    expect(request.headers.get("X-Fal-No-Retry")).toBe(alternate?"1":null);
    expect(request.referrerPolicy).toBe("no-referrer");
    const requestSha256=createHash("sha256").update(await request.text()).digest("hex");
    const permit={jobKey:claim.jobKey,provider,requestSha256};
    expect(c.authorize).toHaveBeenCalledWith(permit);
    expect(c.recordReceipt).toHaveBeenCalledWith({...permit,requestId:"fixture-real-id",
      responseSha256:createHash("sha256").update(c.responseText).digest("hex")});
    expect(c.transport).toHaveBeenCalledOnce();
    expect(c.authorize.mock.invocationCallOrder[0]).toBeLessThan(c.transport.mock.invocationCallOrder[0]);
    expect(c.recordReceipt.mock.invocationCallOrder[0]).toBeLessThan(p.bind.mock.invocationCallOrder[0]);
  });
  it("never contacts a provider without exact affirmative authorization",async()=>{
    const c=config();c.authorize.mockResolvedValueOnce("approved");
    const p=ports(c.transport);
    expect(await dispatchExternalVideo(claim,{...p,submit:createPreparedExternalVideoSubmit(c)})).toEqual({kind:"deferred",reason:"submission_unconfirmed"});
    expect(c.transport).not.toHaveBeenCalled();
    expect(c.recordReceipt).not.toHaveBeenCalled();
    expect(p.bind).not.toHaveBeenCalled();
  });
  it("does not submit again after lost receipt acknowledgement",async()=>{
    const c=config();c.recordReceipt.mockRejectedValueOnce(new Error("lost"));
    const p=ports(c.transport);p.begin.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const active={...p,submit:createPreparedExternalVideoSubmit(c)};
    expect(await dispatchExternalVideo(claim,active)).toEqual({kind:"deferred",reason:"submission_unconfirmed"});
    expect(await dispatchExternalVideo(claim,active)).toEqual({kind:"deferred",reason:"existing_intent"});
    expect(c.transport).toHaveBeenCalledOnce();
    expect(p.bind).not.toHaveBeenCalled();
  });
  it("times out even when injected transport ignores abort",async()=>{
    vi.useFakeTimers();
    try{
      const c=config();
      c.transport.mockImplementationOnce(async()=>new Promise<Response>(()=>{}));
      const p=ports(c.transport);
      const result=dispatchExternalVideo(claim,{...p,submit:createPreparedExternalVideoSubmit(c)});
      await vi.advanceTimersByTimeAsync(5100);
      expect(await result).toEqual({kind:"deferred",reason:"submission_unconfirmed"});
      expect(c.transport.mock.calls[0][0].signal.aborted).toBe(true);
      expect(c.recordReceipt).not.toHaveBeenCalled();
    }finally{vi.useRealTimers();}
  });
});


describe("read-only pilot request descriptor",()=>{
  it.each([false,true])("matches the exact transmitted bytes without exposing prompt or claim token; alternate=%s",async alternate=>{
    const c={...claim,actionKey:alternate?alt:claim.actionKey};
    const preview=describeVideoPilotRequest(c);
    expect(Object.keys(preview).sort()).toEqual(["jobKey","provider","requestSha256"]);
    const fixture=vi.fn(async(request:Request)=>{
      expect(createHash("sha256").update(await request.text()).digest("hex")).toBe(preview.requestSha256);
      return Response.json({request_id:"fixture-preview"});
    });
    expect(await dispatchExternalVideo(c,ports(fixture))).toMatchObject({kind:"bound",provider:preview.provider});
    expect(fixture).toHaveBeenCalledOnce();
    expect(describeVideoPilotRequest({...c,benefit:"Benefício alterado"}).requestSha256).not.toBe(preview.requestSha256);
  });
  it("rejects expired or surplus claim input before an operator sees a descriptor",()=>{
    expect(()=>describeVideoPilotRequest({...claim,claimExpiresAt:"2000-01-01T00:00:00Z"})).toThrow();
    expect(()=>describeVideoPilotRequest({...claim,unexpected:true})).toThrow();
  });
});
