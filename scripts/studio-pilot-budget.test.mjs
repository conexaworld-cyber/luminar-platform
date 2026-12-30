import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { canonicalStudioPilotBudget, reviewStudioPilotBudget as review } from "./studio-pilot-budget.mjs";

const now=Date.parse("2026-12-28T12:00:00Z");
const id=n=>"ca000000-0000-4000-8000-"+String(n).padStart(12,"0");
const sha=n=>n.toString(16).padStart(64,"0");
const grok="grok-imagine-video-1.5-lite", fal="fal-minimax-h3-max", image="fal-flux-schnell";
const quote=(provider,maximumMicrosPerAttempt)=>({provider,profile:provider===image?"image-576x1024-jpeg-4steps":"video-8s-9x16-480p-silent",
  maximumMicrosPerAttempt,maxAttempts:2,reviewedAt:"2026-12-28T10:00:00Z",validUntil:"2026-12-29T12:00:00Z",evidenceSha256:sha(99)});
const job=(n,provider,account=1)=>({accountId:id(account),jobKey:sha(n),provider,requestSha256:sha(n+100)});
const fixture=()=>({version:1,mode:"budget_review_only",currency:"USD",reviewId:id(9),projectRef:"b".repeat(20),expiresAt:"2026-12-28T18:00:00Z",
  budgetMicros:100_000,priorExposureMicros:2_000,otherCostsMicros:3_000,maxAttemptsPerAccount:2,maxMicrosPerAccount:70_000,
  quotes:[quote(grok,20_000),quote(fal,50_000),quote(image,5_000)],jobs:[job(1,grok),job(2,fal,2),job(3,image)]});
const run=(p)=>review(p,now);
function blocked(p,code){
  const r=run(p);
  assert.equal(r.planValidated,false);
  assert.equal(r.planSha256,null);
  assert.equal(r.readyForPaidPilot,false);
  assert.ok(r.blockers.includes(code),JSON.stringify(r));
  assert.equal(r.networkRequests,0);
}

