import { describe, expect, it, vi, afterEach } from "vitest";
import { favoriteChangeSchema, favoriteRowsSchema } from "@/lib/affiliate/favorites-contract";
import { isAffiliateFavoritesLocalEnabled, isAffiliateLinksLocalEnabled } from "@/lib/supabase/config";

const valid = {workspaceId: "f2000000-0000-4000-8000-000000000001", shopId:"777",itemId:"501",saved:true};
afterEach(()=>vi.unstubAllEnvs());
describe("favorite identity and test-only gate",()=>{
  it("accepts only numeric string identity, boolean desired state, and a valid workspace",()=>{
    expect(favoriteChangeSchema.safeParse(valid).success).toBe(true);
    for (const bad of [{...valid,shopId:"https://shopee.com.br"}, {...valid,itemId:501}, {...valid,itemId:"0"}, {...valid,userId:valid.workspaceId}, {...valid,saved:"true"}])
      expect(favoriteChangeSchema.safeParse(bad).success).toBe(false);
  });
  it("rejects provider payloads and excess rows",()=>{
    const row={shop_id:"777",item_id:"501",created_at:"2026-12-20T22:00:00+00:00"};
    expect(favoriteRowsSchema.safeParse([row]).success).toBe(true);
    expect(favoriteRowsSchema.safeParse([{...row,offerLink:"https://example.invalid"}]).success).toBe(false);
    expect(favoriteRowsSchema.safeParse(Array(21).fill(row)).success).toBe(false);
  });
  it("allows only disposable loopback CI, never a hosted environment",()=>{
    const fixture = {
      GITHUB_ACTIONS:"true", LUMINAR_DISPOSABLE_DB:"yes", LUMINAR_AFFILIATE_FAVORITES_LOCAL_TEST:"true",
      NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:54321",NEXT_PUBLIC_SITE_URL:"http://localhost:3000",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"synthetic",LUMINAR_AUTH_ENABLED:"true",LUMINAR_LEGAL_CONSENT_READY:"true",
      LEGAL_CONSENT_SIGNING_SECRET:"a".repeat(32),SUPABASE_SECRET_KEY:"sb_secret_synthetic",VERCEL_ENV:""
    };
    for (const [key,val] of Object.entries(fixture)) vi.stubEnv(key,val);
    expect(isAffiliateFavoritesLocalEnabled()).toBe(true);
    vi.stubEnv("LUMINAR_AFFILIATE_LINKS_LOCAL_TEST", "false");
    expect(isAffiliateLinksLocalEnabled()).toBe(false);
    vi.stubEnv("LUMINAR_AFFILIATE_LINKS_LOCAL_TEST", "true");
    expect(isAffiliateLinksLocalEnabled()).toBe(true);
    for (const [key,val] of [["VERCEL_ENV","preview"],["NEXT_PUBLIC_SUPABASE_URL","https://example.supabase.co"],["GITHUB_ACTIONS","false"],["LUMINAR_DISPOSABLE_DB","no"],["LUMINAR_AFFILIATE_FAVORITES_LOCAL_TEST","false"]]) {
      vi.stubEnv(key,val);
      expect(isAffiliateFavoritesLocalEnabled()).toBe(false);
      expect(isAffiliateLinksLocalEnabled()).toBe(false);
      vi.stubEnv(key,fixture[key as keyof typeof fixture]);
    }
  });
});
