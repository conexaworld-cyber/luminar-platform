import "server-only";

import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";

type SellerCatalogClient = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
type SellerRole = "owner" | "admin" | "member" | "analyst";
export const WORKSPACE_COOKIE = "luminar_workspace";
export const SELLER_WORKSPACE_COOKIE = "luminar_seller_workspace";

export type SellerCatalogAccessResult =
  | { status: "ready"; userId: string; workspaceId: string; role: SellerRole; client: SellerCatalogClient }
  | { status: "disabled" | "unavailable" | "unauthenticated" | "legal_required" | "entitlement_required" | "forbidden" | "workspace_required" };

export async function getSellerCatalogAccess(requestedWorkspaceId?: string): Promise<SellerCatalogAccessResult> {
  if (!isAuthFeatureEnabled()) return { status: "disabled" };
  const client = await createSupabaseServerClient();
  if (!client) return { status: "unavailable" };

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const user = authData.user;
    if (authError || !user || !user.email_confirmed_at) return { status: "unauthenticated" };

    const documents = await getCurrentLegalDocuments(client);
    if (!documents) return { status: "legal_required" };
    const { data: acceptances, error: acceptanceError } = await client
      .from("user_legal_acceptances")
      .select("document_version_id, action_type")
      .eq("user_id", user.id)
      .in("document_version_id", documents.map((document) => document.id));
    if (acceptanceError || !acceptances || !documents.every((document) => {
      const expected = document.document_type === "terms_of_use" ? "accepted_terms" : "acknowledged_privacy";
      return acceptances.some((item) => item.document_version_id === document.id && item.action_type === expected);
    })) return { status: "legal_required" };

    const cookieStore = await cookies();
    const cookieWorkspaceId = cookieStore.get(WORKSPACE_COOKIE)?.value ?? cookieStore.get(SELLER_WORKSPACE_COOKIE)?.value;
    const workspaceId = requestedWorkspaceId ?? cookieWorkspaceId;
    const { data: memberships, error: membershipError } = await client
      .from("workspace_members")
      .select("workspace_id, role")
      .eq("user_id", user.id)
      .eq("status", "active");
    if (membershipError || !memberships) return { status: "unavailable" };

    if (!workspaceId && memberships.length > 1) return { status: "workspace_required" };
    const selectedWorkspaceId = workspaceId ?? memberships[0]?.workspace_id;
    if (!selectedWorkspaceId) return { status: "forbidden" };

    const membership = memberships.find((item) => item.workspace_id === selectedWorkspaceId);
    if (!membership || !["owner", "admin", "member", "analyst"].includes(membership.role)) {
      return { status: "forbidden" };
    }

    const { data: hasSellerEntitlement, error: entitlementError } = await client.rpc("has_active_hub_entitlement", {
      p_workspace_id: selectedWorkspaceId,
      p_hub_id: "seller"
    });
    if (entitlementError || typeof hasSellerEntitlement !== "boolean") return { status: "unavailable" };
    if (!hasSellerEntitlement) return { status: "entitlement_required" };

    return {
      status: "ready",
      userId: user.id,
      workspaceId: selectedWorkspaceId,
      role: membership.role as SellerRole,
      client
    };
  } catch {
    return { status: "unavailable" };
  }
}

export async function getSellerCatalogWorkspaceOptions(): Promise<
  | { status: "success"; workspaces: { id: string; name: string; role: SellerRole }[]; selectedWorkspaceId: string | null }
  | { status: "error"; message: string }
> {
  if (!isAuthFeatureEnabled()) return { status: "error", message: "As operações do catálogo ainda não estão habilitadas." };
  const client = await createSupabaseServerClient();
  if (!client) return { status: "error", message: "O serviço do catálogo está indisponível." };

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const user = authData.user;
    if (authError || !user || !user.email_confirmed_at) {
      return { status: "error", message: "Entre com uma conta confirmada para continuar." };
    }
    const { data: memberships, error: membershipError } = await client
      .from("workspace_members")
      .select("workspace_id, role")
      .eq("user_id", user.id)
      .eq("status", "active");
    if (membershipError || !memberships) return { status: "error", message: "Não foi possível listar seus workspaces." };
    if (memberships.length === 0) return { status: "error", message: "Nenhum workspace com acesso ativo foi encontrado." };

    const { data: workspaces, error: workspaceError } = await client
      .from("workspaces")
      .select("id, name")
      .in("id", memberships.map((item) => item.workspace_id));
    if (workspaceError || !workspaces) return { status: "error", message: "Não foi possível carregar seus workspaces." };

    const cookieStore = await cookies();
    const cookieWorkspaceId = cookieStore.get(WORKSPACE_COOKIE)?.value ?? cookieStore.get(SELLER_WORKSPACE_COOKIE)?.value ?? null;
    const selectedWorkspaceId = cookieWorkspaceId && memberships.some((item) => item.workspace_id === cookieWorkspaceId)
      ? cookieWorkspaceId
      : memberships.length === 1 ? memberships[0].workspace_id : null;

    return {
      status: "success",
      workspaces: workspaces.map((workspace) => {
        const membership = memberships.find((item) => item.workspace_id === workspace.id)!;
        return { id: workspace.id, name: workspace.name, role: membership.role as SellerRole };
      }),
      selectedWorkspaceId
    };
  } catch {
    return { status: "error", message: "Não foi possível carregar seus workspaces." };
  }
}
