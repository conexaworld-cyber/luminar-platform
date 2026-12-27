import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import { listManagedShopeeLinksForSession,manageShopeeLinkForSession } from "@/lib/affiliate/shopee-link-management";
const gate=vi.hoisted(()=>vi.fn());
const session=vi.hoisted(()=>vi.fn());
const rpc=vi.hoisted(()=>vi.fn());
const admin=vi.hoisted(()=>vi.fn());
vi.mock("@/lib/supabase/config",async original=>({...await original<typeof import("@/lib/supabase/config")>(),isAffiliateLinksLocalEnabled:gate}));
vi.mock("@/lib/supabase/admin",()=>({createSupabaseAdminClient:admin}));
vi.mock("@/lib/affiliate/shopee-enrollment-session",()=>({resolveShopeeEnrollmentAccess:session}));
const workspaceId="f2000000-0000-4000-8000-000000000001",userId="f2000000-0000-4000-8000-000000000002",sessionId="f2000000-0000-4000-8000-000000000003",id="f2000000-0000-4000-8000-000000000004",otherId="f2000000-0000-4000-8000-000000000005";
const at="2026-12-27T12:00:00Z";
const identity={workspaceId,userId,sessionId};
const row={id,shop_id:"123",item_id:"456",short_link:"https://s.shopee.com.br/fixture-a",created_at:at,label:"Campanha 100%",is_favorite:true};
const base={p_workspace:workspaceId,p_actor:userId,p_session:sessionId};
const updateBase={...base,p_id:id,p_action:"update",p_set_label:false,p_label:null,p_favorite:null};
beforeEach(()=>{gate.mockReturnValue(true);session.mockResolvedValue({identity});admin.mockReturnValue({rpc});});
afterEach(()=>vi.resetAllMocks());

