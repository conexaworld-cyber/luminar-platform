import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listShopeeLinkHistoryForSession, recordShopeeLinkHistory } from "@/lib/affiliate/shopee-link-history";
const gate=vi.hoisted(()=>vi.fn());
const session=vi.hoisted(()=>vi.fn());
const rpc=vi.hoisted(()=>vi.fn());
const admin=vi.hoisted(()=>vi.fn());
vi.mock("@/lib/supabase/config",async original=>({...await original<typeof import("@/lib/supabase/config")>(),isAffiliateLinksLocalEnabled:gate}));
vi.mock("@/lib/supabase/admin",()=>({createSupabaseAdminClient:admin}));
vi.mock("@/lib/affiliate/shopee-enrollment-session",()=>({resolveShopeeEnrollmentAccess:session}));
const workspaceId="f2000000-0000-4000-8000-000000000001",userId="f2000000-0000-4000-8000-000000000002",sessionId="f2000000-0000-4000-8000-000000000003",connectionId="f2000000-0000-4000-8000-000000000004",operationId="f2000000-0000-4000-8000-000000000005";
const verifiedAt="2026-12-27T12:00:00Z";
const identity={workspaceId,userId,sessionId};
const context={...identity,connectionId,operationId,verifiedAt};
const item={shopId:"123",itemId:"456",url:"https://s.shopee.com.br/fixture-a"};
const row={id:operationId,shop_id:item.shopId,item_id:item.itemId,short_link:item.url,created_at:verifiedAt};
const second={...row,id:connectionId,short_link:"https://s.shopee.com.br/fixture-b"};
beforeEach(()=>{gate.mockReturnValue(true);session.mockResolvedValue({identity});admin.mockReturnValue({rpc});});
afterEach(()=>vi.resetAllMocks());
describe("personal link history",()=>{
  it("writes a minimal successful outcome with the actual account, session and operation",async()=>{
    rpc.mockResolvedValue({data:1,error:null});
    expect(await recordShopeeLinkHistory(context,[item])).toBe("saved");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("record_shopee_link_history",{p_workspace:workspaceId,p_actor:userId,p_session:sessionId,p_connection:connectionId,p_verified_at:verifiedAt,p_operation:operationId,p_items:[item]});
  });
  it.each([{...context,workspaceId:connectionId},{...context,userId:connectionId},{...context,sessionId:connectionId}])("denies foreign context",async invalid=>{
    expect(await recordShopeeLinkHistory(invalid,[item])).toBe("unavailable");expect(admin).not.toHaveBeenCalled();
  });
  it.each([[],[item,item],[{...item,url:"https://other.invalid/123"}],[{...item,secret:"private"}]].map(items=>({items})))("denies invalid or extra data",async ({items})=>{
    expect(await recordShopeeLinkHistory(context,items)).toBe("unavailable");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("reports storage ambiguity without retry",async()=>{
    rpc.mockRejectedValue(new Error("private error"));
    expect(await recordShopeeLinkHistory(context,[item])).toBe("unavailable");expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("lists only the resolved account and derives a bounded cursor",async()=>{
    rpc.mockResolvedValue({data:[row,second],error:null});
    expect(await listShopeeLinkHistoryForSession({limit:1})).toEqual({status:"success",items:[{id:row.id,...item,createdAt:verifiedAt}],next:{at:verifiedAt,id:row.id}});
    expect(rpc).toHaveBeenCalledExactlyOnceWith("list_shopee_link_history",{p_workspace:workspaceId,p_actor:userId,p_session:sessionId,p_limit:2,p_before_at:null,p_before_id:null});
    expect(session).toHaveBeenCalledTimes(2);
  });
  it("rejects caller-selected workspace and excessive pages",async()=>{
    expect((await listShopeeLinkHistoryForSession({workspaceId})).status).toBe("error");
    expect((await listShopeeLinkHistoryForSession({limit:51})).status).toBe("error");expect(rpc).not.toHaveBeenCalled();
  });
  it("does not return old session data following an account switch",async()=>{
    rpc.mockResolvedValue({data:[row],error:null});
    session.mockResolvedValueOnce({identity}).mockResolvedValueOnce({identity:{...identity,sessionId:connectionId}});
    expect((await listShopeeLinkHistoryForSession()).status).toBe("error");
  });
  it("rejects malformed stored link",async()=>{
    rpc.mockResolvedValue({data:[{...row,short_link:"https://attacker.invalid/x"}],error:null});
    expect((await listShopeeLinkHistoryForSession()).status).toBe("error");
  });
  it("fails closed outside disposable environment",async()=>{
    gate.mockReturnValue(false);
    expect(await recordShopeeLinkHistory(context,[item])).toBe("unavailable");
    expect((await listShopeeLinkHistoryForSession()).status).toBe("error");expect(session).not.toHaveBeenCalled();expect(rpc).not.toHaveBeenCalled();
  });
});
