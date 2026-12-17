import "server-only";

import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { resolveSelectedWorkspaceId } from "@/lib/workspace-selection";
import type { WorkspaceRole, WorkspaceSwitcherOptions } from "@/lib/workspace-types";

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
