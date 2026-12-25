import { redirect } from "next/navigation";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { OfficialDashboard, type Tab } from "@/components/official/official-dashboard";

const tabs: readonly Tab[] = ["inicio", "carteira", "canais", "pedidos", "insights", "produtos", "estudio"];

export default async function OfficialDashboardPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab = tabs.find(item => item === tab) ?? "inicio";
  if (!isAuthFeatureEnabled() && process.env.VERCEL_ENV !== "production") redirect("/affiliate/official/demo" + (initialTab === "inicio" ? "" : "#" + initialTab));
  return <OfficialDashboard initialTab={initialTab} released={process.env.LUMINAR_AFFILIATE_SEARCH_RELEASED === "true"} />;
}
