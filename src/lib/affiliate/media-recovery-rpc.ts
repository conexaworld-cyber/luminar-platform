import "server-only";
import { z } from "zod";
import type { MediaRecoveryPorts } from "./media-recovery";

const key = z.string().regex(/^[a-f0-9]{64}$/);
const page = z.array(z.object({job_key: key}).strict()).max(100);
type Proof = Parameters<MediaRecoveryPorts["record"]>[0];
type RecoveryRpc = Pick<MediaRecoveryPorts,"load"|"record"|"settle"> & {
  acquireAdmission: () => Promise<unknown>;
  completeAdmission: (token:string,outcome:"page"|"sweep"|"unavailable",after:string|null) => Promise<unknown>;
  list: (limit: number, after?: string | null) => Promise<string[]>;
};

// Explicit trusted config only: no browser input, no automatic activation,
// no credentials in URLs/logs, no implicit mutation retries.
type Config = {projectUrl: string; serviceCredential: string};
function createRecoveryRpc(config: Config, user?: string): RecoveryRpc {
  const url = new URL(config.projectUrl);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost","127.0.0.1"].includes(url.hostname))) ||
      url.pathname !== "/" || url.username || url.password || url.search || url.hash ||
      !config.serviceCredential || /\s/.test(config.serviceCredential)) throw new Error("Invalid media RPC configuration");
  const headers: Record<string,string> = {apikey: config.serviceCredential, "Content-Type":"application/json"};
  if (!config.serviceCredential.startsWith("sb_secret_")) headers.Authorization = "Bearer "+config.serviceCredential;
  async function rpc(name: string, body: object): Promise<unknown> {
    const response = await fetch(url.origin+"/rest/v1/rpc/"+name, {
      method:"POST", headers, body:JSON.stringify(body), redirect:"error", cache:"no-store",
      signal:AbortSignal.timeout(30_000)
    });
    if (!response.ok) throw new Error("Media recovery RPC failed");
    return response.json();
  }
  const scope = user === undefined ? {} : {p_user:user};
  return {
    load: jobKey => rpc(user === undefined ? "get_shopee_media_recovery_snapshot" : "get_shopee_media_account_recovery_snapshot",{...scope,p_key:key.parse(jobKey)}),
    record: (proof: Proof) => rpc("record_verified_shopee_media_outcome",proof),
    settle: (jobKey,revision) => rpc("settle_shopee_media_job",{
      p_key:key.parse(jobKey),p_revision:z.number().int().min(2).max(4).parse(revision)
    }),
    acquireAdmission:()=>rpc(user === undefined ? "acquire_shopee_media_recovery_admission" : "acquire_shopee_media_account_recovery_admission",scope),
    completeAdmission:async(token,outcome,after)=>rpc(user === undefined ? "complete_shopee_media_recovery_admission" : "complete_shopee_media_account_recovery_admission",{
      ...scope,p_token:z.string().uuid().parse(token),p_outcome:z.enum(["page","sweep","unavailable"]).parse(outcome),p_after:key.nullable().parse(after)
    }),
    async list(limit,after=null) {
      const bounded=z.number().int().min(1).max(100).parse(limit);
      const cursor=key.nullable().parse(after);
      const rows=page.parse(await rpc(user === undefined ? "list_shopee_media_recovery_jobs" : "list_shopee_media_account_recovery_jobs",{...scope,p_limit:bounded,p_after:cursor}));
      const keys=rows.map(row=>row.job_key);
      if (keys.length>bounded || keys.some((value,i)=> (i===0 ? cursor!==null && value<=cursor : value<=keys[i-1])))
        throw new Error("Invalid media recovery page");
      return keys;
    }
  };
}

// Legacy offline pilot, never the normal account path.
export function createMediaRecoveryRpc(config: Config): RecoveryRpc {
  return createRecoveryRpc(config);
}
// The account UUID must come from the trusted persisted job/event, not client input.
export function createAccountMediaRecoveryRpc(config: Config, user: string): RecoveryRpc {
  return createRecoveryRpc(config,z.string().uuid().parse(user));
}