test("integer cost across the three engines and prior exposure, never paid readiness",()=>{
  const p=fixture(),r=run(p);
  assert.equal(r.planValidated,true);
  assert.equal(r.requiredMicros,"80000");
  assert.equal(r.remainingMicros,"20000");
  assert.deepEqual(r.providerAttempts,{[grok]:1,[fal]:1,[image]:1});
  assert.equal(r.accountCount,2);
  assert.match(r.planSha256,/^[a-f0-9]{64}$/);
  for(const k of ["quoteEvidenceVerified","approvalVerified","budgetEnforcedAtRuntime","readyForPaidPilot"])assert.equal(r[k],false);
  assert.equal(r.networkRequests,0);
  for(const v of [p.reviewId,p.projectRef,p.jobs[0].accountId,p.jobs[0].jobKey,p.jobs[0].requestSha256,p.quotes[0].evidenceSha256])
    assert.ok(!JSON.stringify(r).includes(v));
});
test("strict exact ceiling and no rounding",()=>{
  const p=fixture();p.budgetMicros=80_000;
  assert.equal(run(p).remainingMicros,"0");
  p.budgetMicros--;blocked(p,"budget_exceeded");
  p.budgetMicros=80_000;p.priorExposureMicros++;blocked(p,"budget_exceeded");
});
test("reject unbounded, fractional, zero, unsafe or foreign currency amounts",()=>{
  for(const value of [0,-1,1.01,Infinity,Number.MAX_SAFE_INTEGER+1,"20000",null]){
    const p=fixture();p.quotes[0].maximumMicrosPerAttempt=value;blocked(p,"invalid_budget_plan");
  }
  blocked({...fixture(),currency:"BRL"},"invalid_budget_plan");
  blocked({...fixture(),budgetMicros:0},"invalid_budget_plan");
});
test("sum uses BigInt even when individual safe integers sum beyond MAX_SAFE_INTEGER",()=>{
  const p=fixture();p.budgetMicros=Number.MAX_SAFE_INTEGER;p.maxMicrosPerAccount=Number.MAX_SAFE_INTEGER;
  p.quotes[0].maximumMicrosPerAttempt=Number.MAX_SAFE_INTEGER;
  blocked(p,"budget_exceeded");
});
test("per-account limits are independent and include combined providers",()=>{
  const p=fixture();p.maxAttemptsPerAccount=1;blocked(p,"account_attempt_limit_exceeded");
  p.maxAttemptsPerAccount=2;p.maxMicrosPerAccount=24_999;blocked(p,"account_cost_limit_exceeded");
  p.maxMicrosPerAccount=50_000;
  assert.equal(run(p).planValidated,true);
});
test("provider count across separate accounts must fit quoted limit",()=>{
  const p=fixture();p.jobs.push(job(4,grok,3),job(5,grok,4));p.budgetMicros=200_000;
  blocked(p,"provider_attempt_limit_exceeded");
});
test("same job cannot be approved twice even for another account or engine",()=>{
  const p=fixture();p.jobs.push({...p.jobs[0],accountId:id(3),provider:fal});
  blocked(p,"duplicate_job");
});
test("each selected engine needs one exact profile and quote",()=>{
  const p=fixture();p.quotes.pop();blocked(p,"missing_provider_quote");
  p.quotes[1]=quote(grok,20_000);blocked(p,"duplicate_provider_quote");
  const unused=fixture();unused.jobs.pop();blocked(unused,"unused_provider_quote");
  const q=fixture();q.quotes[0].profile="image-576x1024-jpeg-4steps";blocked(q,"provider_profile_mismatch");
});
test("fail closed on expired plan, stale or future quote and invalid dates",()=>{
  const p=fixture();p.expiresAt="2026-12-28T12:00:00Z";blocked(p,"plan_expired");
  for(const patch of [{validUntil:"2026-12-28T11:00:00Z"},{validUntil:"2026-12-28T17:59:59Z"},{reviewedAt:"2026-12-28T12:00:01Z"}]){
    const q=fixture();Object.assign(q.quotes[0],patch);blocked(q,"quote_outside_validity");
  }
  const q=fixture();q.expiresAt="2026-02-30T12:00:00Z";blocked(q,"invalid_budget_plan");
});
test("review fingerprint binds all values and ignores array order",()=>{
  const p=fixture(),r=run(p);
  p.jobs.reverse();p.quotes.reverse();assert.equal(run(p).planSha256,r.planSha256);
  for(const modify of [x=>x.projectRef="c".repeat(20),x=>x.budgetMicros++,x=>x.priorExposureMicros++,x=>x.jobs[0].requestSha256=sha(888),x=>x.quotes[0].evidenceSha256=sha(777),x=>x.jobs[0].accountId=id(8)]){
    const q=fixture();modify(q);assert.notEqual(run(q).planSha256,r.planSha256);
  }
});
test("unknown fields and live modes cannot smuggle secrets or activation",()=>{
  blocked({...fixture(),projectRef:"iyckoxyjjnsuaykcjzee"},"protected_project_forbidden");
  blocked({...fixture(),mode:"live"},"invalid_budget_plan");
  blocked({...fixture(),apiKey:"private-credential"},"invalid_budget_plan");
  const p=fixture();p.jobs[0].prompt="private";blocked(p,"invalid_budget_plan");
  blocked({...fixture(),jobs:[]},"invalid_budget_plan");
  blocked({...fixture(),jobs:Array(501).fill(p.jobs[0])},"invalid_budget_plan");
});
test("CLI accepts only bounded stdin, emits no raw input, never authorizes spending",()=>{
  const entry=fileURLToPath(new URL("./studio-pilot-budget.mjs",import.meta.url));
  const p=fixture(),future=new Date(Date.now()+3600_000).toISOString().replace(/\.\d{3}Z$/,"Z");
  const recent=new Date(Date.now()-3600_000).toISOString().replace(/\.\d{3}Z$/,"Z");
  p.expiresAt=future;for(const q of p.quotes){q.reviewedAt=recent;q.validUntil=future;}
  for(const [input,status] of [[JSON.stringify(p),0],["not-json-private-secret",1],["x".repeat(262145),1],["",1]]){
    const result=spawnSync(process.execPath,[entry],{input,encoding:"utf8"});
    assert.equal(result.status,status);
    assert.equal(result.stderr,"");
    const r=JSON.parse(result.stdout);assert.equal(r.readyForPaidPilot,false);assert.equal(r.networkRequests,0);
    assert.ok(!result.stdout.includes("private-secret"));assert.ok(!result.stdout.includes(p.reviewId));
  }
});

test("private canonical bridge exactly matches redacted plan digest and refuses invalid plans",()=>{
  const p=fixture();
  const raw=canonicalStudioPilotBudget(p,now);
  assert.equal(createHash("sha256").update(raw).digest("hex"),run(p).planSha256);
  assert.equal(canonicalStudioPilotBudget({...p,jobs:[...p.jobs].reverse(),quotes:[...p.quotes].reverse()},now),raw);
  assert.throws(()=>canonicalStudioPilotBudget({...p,budgetMicros:1},now),/invalid_budget_plan/);
});
