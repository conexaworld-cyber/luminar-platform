import { OfficialDashboard, type Tab } from "@/components/official/official-dashboard";

const tabs: readonly Tab[] = ["inicio", "carteira", "canais", "pedidos", "insights", "produtos", "estudio"];

export default async function OfficialDashboardPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab = tabs.find(item => item === tab) ?? "inicio";
  return <OfficialDashboard initialTab={initialTab} released={process.env.LUMINAR_AFFILIATE_SEARCH_RELEASED === "true"} />;
}
