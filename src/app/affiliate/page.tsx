import { getWorkspaceSwitcherOptions } from "@/lib/workspace-access";
import { HubOverview } from "@/components/hub-overview";

export default async function AffiliatePage() {
  const workspaceResult = await getWorkspaceSwitcherOptions();
  const workspaceOptions = workspaceResult.status === "success" ? workspaceResult : null;
  return <HubOverview hub="affiliate" workspaceOptions={workspaceOptions} />;
}
