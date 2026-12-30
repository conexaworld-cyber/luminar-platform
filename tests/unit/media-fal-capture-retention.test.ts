import { createHash } from "node:crypto";
import { describe,expect,it,vi } from "vitest";
import { createFalCaptureRetentionStore } from "@/lib/affiliate/media-fal-capture-retention";
const reference={readId:"123e4567-e89b-42d3-a456-426614174000",jobKey:"a".repeat(64),
  userId:"123e4567-e89b-42d3-a456-426614174001",projectRef:"a".repeat(20),billingScopeSha256:"b".repeat(64)};
const event={reference,captureSha256:"c".repeat(64),revision:0,action:"release",
  policySha256:"d".repeat(64),eligibleAt:"2026-12-29T00:00:00.000Z",evidenceSha256:"e".repeat(64)};
const params=[reference.readId,reference.jobKey,reference.userId,reference.projectRef,reference.billingScopeSha256,
  event.captureSha256,event.revision,event.action,event.policySha256,event.eligibleAt,event.evidenceSha256];
const receipt=createHash("sha256").update(JSON.stringify(["fal-capture-retention-v1",...params])).digest("hex");
const signal=new AbortController().signal;
const qc=()=>vi.fn(async(_sql:string,_params:readonly(string|number)[],_signal:AbortSignal):Promise<unknown>=>{
  void _sql;void _params;void _signal;return receipt;
});
describe("private fal retention adapter",()=>{
  it("binds explicit policy, exact capture, user, project, revision and evidence in canonical SQL receipt",async()=>{
    const query=qc();const store=createFalCaptureRetentionStore(query);
    expect(await store.apply(event,signal)).toBe(receipt);
    expect(query).toHaveBeenCalledWith("select luminar_media_internal.apply_pilot_fal_capture_retention($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",[...params,receipt],signal);
    query.mockResolvedValueOnce(true);
    await expect(store.apply(event,signal)).rejects.toThrow("Retention event unconfirmed");
  });
  it("rejects implicit policy, malformed date, reused digest, stale shape and raw payload before SQL",async()=>{
    const query=qc();const store=createFalCaptureRetentionStore(query);
    for(const value of [
      {...event,policySha256:""},{...event,eligibleAt:"2026-12-29"},{...event,eligibleAt:"2026-02-30T00:00:00.000Z"},
      {...event,evidenceSha256:event.captureSha256},{...event,evidenceSha256:event.policySha256},
      {...event,action:"purge",eligibleAt:""},{...event,action:"hold"},{...event,revision:-1},
      {...event,reference:{...reference,readId:reference.readId.toUpperCase()}},{...event,pages:["raw data"]},
    ]) await expect(store.apply(value,signal)).rejects.toThrow();
    expect(query).not.toHaveBeenCalled();
  });
  it("allows hold without policy and requires a fresh exact receipt; abort fails closed",async()=>{
    const query=qc();const store=createFalCaptureRetentionStore(query);
    const hold={...event,action:"hold",policySha256:"",eligibleAt:"",revision:1};
    const values=[...params.slice(0,6),1,"hold","","",event.evidenceSha256];
    const hash=createHash("sha256").update(JSON.stringify(["fal-capture-retention-v1",...values])).digest("hex");
    query.mockResolvedValueOnce(hash);
    expect(await store.apply(hold,signal)).toBe(hash);
    const canceled=new AbortController();canceled.abort();
    await expect(store.apply(event,canceled.signal)).rejects.toThrow();
    expect(query).toHaveBeenCalledTimes(1);
  });
  it("returns only exact inventory metadata, rejects raw content and inconsistent tombstones",async()=>{
    const query=qc(),store=createFalCaptureRetentionStore(query);
    const held={captureSha256:event.captureSha256,revision:0,state:"held",policySha256:null,eligibleAt:null,eventSha256:null,rawBytes:30};
    query.mockResolvedValueOnce(held);
    expect(await store.inspect(reference,signal)).toEqual(held);
    expect(query).toHaveBeenCalledWith("select luminar_media_internal.inspect_pilot_fal_capture_retention($1,$2,$3,$4,$5)",params.slice(0,5),signal);
    for(const response of [{...held,manifest:"raw"},{...held,state:"purged",rawBytes:3},{...held,rawBytes:0}]){
      query.mockResolvedValueOnce(response);await expect(store.inspect(reference,signal)).rejects.toThrow();
    }
    const purged={...held,revision:2,state:"purged",policySha256:event.policySha256,eligibleAt:event.eligibleAt,eventSha256:receipt,rawBytes:0};
    query.mockResolvedValueOnce(purged);expect(await store.inspect(reference,signal)).toEqual(purged);
  });
});
