import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enrollShopeeAffiliate } from "@/lib/affiliate/shopee-affiliate-enrollment";

const mocks = vi.hoisted(() => ({gate:vi.fn(),admin:vi.fn(),rpc:vi.fn()}));
vi.mock("@/lib/supabase/config",()=>({isAffiliateLinksLocalEnabled:mocks.gate}));
vi.mock("@/lib/supabase/admin",()=>({createSupabaseAdminClient:mocks.admin}));

const identity = {
  workspaceId:"a0000000-0000-4000-8000-000000000001",
  userId:"a0000000-0000-4000-8000-000000000002",
  sessionId:"a0000000-0000-4000-8000-000000000003"
};
const other = "b0000000-0000-4000-8000-000000000001";
const credentials = {appId:"fixture-personal",secret:"fixture-secret"};
const time = "2026-12-27T10:00:00.000Z";
const fingerprint = createHash("sha256").update(credentials.appId).digest("hex");
const proof = {...identity,affiliateId:"fixture-owner",appFingerprint:fingerprint,verifiedAt:time,capability:"affiliate.shopee.link.generate"};
function deps() {
  return {authorize:vi.fn(async ():Promise<typeof identity|null>=>identity),admit:vi.fn(async ()=>true),verify:vi.fn(async ():Promise<unknown>=>proof)};
}
beforeEach(()=>{
  vi.useFakeTimers(); vi.setSystemTime(new Date(time));
  mocks.gate.mockReturnValue(true);
  mocks.admin.mockReturnValue({rpc:mocks.rpc});
  mocks.rpc.mockResolvedValue({data:other,error:null});
});
afterEach(()=>{vi.resetAllMocks();vi.unstubAllEnvs();vi.useRealTimers();});

describe("Shopee individual enrollment coordinator (local only)",()=>{
  it("derives all identifiers from trusted authorization and verification and sends one atomic RPC",async()=>{
    const d=deps();
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"enrolled"});
    expect(d.authorize).toHaveBeenCalledTimes(2);
    expect(d.admit).toHaveBeenCalledExactlyOnceWith(identity);
    expect(d.admit.mock.invocationCallOrder[0]).toBeLessThan(d.verify.mock.invocationCallOrder[0]);
    expect(d.verify).toHaveBeenCalledWith(identity,credentials);
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("enroll_verified_shopee_affiliate",{
      p_workspace_id:identity.workspaceId,p_actor_id:identity.userId,p_session_id:identity.sessionId,
      p_app_id:credentials.appId,p_secret:credentials.secret,p_affiliate_id:proof.affiliateId,p_provider_verified_at:time
    });
  });
  it("does nothing outside the disposable gate or without an authoritative verifier",async()=>{
    const d=deps();
    mocks.gate.mockReturnValueOnce(false);
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"blocked",reason:"unavailable"});
    expect(await enrollShopeeAffiliate(credentials,{authorize:d.authorize,admit:d.admit})).toEqual({status:"blocked",reason:"unavailable"});
    expect(d.authorize).not.toHaveBeenCalled(); expect(d.verify).not.toHaveBeenCalled(); expect(mocks.admin).not.toHaveBeenCalled();
  });
  it.each([{...credentials,affiliateId:"claimed"},{...credentials,workspaceId:other},{...credentials,secret:"bad"},{...credentials,appId:"https://invalid"}])("rejects untrusted or malformed input",async input=>{
    const d=deps();
    expect(await enrollShopeeAffiliate(input,d)).toEqual({status:"blocked",reason:"invalid"});
    expect(d.authorize).not.toHaveBeenCalled(); expect(mocks.admin).not.toHaveBeenCalled();
  });
  it.each([["SHOPEE_AFFILIATE_APP_ID",credentials.appId],["LUMINAR_SHOPEE_PILOT_APP_FINGERPRINT",fingerprint]])("rejects shared or pilot credentials",async(key,value)=>{
    vi.stubEnv(key,value);
    const d=deps();
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"blocked",reason:"invalid"});
    expect(d.verify).not.toHaveBeenCalled(); expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it.each([null,{...proof,userId:other},{...proof,workspaceId:other},{...proof,sessionId:other},
    {...proof,appFingerprint:"a".repeat(64)},{...proof,capability:"seller.products.read"},
    {...proof,verifiedAt:"2026-12-27T09:54:59.000Z"},{...proof,verifiedAt:"2026-12-27T10:00:01.000Z"},
    {...proof,affiliateId:""},{searchSucceeded:true},{shortLink:"https://s.shopee.com.br/fixture"}])("refuses missing or wrong provider evidence",async evidence=>{
    const d=deps();d.verify.mockResolvedValue(evidence);
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"blocked",reason:"verification"});
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it.each([null,{...identity,userId:other},{...identity,workspaceId:other},{...identity,sessionId:other}])("blocks revoked or changed identity after verification",async changed=>{
    const d=deps();d.authorize.mockResolvedValueOnce(identity).mockResolvedValueOnce(changed);
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"blocked",reason:"denied"});
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("never verifies when authorization is absent",async()=>{
    const d=deps();d.authorize.mockResolvedValue(null);
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"blocked",reason:"denied"});
    expect(d.verify).not.toHaveBeenCalled();
  });
  it("consumes no provider or Vault operation if admission is denied",async()=>{
    const d=deps();d.admit.mockResolvedValue(false);
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"blocked",reason:"rate-limit"});
    expect(d.verify).not.toHaveBeenCalled();expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("does not call the verifier if isolation closes during admission",async()=>{
    const d=deps();mocks.gate.mockReturnValueOnce(true).mockReturnValueOnce(false);
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"blocked",reason:"unavailable"});
    expect(d.verify).not.toHaveBeenCalled();expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("checks the isolation gate again before the privileged call",async()=>{
    const d=deps();mocks.gate.mockReturnValueOnce(true).mockReturnValueOnce(true).mockReturnValueOnce(false);
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"blocked",reason:"unavailable"});
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("does not retry or disclose a conflicting or failed write",async()=>{
    const d=deps();
    mocks.rpc.mockResolvedValue({data:null,error:{message:credentials.secret,code:"23505"}});
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"blocked",reason:"persistence"});
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    mocks.rpc.mockRejectedValueOnce(new Error(credentials.secret));
    expect(await enrollShopeeAffiliate(credentials,d)).toEqual({status:"blocked",reason:"unavailable"});
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
  });
});
