import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";

const digest=z.string().regex(/^[a-f0-9]{64}$/);
const uuid=z.string().uuid().refine(s=>s===s.toLowerCase());
const referenceSchema=z.object({readId:uuid,jobKey:digest,userId:uuid,
  projectRef:z.string().regex(/^[a-z0-9]{20}$/),billingScopeSha256:digest}).strict();
const utc=z.iso.datetime({precision:3}).refine(s=>{
  const t=Date.parse(s);return Number.isFinite(t)&&new Date(t).toISOString()===s;
});
const transitionSchema=z.object({reference:referenceSchema,captureSha256:digest,
  revision:z.number().int().min(0).max(2147483646),action:z.enum(["release","hold","purge"]),
  policySha256:z.union([digest,z.literal("")]),eligibleAt:z.union([utc,z.literal("")]),evidenceSha256:digest}).strict()
  .refine(e=>e.evidenceSha256!==e.captureSha256&&e.evidenceSha256!==e.policySha256&&
    (e.action==="hold"?e.policySha256===""&&e.eligibleAt==="":
      e.policySha256!==""&&e.policySha256!==e.captureSha256&&e.eligibleAt!==""));
const inventorySchema=z.object({captureSha256:digest,revision:z.number().int().min(0).max(2147483647),
  state:z.enum(["held","released","purged"]),policySha256:digest.nullable(),eligibleAt:utc.nullable(),
  eventSha256:digest.nullable(),rawBytes:z.number().int().min(0).max(21*65536)}).strict()
  .refine(v=>(v.state==="purged"?v.rawBytes===0:v.rawBytes>0)&&
    (v.state==="held"?v.policySha256===null&&v.eligibleAt===null:v.policySha256!==null&&v.eligibleAt!==null)&&
    (v.revision===0?v.state==="held"&&v.eventSha256===null:v.eventSha256!==null));
const referenceParams=(r:z.infer<typeof referenceSchema>)=>[r.readId,r.jobKey,r.userId,r.projectRef,r.billingScopeSha256];

// Private operator SQL adapter only. No default connection, caller, timer,
// legal-duration policy, automatic deletion or raw bytes in the response.
export function createFalCaptureRetentionStore(query:(sql:string,params:readonly (string|number)[],signal:AbortSignal)=>Promise<unknown>){
  return {
    inspect:async(raw:unknown,signal:AbortSignal)=>{
      signal.throwIfAborted();
      const ref=referenceSchema.parse(raw);
      const result=await query("select luminar_media_internal.inspect_pilot_fal_capture_retention($1,$2,$3,$4,$5)",referenceParams(ref),signal);
      signal.throwIfAborted();
      return inventorySchema.parse(result);
    },
    apply:async(raw:unknown,signal:AbortSignal)=>{
      signal.throwIfAborted();
      const e=transitionSchema.parse(raw);
      const params=[...referenceParams(e.reference),e.captureSha256,e.revision,e.action,e.policySha256,e.eligibleAt,e.evidenceSha256];
      const receipt=createHash("sha256").update(JSON.stringify(["fal-capture-retention-v1",...params])).digest("hex");
      const result=await query("select luminar_media_internal.apply_pilot_fal_capture_retention($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
        [...params,receipt],signal);
      signal.throwIfAborted();
      if(result!==receipt)throw Error("Retention event unconfirmed");
      return receipt;
    },
  };
}
