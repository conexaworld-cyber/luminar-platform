import "server-only";
import { z } from "zod";
import { createExternalVideoRecoveryWorker } from "./media-external-video-recovery";
import type { createMediaRecoveryRpc } from "./media-recovery-rpc";

const key = z.string().regex(/^[a-f0-9]{64}$/);
const optionsSchema = z.object({
  after: key.nullable().default(null),
  maxJobs: z.number().int().min(1).max(10).default(3),
  // Admission budget, not a hard cancellation deadline for an in-flight job.
  maxElapsedMs: z.number().int().min(1000).max(120_000).default(60_000),
}).strict();
const resultSchema = z.discriminatedUnion("kind", [
  z.object({kind:z.literal("confirmed"),status:z.enum(["succeeded","failed","cancelled"])}).strict(),
  z.object({kind:z.literal("deferred"),reason:z.string().min(1).max(100)}).strict(),
]);
type Options = z.input<typeof optionsSchema>;
type Ports = Readonly<{
  list: (limit:number, after:string|null) => Promise<unknown>;
  recover: (jobKey:string) => Promise<unknown>;
}>;
type Counts = {attempted:number;succeeded:number;failed:number;cancelled:number;deferred:number};
type Batch = Counts & {
  kind:"completed"|"paused"|"unavailable"|"invalid_options";
  // Internal cursor, never a client response or an authorization token.
  nextAfter:string|null;
  // True only when a short/empty valid page was fully consumed.
  sweepComplete:boolean;
};
function blank(after:string|null): Batch {
  return {kind:"unavailable",attempted:0,succeeded:0,failed:0,cancelled:0,deferred:0,
    nextAfter:after,sweepComplete:false};
}

// One explicitly invoked bounded page. No polling loop, timers, scheduler,
// ledger calls, generation submissions, automatic retries or client input.
// Persist the returned cursor outside this function only after the batch returns.
// When sweepComplete is true, a later scheduled invocation can restart at null;
// pending/unknown jobs are then revisited without starving later keys.
export async function runMediaRecoveryBatch(raw:unknown,ports:Ports):Promise<Batch> {
  const parsed=optionsSchema.safeParse(raw);
  if(!parsed.success) return {...blank(null),kind:"invalid_options"};
  const o=parsed.data;
  const started=performance.now();
  const report=blank(o.after);
  let keys:string[];
  try {
    keys=z.array(key).max(o.maxJobs).parse(await ports.list(o.maxJobs,o.after));
    if(keys.some((k,i)=>i===0?o.after!==null&&k<=o.after:k<=keys[i-1])) return report;
  } catch { return report; }
  for(const jobKey of keys) {
    if(performance.now()-started>=o.maxElapsedMs) return {...report,kind:"paused"};
    report.attempted++;
    try {
      const outcome=resultSchema.safeParse(await ports.recover(jobKey));
      if(!outcome.success||outcome.data.kind==="deferred") report.deferred++;
      else report[outcome.data.status]++;
    } catch {
      // Unknown result; no retry within this sweep. A later durable read
      // determines whether a proof/settlement committed before response loss.
      report.deferred++;
    }
    report.nextAfter=jobKey;
  }
  const sweepComplete=keys.length<o.maxJobs;
  return {...report,kind:"completed",sweepComplete,nextAfter:sweepComplete?null:report.nextAfter};
}

type WorkerPorts=Parameters<typeof createExternalVideoRecoveryWorker>[0];
type RecoveryRpc=ReturnType<typeof createMediaRecoveryRpc>;

// Recovery-only composition. list is trusted service-role RPC; each worker
// attempt reloads its durable snapshot. Generic pending settlements use
// existing DB CAS, while non-video/unknown providers are not polled.
// No environment variables are read here, no runtime registration or schedule.
export function createExternalVideoRecoveryBatch(
  ports: WorkerPorts & Readonly<{rpc:RecoveryRpc}>,
) {
  const recover=createExternalVideoRecoveryWorker(ports);
  return (options:Options={})=>runMediaRecoveryBatch(options,{list:ports.rpc.list,recover});
}
