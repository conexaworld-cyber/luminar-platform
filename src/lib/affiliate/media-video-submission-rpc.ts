import "server-only";
import { z } from "zod";
import type { VideoSubmissionReceipt } from "./media-external-video-submit";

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
  async function call(name:"consume_shopee_video_submission_grant"|"record_shopee_video_submission_receipt",body:object):Promise<boolean>{
    const response=await config.fetcher(url.origin+"/rest/v1/rpc/"+name,{
      method:"POST",headers,redirect:"error",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(5000),
      body:JSON.stringify({p_user:owner.userId,p_key:owner.jobKey,p_claim:owner.claimToken,...body}),
    });
    if(!response.ok||response.redirected)throw new Error("Submission RPC unconfirmed");
    return z.boolean().parse(await response.json());
  }
  return {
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
