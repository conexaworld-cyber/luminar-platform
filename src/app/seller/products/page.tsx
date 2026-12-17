import { SellerCatalogPage } from "@/components/seller/seller-catalog-page";
import { getWorkspaceSwitcherOptions } from "@/lib/workspace-access";

export default async function SellerProductsRoute() {
  const workspaceResult = await getWorkspaceSwitcherOptions();
  const workspaceOptions = workspaceResult.status === "success" ? workspaceResult : null;
  return <SellerCatalogPage key={workspaceOptions?.selectedWorkspaceId ?? "workspace-unselected"} workspaceOptions={workspaceOptions} />
}
