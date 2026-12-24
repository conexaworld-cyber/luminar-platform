import "server-only";
import { z } from "zod";
import { createExternalVideoPoll } from "./media-external-video-recovery";
import { createFluxImagePoll, FLUX_IMAGE_PROVIDER } from "./media-flux-image";
import { createAccountMediaRecoveryRpc } from "./media-recovery-rpc";
import { createPrivateMediaStore } from "./media-private-storage";
import { createMediaInspector, type MediaModerationPort } from "./media-inspection";
import { recoverMediaJob } from "./media-recovery";
import type { MediaVerificationPorts } from "./media-outcome-verifier";

type Config = Readonly<{mode:"disabled"}> | Readonly<{
  mode:"isolated-recovery";
  // Persisted account UUID from a trusted worker event; not client input.
  userId:string;
  projectUrl:string;
  serviceCredential:string;
  fixtureFetch:typeof fetch;
  moderate:MediaModerationPort;
}>;

// A dormant composition for the three supported engines. For the current
// simulation-only phase, DB and Storage must be loopback; provider transport
// and approval are explicitly injected fixtures, with no real provider keys.
// No route, scheduler, POST to a provider, global semaphore, or fallback.
export function createAccountStudioRecoveryWorker(config:Config){
  if(config.mode==="disabled")return async(jobKey:unknown)=>{
    void jobKey;
    return {kind:"disabled" as const};
  };
  const owner=z.string().uuid().parse(config.userId).toLowerCase();
  const url=new URL(config.projectUrl);
  if(!["http://127.0.0.1:54321","http://localhost:54321"].includes(url.origin)||
    url.pathname!=="/"||url.username||url.password||url.search||url.hash||
    !config.serviceCredential||/\s/.test(config.serviceCredential))
    throw new Error("Invalid isolated Studio recovery configuration");
  const db={projectUrl:url.origin,serviceCredential:config.serviceCredential};
  const rpc=createAccountMediaRecoveryRpc(db,owner);
  const storage=createPrivateMediaStore(db);
  const inspect=createMediaInspector(config.moderate);
  const videoPoll=createExternalVideoPoll({credentials:{grokKey:"fixture-only",falKey:"fixture-only"},
    storage,inspect,fetcher:config.fixtureFetch});
  const imagePoll=createFluxImagePoll({falKey:"fixture-only",storage,inspect,fetcher:config.fixtureFetch});
  const poll:MediaVerificationPorts["poll"]=async context=>{
    // The verified durable snapshot, never the invocation, chooses the
    // engine. Even an unexpected cross-account snapshot fails before GET.
    if(context.userId!==owner)throw new Error("Studio recovery account mismatch");
    if(context.format==="image"&&context.provider===FLUX_IMAGE_PROVIDER)return imagePoll(context);
    if(context.format==="video"&&(context.provider==="grok-imagine-video-1.5-lite"||
        context.provider==="fal-minimax-h3-max"))return videoPoll(context);
    throw new Error("Studio recovery engine mismatch");
  };
  // Only the account-scoped RPC can load a pending/terminal snapshot.
  // A single snapshot flows through the existing proof/CAS; no second
  // selection or global scan between choosing the engine and recovery.
  return (jobKey:unknown)=>recoverMediaJob(jobKey,{
    load:rpc.load,record:rpc.record,settle:rpc.settle,
    verification:{poll,readPrivate:storage.readPrivate,inspect},
  });
}
