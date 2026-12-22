import { describe, expect, it } from "vitest";
import { mediaGenerationInputSchema, mediaReplay, prepareMediaJob, transitionMediaJob, type MediaJob } from "../../src/lib/affiliate/media-generation-job";

const workspaceId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const reservationId = "33333333-3333-4333-8333-333333333333";
const assetId = "44444444-4444-4444-8444-444444444444";
const otherId = "55555555-5555-4555-8555-555555555555";
const scope = { workspaceId, userId, hub: "affiliate", marketplace: "shopee" };
const image = {format:"image", productName:"Fone Bluetooth", benefit:"Conexão sem fio", channel:"Instagram Feed", idempotencyKey:"request-0001"};
const video = {...image, format:"video", variant:"grok_lite", channel:"TikTok"};
const initial = () => prepareMediaJob(scope, image);

function event(job: MediaJob, type: string, extra: Record<string, unknown> = {}) {
  return {jobKey: job.key, expectedRevision: job.revision, type, ...extra};
}
function step(job: MediaJob, type: string, extra: Record<string, unknown> = {}) {
  const next = transitionMediaJob(job, event(job,type,extra));
  if (!next) throw new Error("Unexpected transition: " + type);
  expect(next.revision).toBe(job.revision + 1);
  return next;
}
const reserved = () => step(initial(),"reservation_confirmed",{reservationId});
const dispatch = () => step(reserved(),"dispatch_claimed");

describe("Shopee affiliate media job preparation", () => {
  it("only maps the existing three billable operations and fixed video output", () => {
    expect(initial().reservation.actionKey).toBe("affiliate.shopee.image.generate");
    for (const variant of ["grok_lite","minimax"]) {
      const job = prepareMediaJob(scope,{...video,variant});
      expect(job.reservation.actionKey).toBe("affiliate.shopee.video."+variant+".generate");
      expect(job.outputSpec).toEqual({format:"video",durationSeconds:8,aspectRatio:"9:16"});
    }
    expect(initial()).toMatchObject({status:"pending_reservation",revision:0,reservationId:null,assetId:null});
    expect(initial().reservation.idempotencyKey).toMatch(/^media:[a-f0-9]{64}$/);
  });
  it.each([
    {format:"caption"}, {format:"video"}, {format:"video",variant:"unknown"}, {variant:"grok_lite"},
    {durationSeconds:10}, {aspectRatio:"1:1"}, {workspaceId}, {userId}, {credits:1}, {quantity:2},
    {actionKey:"affiliate.shopee.image.generate"}, {price:0}, {balance:1000}, {providerUrl:"https://example.com"},
    {referenceUrl:"https://example.com"}, {productName:" "}, {benefit:" "}, {benefit:"x".repeat(241)},
    {channel:"unknown"}, {idempotencyKey:"short"}
  ])("rejects invalid or authority-injecting input %j", patch => {
    expect(mediaGenerationInputSchema.safeParse({...image,...patch}).success).toBe(false);
  });
  it.each([{hub:"seller"},{marketplace:"amazon"},{marketplace:"tiktok"},{userId:"anonymous"},{workspaceId:"invalid"}])(
    "rejects unsupported scope %j", patch => {
      expect(() => prepareMediaJob({...scope,...patch},image)).toThrow();
    }
  );
  it("binds the reservation and operation identity to normalized request, owner and workspace", () => {
    const first = initial();
    expect(mediaReplay(first,prepareMediaJob(scope,{...image,productName:" Fone Bluetooth "}))).toBe("replay");
    for (const changed of [{...image,benefit:"Novo benefício"},{...video},{...video,variant:"minimax"},{...image,channel:"WhatsApp"}]) {
      const candidate = prepareMediaJob(scope,changed);
      expect(candidate.key).toBe(first.key);
      expect(candidate.reservation.idempotencyKey).toBe(first.reservation.idempotencyKey);
      expect(mediaReplay(first,candidate)).toBe("conflict");
    }
    for (const changedScope of [{...scope,userId:otherId},{...scope,workspaceId:otherId}]) {
      const candidate = prepareMediaJob(changedScope,image);
      expect(mediaReplay(first,candidate)).toBe("different_job");
      expect(candidate.reservation.idempotencyKey).not.toBe(first.reservation.idempotencyKey);
    }
    expect(mediaReplay(first,prepareMediaJob(scope,{...image,idempotencyKey:"request-0002"}))).toBe("different_job");
  });
});

