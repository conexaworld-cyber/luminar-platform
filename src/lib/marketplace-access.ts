import "server-only";

import { getWorkspaceHubAccess } from "@/lib/workspace-access";
import { canRoleUseMarketplaceOperation, marketplaceCapabilityInputSchema } from "@/lib/marketplace-access-contracts";
import type { HubId } from "@/lib/marketplaces";

export type MarketplaceCapabilityAccessResult =
  | { status: "authorized"; workspaceId: string; userId: string; hub: HubId; role: "owner" | "admin" | "member" | "analyst" }
  | { status: "invalid_input" | "disabled" | "unavailable" | "unauthenticated" | "forbidden" | "workspace_required" | "legal_required" | "entitlement_required" | "capability_denied" | "role_denied" };

/**
 * Call immediately before each marketplace API operation. PostgreSQL checks
 * membership, effective hub access, connection state and the exact capability.
 */
export async function authorizeMarketplaceCapability(input: unknown): Promise<MarketplaceCapabilityAccessResult> {
  const parsed = marketplaceCapabilityInputSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid_input" };

  const access = await getWorkspaceHubAccess(parsed.data.hub);
  if (access.status !== "ready") return { status: access.status };
  if (!canRoleUseMarketplaceOperation(access.role, parsed.data.operation)) return { status: "role_denied" };

  try {
    const { data, error } = await access.client.rpc("has_marketplace_connection_capability", {
      p_workspace_id: access.workspaceId,
      p_connection_id: parsed.data.connectionId,
      p_hub_id: parsed.data.hub,
      p_capability_key: parsed.data.capabilityKey
    });
    if (error) return { status: "unavailable" };
    if (data !== true) return { status: "capability_denied" };

    return {
      status: "authorized",
      workspaceId: access.workspaceId,
      userId: access.userId,
      hub: parsed.data.hub,
      role: access.role
    };
  } catch {
    return { status: "unavailable" };
  }
}
