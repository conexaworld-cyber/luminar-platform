import { ShopeeGarimpoPage } from "@/components/affiliate/shopee-garimpo-page";
import { getWorkspaceSwitcherOptions } from "@/lib/workspace-access";

export default async function AffiliateShopeeGarimpoRoute() {
  const workspaceResult = await getWorkspaceSwitcherOptions();
  const workspaceOptions = workspaceResult.status === "success" ? workspaceResult : null;
  return <ShopeeGarimpoPage workspaceOptions={workspaceOptions} />;
}
