import { redirect } from "next/navigation";
import { isAuthFeatureEnabled, isAffiliateLinksLocalEnabled } from "@/lib/supabase/config";
import { OfficialDashboard } from "@/components/official/official-dashboard";
import { getOfficialTab } from "@/lib/affiliate/official-route";

export default async function OfficialDashboardPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab = getOfficialTab(tab);
  if (!isAuthFeatureEnabled()) {
    if (process.env.VERCEL_ENV === "production") redirect("/login?auth=disabled");
    redirect("/affiliate/official/demo" + (initialTab === "inicio" ? "" : "#" + initialTab));
  }
  return <OfficialDashboard initialTab={initialTab} linksEnabled={isAffiliateLinksLocalEnabled()} released={process.env.LUMINAR_AFFILIATE_SEARCH_RELEASED === "true"} />;
}
