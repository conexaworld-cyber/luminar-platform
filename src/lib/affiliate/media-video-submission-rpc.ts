import "server-only";
import { z } from "zod";
import { createPreparedExternalVideoSubmit, type VideoSubmissionReceipt } from "./media-external-video-submit";
import { dispatchExternalVideo, externalVideoClaimSchema } from "./media-external-video";

const digest=z.string().regex(/^[a-f0-9]{64}$/);
const provider=z.enum(["grok-imagine-video-1.5-lite","fal-minimax-h3-max"]);
const intent=z.object({jobKey:digest,provider,requestSha256:digest}).strict();
const receipt=intent.extend({requestId:z.string().regex(/^[A-Za-z0-9_-]{1,160}$/),responseSha256:digest}).strict();
const scope=z.object({jobKey:digest,userId:z.string().uuid(),claimToken:z.string().uuid()}).strict();

// The scope must come from the persisted claim, not a request body from a client.
// There is no issuance method, automatic grant, or provider connection here.
export function createVideoSubmissionRpc(config:Readonly<{
  projectUrl:string;serviceCredential:string;fetcher:typeof fetch;
  scope:z.infer<typeof scope>;
}>){
  const url=new URL(config.projectUrl), owner=scope.parse(config.scope);
  if((url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))||
    url.pathname!=="/"||url.username||url.password||url.search||url.hash||
    !config.serviceCredential||/\s/.test(config.serviceCredential))throw new Error("Invalid submission RPC configuration");
  const headers:Record<string,string>={apikey:config.serviceCredential,"Content-Type":"application/json"};
  if(!config.serviceCredential.startsWith("sb_secret_"))headers.Authorization="Bearer "+config.serviceCredential;
  async function call(name:"consume_shopee_video_submission_grant"|"record_shopee_video_submission_receipt"|
    "begin_shopee_account_video_dispatch"|"bind_shopee_account_video_dispatch",body:object):Promise<boolean>{
    const response=await config.fetcher(url.origin+"/rest/v1/rpc/"+name,{
      method:"POST",headers,redirect:"error",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(5000),
      body:JSON.stringify({p_user:owner.userId,p_key:owner.jobKey,p_claim:owner.claimToken,...body}),
    });
    if(!response.ok||response.redirected)throw new Error("Submission RPC unconfirmed");
    return z.boolean().parse(await response.json());
  }
  function assertScope(jobKey:string,claimToken:string){
    // False from bind has a specific meaning (identical durable replay).
    // A local scope mismatch must THROW, never masquerade as that replay.
    if(jobKey!==owner.jobKey||claimToken!==owner.claimToken)throw new Error("Submission scope mismatch");
  }
  return {
    begin:async(jobKey:string,claimToken:string,selected: z.infer<typeof provider>)=>{
      assertScope(jobKey,claimToken);
      return call("begin_shopee_account_video_dispatch",{p_provider:provider.parse(selected)});
    },
    bind:async(jobKey:string,revision:2,claimToken:string,selected:z.infer<typeof provider>,requestId:string)=>{
      assertScope(jobKey,claimToken);
      return call("bind_shopee_account_video_dispatch",{p_revision:z.literal(2).parse(revision),
        p_provider:provider.parse(selected),p_request:receipt.shape.requestId.parse(requestId)});
    },
    authorize:async(raw:Pick<VideoSubmissionReceipt,"jobKey"|"provider"|"requestSha256">)=>{
      const e=intent.parse(raw);
      if(e.jobKey!==owner.jobKey)return false;
      return call("consume_shopee_video_submission_grant",{p_provider:e.provider,p_request_sha:e.requestSha256});
    },
    recordReceipt:async(raw:VideoSubmissionReceipt)=>{
      const e=receipt.parse(raw);
      if(e.jobKey!==owner.jobKey)return false;
      return call("record_shopee_video_submission_receipt",{p_provider:e.provider,p_request:e.requestId,p_request_sha:e.requestSha256,p_response_sha:e.responseSha256});
    },
  };
}

type PilotConfig = Readonly<{mode:"disabled"}> | Readonly<{
  mode:"approved-pilot";
  projectUrl:string;
  serviceCredential:string;
  fetcher:typeof fetch;
  scope:z.infer<typeof scope>;
  credentials:Readonly<{grokKey?:string;falKey?:string}>;
  transport:(request:Request)=>Promise<Response>;
}>;

// Dormant composition for exactly one persisted account/job scope. It is
// not registered in a route, scheduler, or environment-driven worker.
// Disabled mode must not even create the dispatch intent.
export function createAccountVideoPilot(config:PilotConfig){
  if(config.mode!=="approved-pilot")return async(_claim:unknown)=>{
    void _claim;
    return {kind:"disabled" as const};
  };
  const owner=scope.parse(config.scope);
  const rpc=createVideoSubmissionRpc({...config,scope:owner});
  const credentials={...config.credentials};
  const submit=createPreparedExternalVideoSubmit({mode:config.mode,credentials,
    authorize:rpc.authorize,recordReceipt:rpc.recordReceipt,transport:config.transport});
  return async(raw:unknown)=>{
    const claim=externalVideoClaimSchema.safeParse(raw);
    if(!claim.success||claim.data.jobKey!==owner.jobKey||claim.data.claimToken!==owner.claimToken)
      return {kind:"deferred" as const,reason:"invalid_claim" as const};
    const key=claim.data.actionKey==="affiliate.shopee.video.grok_lite.generate"?credentials.grokKey:credentials.falKey;
    if(!key||/\s/.test(key))return {kind:"deferred" as const,reason:"credential_unavailable" as const};
    return dispatchExternalVideo(claim.data,{begin:rpc.begin,bind:rpc.bind,submit});
  };
}
