import "server-only";
import { z } from "zod";

// Worst case: every account chooses the same engine. This is an operational
// readiness assessment, not a semaphore, scheduler or paid pilot permission.
export const VIDEO_PUBLIC_CAPACITY_TARGET = 500;
export const VIDEO_SUBMISSION_WINDOW_MS = 1000;
const provider = z.enum(["grok-imagine-video-1.5-lite","fal-minimax-h3-max"]);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const count = z.number().int().nonnegative().max(1_000_000);
const time = z.iso.datetime({offset:true});
const contract = z.object({
  provider, scopeSha256:digest, evidenceSha256:digest,
  verifiedAt:time, validUntil:time,
  // Net dedicated capacity after other workloads, explicitly confirmed for
  // this account AND endpoint, not the provider's advertised default.
  submissionsPerSecond:count, simultaneousRunning:count,
}).strict();
const benchmark = z.object({
  provider, scopeSha256:digest, contractEvidenceSha256:digest, evidenceSha256:digest,
  observedAt:time, mode:z.enum(["synthetic","real"]),
  independentAccounts:count, submittedWithinWindow:count,
  acceptedWithinWindow:count, simultaneousRunning:count,
  completedValid:count, failedOrUnknown:count, providerQueued:count,
  windowMs:z.number().int().positive().max(60000),
}).strict();
const evidence = z.object({contract,benchmark:benchmark.optional()}).strict();
type Provider = z.infer<typeof provider>;
type Reason = "missing_or_invalid_contract"|"wrong_provider"|"expired_contract"|
  "insufficient_submission_rate"|"insufficient_running_capacity"|
  "missing_real_benchmark"|"benchmark_scope_mismatch"|"benchmark_outside_contract"|
  "insufficient_benchmark";
type EngineAssessment = {provider:Provider; ready:boolean; reasons:Reason[]};

function assessEngine(selected:Provider, raw:unknown, now:number):EngineAssessment {
  const report=(reasons:Reason[]):EngineAssessment=>({provider:selected,ready:reasons.length===0,reasons});
  const parsed=evidence.safeParse(raw);
  if(!parsed.success||!Number.isFinite(now))return report(["missing_or_invalid_contract"]);
  const {contract:c,benchmark:b}=parsed.data;
  if(c.provider!==selected)return report(["wrong_provider"]);
  const reasons:Reason[]=[];
  const verified=Date.parse(c.verifiedAt),expires=Date.parse(c.validUntil);
  if(verified>now||expires<=now||expires<=verified)reasons.push("expired_contract");
  if(c.submissionsPerSecond<VIDEO_PUBLIC_CAPACITY_TARGET)reasons.push("insufficient_submission_rate");
  if(c.simultaneousRunning<VIDEO_PUBLIC_CAPACITY_TARGET)reasons.push("insufficient_running_capacity");
  if(!b||b.mode!=="real")return report([...reasons,"missing_real_benchmark"]);
  if(b.provider!==selected||b.scopeSha256!==c.scopeSha256||b.contractEvidenceSha256!==c.evidenceSha256)
    reasons.push("benchmark_scope_mismatch");
  const observed=Date.parse(b.observedAt);
  if(observed<verified||observed>now||observed>=expires)reasons.push("benchmark_outside_contract");
  // Accepted does not mean running. A valid run needs actual overlapping
  // execution and complete verified outputs, without hidden queued requests.
  if(b.windowMs>VIDEO_SUBMISSION_WINDOW_MS||b.independentAccounts<VIDEO_PUBLIC_CAPACITY_TARGET||
    b.submittedWithinWindow!==b.independentAccounts||b.acceptedWithinWindow!==b.independentAccounts||
    b.simultaneousRunning!==b.independentAccounts||b.completedValid!==b.independentAccounts||
    b.failedOrUnknown!==0||b.providerQueued!==0||
    b.independentAccounts>c.submissionsPerSecond||b.independentAccounts>c.simultaneousRunning)
    reasons.push("insufficient_benchmark");
  return report(reasons);
}

// Trusted operational inputs only. A digest identifies evidence; this pure
// assessor does not authenticate it or confer authority to charge or deploy.
// Caller must obtain and review original provider telemetry independently.
export function assessVideoPublicCapacity(raw:Readonly<{grok:unknown;fal:unknown}>,now:number=Date.now()){
  const engines=[assessEngine("grok-imagine-video-1.5-lite",raw.grok,now),
    assessEngine("fal-minimax-h3-max",raw.fal,now)];
  return {target:VIDEO_PUBLIC_CAPACITY_TARGET,windowMs:VIDEO_SUBMISSION_WINDOW_MS,
    ready:engines.every(e=>e.ready),engines};
}
