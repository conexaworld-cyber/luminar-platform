import "server-only";
import { runMediaRecoveryBatch } from "./media-recovery-batch";
import { createExternalVideoRecoveryWorker } from "./media-external-video-recovery";
import type { createMediaRecoveryRpc } from "./media-recovery-rpc";

// Fixed conservative pilot defaults. These are local admission intervals,
// not provider rate limits, billing guarantees or distributed quotas.
const PAGE_DELAY_MS = 5_000;
const SWEEP_DELAY_MS = 60_000;
const BACKOFF_BASE_MS = 30_000;
const BACKOFF_MAX_MS = 300_000;
const MAX_JOBS = 3;
const ADMISSION_MS = 60_000;
type Ports = Parameters<typeof runMediaRecoveryBatch>[1];
type Counts = {attempted:number;succeeded:number;failed:number;cancelled:number;deferred:number};
type TickStatus = "page"|"sweep_complete"|"paused"|"unavailable";
type TickResult =
  | {kind:"busy"}
  | {kind:"cooldown";retryAfterMs:number}
  | ({kind:TickStatus;retryAfterMs:number} & Counts);

const empty:Counts={attempted:0,succeeded:0,failed:0,cancelled:0,deferred:0};

// One controller per dedicated worker process. The caller explicitly invokes
// tick; no timer, schedule, HTTP route, provider POST or automatic retry.
// Single flight covers list + every recovery + settlement. A hung invocation
// keeps admission closed; do not release the slot on a timer while I/O is live.
// This is NOT a distributed lease. Restarting loses the local cursor and
// cooldown; jobs themselves remain durable and are re-read by the existing RPC.
export function createMediaRecoveryController(ports:Ports) {
  let running=false;
  let after:string|null=null;
  let eligibleAt=0;
  let failures=0;

  const finish=(kind:TickStatus,counts:Counts,delay:number):TickResult=>{
    // Cooldown is measured from completion, not the start of a slow page.
    eligibleAt=performance.now()+delay;
    return {kind,...counts,retryAfterMs:delay};
  };
  const backoff=(kind:"paused"|"unavailable",counts:Counts):TickResult=>{
    failures=Math.min(failures+1,5);
    return finish(kind,counts,Math.min(BACKOFF_MAX_MS,BACKOFF_BASE_MS*2**(failures-1)));
  };

  return async function tick():Promise<TickResult>{
    if(running)return {kind:"busy"};
    const remaining=eligibleAt-performance.now();
    if(remaining>0)return {kind:"cooldown",retryAfterMs:Math.ceil(remaining)};
    running=true;
    try {
      const result=await runMediaRecoveryBatch({after,maxJobs:MAX_JOBS,maxElapsedMs:ADMISSION_MS},ports);
      const {attempted,succeeded,failed,cancelled,deferred}=result;
      const counts={attempted,succeeded,failed,cancelled,deferred};
      if(result.kind==="unavailable"||result.kind==="invalid_options")return backoff("unavailable",counts);
      // Only a valid page can advance the cursor. A pause before starting
      // any job preserves it and backs off instead of hammering the same page.
      if(result.kind==="paused"&&attempted===0)return backoff("paused",counts);
      after=result.nextAfter;
      failures=0;
      if(result.sweepComplete)return finish("sweep_complete",counts,SWEEP_DELAY_MS);
      return finish(result.kind==="paused"?"paused":"page",counts,PAGE_DELAY_MS);
    } catch {
      // A later explicit tick reloads persisted job state; no exception
      // details, retry, cursor advancement or credit mutation here.
      return backoff("unavailable",empty);
    } finally {
      running=false;
    }
  };
}

type WorkerPorts=Parameters<typeof createExternalVideoRecoveryWorker>[0];
type RecoveryRpc=ReturnType<typeof createMediaRecoveryRpc>;

// Dormant composition of the existing read-only provider recovery adapter
// and durable CAS proof/settlement. No credentials read from environment.
export function createExternalVideoRecoveryController(ports:WorkerPorts & Readonly<{rpc:RecoveryRpc}>) {
  return createMediaRecoveryController({list:ports.rpc.list,recover:createExternalVideoRecoveryWorker(ports)});
}