describe("media job lifecycle", () => {
  it("requires reservation, claim, verified private asset and capture before success", () => {
    const start = initial();
    expect(transitionMediaJob(start,event(start,"dispatch_claimed"))).toBeNull();
    const running = step(dispatch(),"provider_accepted");
    expect(transitionMediaJob(running,event(running,"capture_confirmed",{reservationId}))).toBeNull();
    const output = step(running,"verified_output_stored",{assetId});
    expect(output.status).toBe("capture_pending");
    expect(transitionMediaJob(output,event(output,"capture_confirmed",{reservationId:otherId}))).toBeNull();
    expect(transitionMediaJob(output,event(output,"cancel_before_dispatch"))).toBeNull();
    const final = step(output,"capture_confirmed",{reservationId});
    expect(final).toMatchObject({status:"succeeded",assetId,reservationId});
    expect(transitionMediaJob(final,event(final,"release_confirmed",{reservationId}))).toBeNull();
    expect(transitionMediaJob(final,event(final,"dispatch_claimed"))).toBeNull();
  });
  it("rejects wrong job, stale revision, malformed receipt and extra client fields", () => {
    const start = initial();
    const next = reserved();
    expect(transitionMediaJob(next,event(start,"reservation_confirmed",{reservationId}))).toBeNull();
    expect(transitionMediaJob(start,event(start,"reservation_confirmed",{reservationId:"invalid"}))).toBeNull();
    expect(transitionMediaJob(start,event(start,"reservation_confirmed",{reservationId,jobKey:"f".repeat(64)}))).toBeNull();
    expect(transitionMediaJob(start,event(start,"reservation_confirmed",{reservationId,credits:0}))).toBeNull();
    expect(transitionMediaJob(next,event(next,"dispatch_claimed",{expectedRevision:0}))).toBeNull();
  });
  it("does not dispatch or settle after definitive reservation rejection", () => {
    const failed = step(initial(),"reservation_rejected");
    expect(failed).toMatchObject({status:"failed",reservationId:null});
    expect(transitionMediaJob(failed,event(failed,"dispatch_claimed"))).toBeNull();
    expect(transitionMediaJob(failed,event(failed,"release_confirmed",{reservationId}))).toBeNull();
  });
  it("holds the reservation on uncertain provider outcome; never retries or releases blindly", () => {
    const uncertain = step(dispatch(),"provider_outcome_unknown");
    expect(uncertain).toMatchObject({status:"reconciliation_required",reservationId});
    for (const type of ["dispatch_claimed","cancel_before_dispatch","provider_outcome_unknown","release_confirmed","capture_confirmed"]) {
      expect(transitionMediaJob(uncertain,event(uncertain,type,{...(type.endsWith("confirmed") ? {reservationId} : {})}))).toBeNull();
    }
    expect(step(uncertain,"verified_output_stored",{assetId}).status).toBe("capture_pending");
    const release = step(uncertain,"verified_no_output");
    expect(release).toMatchObject({status:"release_pending",releaseOutcome:"failed"});
    expect(step(release,"release_confirmed",{reservationId}).status).toBe("failed");
  });
  it("cancels reserved work before dispatch; settles only with matching release receipt", () => {
    const start = initial();
    expect(transitionMediaJob(start,event(start,"cancel_before_dispatch"))).toBeNull();
    const release = step(reserved(),"cancel_before_dispatch");
    expect(release).toMatchObject({status:"release_pending",releaseOutcome:"cancelled",assetId:null});
    expect(transitionMediaJob(release,event(release,"release_confirmed",{reservationId:otherId}))).toBeNull();
    expect(transitionMediaJob(release,event(release,"dispatch_claimed"))).toBeNull();
    expect(step(release,"release_confirmed",{reservationId}).status).toBe("cancelled");
  });
  it("cannot cancel an in-flight job without provider confirmation", () => {
    const processing = step(dispatch(),"provider_accepted");
    expect(transitionMediaJob(processing,event(processing,"cancel_before_dispatch"))).toBeNull();
    const release = step(processing,"verified_provider_cancelled");
    expect(step(release,"release_confirmed",{reservationId}).status).toBe("cancelled");
  });
});
