import "server-only";

import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { resolveSelectedWorkspaceId } from "@/lib/workspace-selection";
import type { WorkspaceRole, WorkspaceSwitcherOptions } from "@/lib/workspace-types";
import type { HubId } from "@/lib/marketplaces";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";

export const WORKSPACE_COOKIE = "luminar_workspace";
export const LEGACY_SELLER_WORKSPACE_COOKIE = "luminar_seller_workspace";

export type WorkspaceSwitcherOptionsResult =
  | ({ status: "success" } & WorkspaceSwitcherOptions)
  | { status: "error"; message: string };

export async function getWorkspaceSwitcherOptions(): Promise<WorkspaceSwitcherOptionsResult> {
  if (!isAuthFeatureEnabled()) {
    return { status: "error", message: "A seleção de workspace será habilitada com a autenticação." };
  }

  const client = await createSupabaseServerClient();
  if (!client) return { status: "error", message: "O serviço de identidade está indisponível." };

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

    if (membershipError || !memberships) {
      return { status: "error", message: "Não foi possível listar seus workspaces." };
    }
    if (memberships.length === 0) {
      return { status: "error", message: "Nenhum workspace com acesso ativo foi encontrado." };
    }

    const { data: workspaces, error: workspaceError } = await client
      .from("workspaces")
      .select("id, name")
      .in("id", memberships.map((item) => item.workspace_id));

    if (workspaceError || !workspaces) {
      return { status: "error", message: "Não foi possível carregar seus workspaces." };
    }

    const cookieStore = await cookies();
    const preferredWorkspaceId = cookieStore.get(WORKSPACE_COOKIE)?.value
      ?? cookieStore.get(LEGACY_SELLER_WORKSPACE_COOKIE)?.value
      ?? null;
    const selectedWorkspaceId = resolveSelectedWorkspaceId(memberships, preferredWorkspaceId);

    return {
      status: "success",
      workspaces: workspaces.map((workspace) => {
        const membership = memberships.find((item) => item.workspace_id === workspace.id);
        return {
          id: workspace.id,
          name: workspace.name,
          role: membership?.role as WorkspaceRole
        };
      }),
      selectedWorkspaceId
    };
  } catch {
    return { status: "error", message: "Não foi possível carregar seus workspaces." };
  }
}


type WorkspaceSupabaseClient = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

export type WorkspaceHubAccessResult =
  | { status: "ready"; userId: string; workspaceId: string; role: WorkspaceRole; hub: HubId; client: WorkspaceSupabaseClient }
  | { status: "disabled" | "unavailable" | "unauthenticated" | "forbidden" | "workspace_required" | "legal_required" | "entitlement_required" };

export async function getWorkspaceHubContext(): Promise<
  | { status: "ready"; userId: string; workspaceId: string; role: WorkspaceRole; client: WorkspaceSupabaseClient }
  | { status: "disabled" | "unavailable" | "unauthenticated" | "forbidden" | "workspace_required" }
> {
  if (!isAuthFeatureEnabled()) return { status: "disabled" };

  const client = await createSupabaseServerClient();
  if (!client) return { status: "unavailable" };

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const user = authData.user;
    if (authError || !user || !user.email_confirmed_at || user.is_anonymous) {
      return { status: "unauthenticated" };
    }

    const { data: memberships, error: membershipError } = await client
      .from("workspace_members")
      .select("workspace_id, role")
      .eq("user_id", user.id)
      .eq("status", "active");

    if (membershipError || !memberships) return { status: "unavailable" };
    if (memberships.length === 0) return { status: "forbidden" };

    const cookieStore = await cookies();
    const preferredWorkspaceId = cookieStore.get(WORKSPACE_COOKIE)?.value
      ?? cookieStore.get(LEGACY_SELLER_WORKSPACE_COOKIE)?.value
      ?? null;
    const workspaceId = resolveSelectedWorkspaceId(memberships, preferredWorkspaceId);
    if (!workspaceId) return { status: "workspace_required" };

    const membership = memberships.find((item) => item.workspace_id === workspaceId);
    if (!membership || !["owner", "admin", "member", "analyst"].includes(membership.role)) {
      return { status: "forbidden" };
    }

    return {
      status: "ready",
      userId: user.id,
      workspaceId,
      role: membership.role as WorkspaceRole,
      client
    };
  } catch {
    return { status: "unavailable" };
  }
}

export async function hasWorkspaceHubEntitlement(
  client: WorkspaceSupabaseClient,
  workspaceId: string,
  hub: HubId
): Promise<boolean | null> {
  try {
    const { data, error } = await client.rpc("has_active_hub_entitlement", {
      p_workspace_id: workspaceId,
      p_hub_id: hub
    });
    if (error || typeof data !== "boolean") return null;
    return data;
  } catch {
    return null;
  }
}

export async function getWorkspaceHubAccess(hub: HubId): Promise<WorkspaceHubAccessResult> {
  const context = await getWorkspaceHubContext();
  if (context.status !== "ready") return context;

  const documents = await getCurrentLegalDocuments(context.client);
  if (!documents) return { status: "legal_required" };

  const { data: acceptances, error: acceptanceError } = await context.client
    .from("user_legal_acceptances")
    .select("document_version_id, action_type")
    .eq("user_id", context.userId)
    .in("document_version_id", documents.map((document) => document.id));

  if (acceptanceError || !acceptances || !documents.every((document) => {
    const expected = document.document_type === "terms_of_use" ? "accepted_terms" : "acknowledged_privacy";
    return acceptances.some((item) => item.document_version_id === document.id && item.action_type === expected);
  })) {
    return { status: "legal_required" };
  }

  const hasEntitlement = await hasWorkspaceHubEntitlement(context.client, context.workspaceId, hub);
  if (hasEntitlement === null) return { status: "unavailable" };
  if (!hasEntitlement) return { status: "entitlement_required" };

  return { ...context, status: "ready", hub };
}
