import "server-only";
import { z } from "zod";
import { createExternalVideoRecoveryWorker } from "./media-external-video-recovery";
import { runMediaRecoveryBatch } from "./media-recovery-batch";
import { createAccountMediaRecoveryRpc, type createMediaRecoveryRpc } from "./media-recovery-rpc";

const key=z.string().regex(/^[a-f0-9]{64}$/);
const lease=z.object({token:z.string().uuid(),after:key.nullable()}).strict();
type Outcome="page"|"sweep"|"unavailable";
type BatchPorts=Parameters<typeof runMediaRecoveryBatch>[1];
type AdmissionPorts=Readonly<{
  acquire:()=>Promise<unknown>;
  complete:(token:string,outcome:Outcome,after:string|null)=>Promise<unknown>;
}>;
type Result={kind:"busy"|"admission_unconfirmed"} |
  {kind:"cooldown"|"distributed_busy";retryAfterMs:number} |
  {kind:"page"|"sweep_complete"|"paused"|"unavailable";attempted:number;succeeded:number;failed:number;cancelled:number;deferred:number};

// Explicit invocation only. The selected DB lane owns its cursor and cooldown. A
// process crash, unknown acquire or unknown completion is NOT permission to
// take over. No token is returned in reports, and no new work is submitted.
export function createDistributedMediaRecoveryController(ports:BatchPorts,admission:AdmissionPorts) {
  let running=false,halted=false,eligibleAt=0;
  const uncertain=():Result=>{halted=true;return {kind:"admission_unconfirmed"};};
  return async function tick():Promise<Result>{
    if(halted)return {kind:"admission_unconfirmed"};
    if(running)return {kind:"busy"};
    const remaining=eligibleAt-performance.now();
    if(remaining>0)return {kind:"cooldown",retryAfterMs:Math.ceil(remaining)};
    running=true;
    try {
      const raw=await admission.acquire();
      if(raw===null){
        // Avoid hammering a held or cooling slot. DB remains authoritative.
        eligibleAt=performance.now()+5_000;
        return {kind:"distributed_busy",retryAfterMs:5_000};
      }
      const parsed=lease.safeParse(raw);
      if(!parsed.success)return uncertain();
      const {token,after}=parsed.data;
      const batch=await runMediaRecoveryBatch({after,maxJobs:3,maxElapsedMs:60_000},ports);
      const {attempted,succeeded,failed,cancelled,deferred}=batch;
      const counts={attempted,succeeded,failed,cancelled,deferred};
      const unavailable=batch.kind==="unavailable"||batch.kind==="invalid_options"||(batch.kind==="paused"&&attempted===0);
      const outcome:Outcome=unavailable?"unavailable":batch.sweepComplete?"sweep":"page";
      const cursor=unavailable?after:batch.nextAfter;
      if(await admission.complete(token,outcome,cursor)!==true)return uncertain();
      // Gate cooldown is persisted by SQL. No second RPC before a short
      // local delay, even when multiple callers invoke this instance.
      eligibleAt=performance.now()+5_000;
      return {kind:unavailable?(batch.kind==="paused"?"paused":"unavailable"):batch.sweepComplete?"sweep_complete":batch.kind==="paused"?"paused":"page",...counts};
    }catch{
      // An unknown result can have committed. Preserve the durable slot,
      // stop this worker and require review; do not retry or guess a token.
      return uncertain();
    }finally{running=false;}
  };
}

type WorkerPorts=Parameters<typeof createExternalVideoRecoveryWorker>[0];
type Rpc=ReturnType<typeof createMediaRecoveryRpc>;
export function createExternalVideoDistributedRecoveryController(ports:WorkerPorts & Readonly<{rpc:Rpc}>) {
  return createDistributedMediaRecoveryController({list:ports.rpc.list,recover:createExternalVideoRecoveryWorker(ports)},
    {acquire:ports.rpc.acquireAdmission,complete:ports.rpc.completeAdmission});
}

// Normal-path candidate: each instance is permanently bound to the account
// of a trusted persisted event. No global admission/list RPCs are called.
// No runtime registration, schedule or paid submission. Never run the legacy
// global pilot alongside account lanes for the same jobs.
export function createExternalVideoAccountRecoveryController(ports: Omit<WorkerPorts,"rpc"> & Readonly<{
  rpcConfig:Parameters<typeof createAccountMediaRecoveryRpc>[0]; userId:string;
}>) {
  const rpc=createAccountMediaRecoveryRpc(ports.rpcConfig,ports.userId);
  return createDistributedMediaRecoveryController({list:rpc.list,recover:createExternalVideoRecoveryWorker({...ports,rpc})},
    {acquire:rpc.acquireAdmission,complete:rpc.completeAdmission});
}
