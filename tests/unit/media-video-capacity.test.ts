import { describe, expect, it } from "vitest";
import { assessVideoPublicCapacity } from "@/lib/affiliate/media-video-capacity";

const now=Date.parse("2026-12-23T12:00:00Z");
const grok="grok-imagine-video-1.5-lite",fal="fal-minimax-h3-max";
function fixture(provider:string){
  const contract={provider,scopeSha256:"a".repeat(64),evidenceSha256:"b".repeat(64),
    verifiedAt:"2026-12-22T00:00:00Z",validUntil:"2026-12-24T00:00:00Z",
    submissionsPerSecond:500,simultaneousRunning:500};
  const benchmark={provider,scopeSha256:contract.scopeSha256,contractEvidenceSha256:contract.evidenceSha256,
    evidenceSha256:"c".repeat(64),observedAt:"2026-12-23T01:00:00Z",mode:"real",
    independentAccounts:500,submittedWithinWindow:500,acceptedWithinWindow:500,simultaneousRunning:500,
    completedValid:500,failedOrUnknown:0,providerQueued:0,windowMs:1000};
  return {contract,benchmark};
}

describe("public video capacity evidence (no network, no actual attestations)",()=>{
  it("is closed when evidence is absent",()=>{
    const r=assessVideoPublicCapacity({grok:null,fal:null},now);
    expect(r.ready).toBe(false);
    expect(r.engines.every(e=>e.reasons.includes("missing_or_invalid_contract"))).toBe(true);
  });
  it("requires independent capacity per selectable engine, not summed capacity",()=>{
    const g=fixture(grok),f=fixture(fal);
    g.contract.submissionsPerSecond=10;
    f.contract.simultaneousRunning=40;
    const r=assessVideoPublicCapacity({grok:g,fal:f},now);
    expect(r.ready).toBe(false);
    expect(r.engines[0].reasons).toContain("insufficient_submission_rate");
    expect(r.engines[1].reasons).toContain("insufficient_running_capacity");
  });
  it("does not equate accepted or synthetic requests with concurrent provider execution",()=>{
    const g=fixture(grok),f=fixture(fal);
    g.benchmark.mode="synthetic";
    f.benchmark.simultaneousRunning=8; f.benchmark.providerQueued=492;
    const r=assessVideoPublicCapacity({grok:g,fal:f},now);
    expect(r.ready).toBe(false);
    expect(r.engines[0].reasons).toContain("missing_real_benchmark");
    expect(r.engines[1].reasons).toContain("insufficient_benchmark");
  });
  it.each(["scope","provider","contract","expired","future","incomplete","slow","unknown"])("rejects %s evidence",kind=>{
    const g=fixture(grok),f=fixture(fal);
    if(kind==="scope")f.benchmark.scopeSha256="d".repeat(64);
    if(kind==="provider")f.benchmark.provider=grok;
    if(kind==="contract")f.benchmark.contractEvidenceSha256="d".repeat(64);
    if(kind==="expired")f.contract.validUntil="2026-12-23T00:00:00Z";
    if(kind==="future")f.benchmark.observedAt="2026-12-23T13:00:00Z";
    if(kind==="incomplete")f.benchmark.completedValid=499;
    if(kind==="slow")f.benchmark.windowMs=1001;
    if(kind==="unknown")f.benchmark.failedOrUnknown=1;
    expect(assessVideoPublicCapacity({grok:g,fal:f},now).ready).toBe(false);
  });
  it("accepts complete hypothetical evidence for both but never authorizes charging",()=>{
    const r=assessVideoPublicCapacity({grok:fixture(grok),fal:fixture(fal)},now);
    expect(r).toEqual({target:500,windowMs:1000,ready:true,
      engines:[{provider:grok,ready:true,reasons:[]},{provider:fal,ready:true,reasons:[]}]});
  });
});
