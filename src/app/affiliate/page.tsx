import { redirect } from "next/navigation";
import { officialPanelPath } from "@/lib/affiliate/official-route";

// Compatibility entry for onboarding, old bookmarks and existing hub links.
export default async function AffiliatePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  redirect(officialPanelPath(tab));
}