describe("personal link management",()=>{
  it("lists only the current account, filters literally and builds the next cursor",async()=>{
    rpc.mockResolvedValue({data:[row,{...row,id:otherId}],error:null});
    expect(await listManagedShopeeLinksForSession({limit:1,filters:{shopId:"123",itemId:"456",favoritesOnly:true,query:" 100% "}})).toEqual({
      status:"success",items:[{id,shopId:"123",itemId:"456",url:row.short_link,createdAt:at,label:row.label,favorite:true}],
      next:{at,id}
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("list_managed_shopee_links",{...base,p_limit:2,p_before_at:null,p_before_id:null,p_shop_id:"123",p_item_id:"456",p_favorites_only:true,p_query:"100%"});
    expect(session).toHaveBeenCalledTimes(2);
  });
  it("uses explicit cursor and default filters",async()=>{
    rpc.mockResolvedValue({data:[],error:null});
    expect(await listManagedShopeeLinksForSession({before:{at,id}})).toEqual({status:"success",items:[],next:null});
    expect(rpc).toHaveBeenCalledExactlyOnceWith("list_managed_shopee_links",{...base,p_limit:26,p_before_at:at,p_before_id:id,p_shop_id:null,p_item_id:null,p_favorites_only:false,p_query:null});
  });
  it.each([{workspaceId},{limit:51},{filters:{userId}},{filters:{itemId:"-1"}},{filters:{query:""}},{filters:{query:"x".repeat(81)}},{before:{id}},{filters:{favoritesOnly:"yes"}}])("rejects invalid list input %j",async input=>{
    expect((await listManagedShopeeLinksForSession(input)).status).toBe("error");expect(rpc).not.toHaveBeenCalled();
  });
  it.each([{...row,short_link:"https://other.invalid/x"},{...row,label:" x "},{...row,label:"x".repeat(81)},{...row,label:"x\ny"},{...row,owner_user_id:userId},{...row,is_favorite:"true"}])("rejects malformed provider-independent records",async invalid=>{
    rpc.mockResolvedValue({data:[invalid],error:null});
    expect((await listManagedShopeeLinksForSession()).status).toBe("error");
  });
  it("refuses a result violating requested favorite or product filter",async()=>{
    rpc.mockResolvedValue({data:[{...row,is_favorite:false}],error:null});
    expect((await listManagedShopeeLinksForSession({filters:{favoritesOnly:true}})).status).toBe("error");
    rpc.mockResolvedValue({data:[row],error:null});
    expect((await listManagedShopeeLinksForSession({filters:{itemId:"999"}})).status).toBe("error");
  });
  it("updates desired favorite without touching label",async()=>{
    rpc.mockResolvedValue({data:true,error:null});
    expect(await manageShopeeLinkForSession({action:"update",id,favorite:false})).toEqual({status:"success",action:"update"});
    expect(rpc).toHaveBeenCalledExactlyOnceWith("manage_shopee_link_history",{...updateBase,p_favorite:false});
  });
  it("sets or clears a label without toggling favorite",async()=>{
    rpc.mockResolvedValue({data:true,error:null});
    expect((await manageShopeeLinkForSession({action:"update",id,label:" Campanha "})).status).toBe("success");
    expect(rpc).toHaveBeenNthCalledWith(1,"manage_shopee_link_history",{...updateBase,p_set_label:true,p_label:"Campanha"});
    expect((await manageShopeeLinkForSession({action:"update",id,label:null})).status).toBe("success");
    expect(rpc).toHaveBeenNthCalledWith(2,"manage_shopee_link_history",{...updateBase,p_set_label:true,p_label:null});
  });
  it("deletes only the saved record with no provider request",async()=>{
    rpc.mockResolvedValue({data:true,error:null});
    const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
    try {
      expect(await manageShopeeLinkForSession({action:"delete",id})).toEqual({status:"success",action:"delete"});
      expect(rpc).toHaveBeenCalledExactlyOnceWith("manage_shopee_link_history",{...updateBase,p_action:"delete"});
      expect(fetcher).not.toHaveBeenCalled();
    } finally {vi.unstubAllGlobals();}
  });
  it.each([{action:"update",id},{action:"toggle",id},{action:"update",id,label:""}, {action:"update",id,label:"a".repeat(81)},
    {action:"update",id,label:"a\nb"},{action:"update",id,customerId:userId,favorite:true},{action:"update",id,url:row.short_link,favorite:true},
    {action:"delete",id,label:null},{action:"delete",id,workspaceId},{action:"delete",id:"not-a-uuid"}])("rejects invalid change %j",async input=>{
    expect((await manageShopeeLinkForSession(input)).status).toBe("error");expect(rpc).not.toHaveBeenCalled();
  });
  it("reports missing and inaccessible records uniformly",async()=>{
    rpc.mockResolvedValue({data:false,error:null});
    const expected={status:"not_found",message:"Registro indisponível."};
    expect(await manageShopeeLinkForSession({action:"delete",id})).toEqual(expected);
    expect(await manageShopeeLinkForSession({action:"update",id:otherId,favorite:true})).toEqual(expected);
  });
  it("discards responses after the session changes",async()=>{
    rpc.mockResolvedValue({data:[row],error:null});
    session.mockResolvedValueOnce({identity}).mockResolvedValueOnce({identity:{...identity,sessionId:otherId}});
    expect((await listManagedShopeeLinksForSession()).status).toBe("error");
    rpc.mockResolvedValue({data:true,error:null});
    session.mockResolvedValueOnce({identity}).mockResolvedValueOnce({identity:{...identity,userId:otherId}});
    expect((await manageShopeeLinkForSession({action:"update",id,favorite:true})).status).toBe("error");
  });
  it("fails closed for missing login, closed gate or RPC failure without retry",async()=>{
    gate.mockReturnValue(false);
    expect((await listManagedShopeeLinksForSession()).status).toBe("error");
    expect((await manageShopeeLinkForSession({action:"delete",id})).status).toBe("error");
    expect(session).not.toHaveBeenCalled();
    gate.mockReturnValue(true);session.mockResolvedValueOnce(null);
    expect((await manageShopeeLinkForSession({action:"delete",id})).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockRejectedValue(new Error("private diagnostic"));
    expect((await manageShopeeLinkForSession({action:"delete",id})).status).toBe("error");
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
