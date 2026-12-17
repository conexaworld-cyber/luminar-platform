import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceHubAccess } from "@/lib/workspace-access";

type SellerCatalogClient = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
type SellerRole = "owner" | "admin" | "member" | "analyst";

export type SellerCatalogAccessResult =
  | { status: "ready"; userId: string; workspaceId: string; role: SellerRole; client: SellerCatalogClient }
  | { status: "disabled" | "unavailable" | "unauthenticated" | "legal_required" | "entitlement_required" | "forbidden" | "workspace_required" };

export async function getSellerCatalogAccess(): Promise<SellerCatalogAccessResult> {
  const access = await getWorkspaceHubAccess("seller");
  if (access.status !== "ready") return { status: access.status };

  return {
    status: "ready",
    userId: access.userId,
    workspaceId: access.workspaceId,
    role: access.role,
    client: access.client
  };
}
