// Fixed internal destinations only; never treat a query parameter as a redirect URL.
const officialTabs = ["inicio", "carteira", "canais", "pedidos", "insights", "produtos", "estudio"] as const;
export type OfficialTab = typeof officialTabs[number];

export function getOfficialTab(candidate: unknown): OfficialTab {
  return officialTabs.find(tab => tab === candidate) ?? "inicio";
}

export function officialPanelPath(candidate?: unknown): string {
  const tab = getOfficialTab(candidate);
  return "/affiliate/official" + (tab === "inicio" ? "" : "?tab=" + tab);
}
