"use server";
import { cookies } from "next/headers";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
export const ACTIVE_WORKSPACE_COOKIE = "luminar_workspace";
type WorkspaceOption = { id: string; name: string; role: string };
type WorkspaceResult = { status: "success"; workspaces: WorkspaceOption[]; selectedWorkspaceId: string | null } | { status: "disabled" | "unauthenticated" | "unavailable" };
export async function listAvailableWorkspaces(): Promise<WorkspaceResult> {
  if (!isAuthFeatureEnabled()) return { status: "disabled" };
  const client = await createSupabaseServerClient();
  if (!client) return { status: "unavailable" };
  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const user = authData.user;
    if (authError || !user || !user.email_confirmed_at) return { status: "unauthenticated" };
    const { data: memberships, error: membershipError } = await client.from("workspace_members").select("workspace_id, role").eq("user_id", user.id).eq("status", "active");
    if (membershipError || !memberships) return { status: "unavailable" };
    if (!memberships.length) return { status: "success", workspaces: [], selectedWorkspaceId: null };
    const { data: workspaces, error: workspaceError } = await client.from("workspaces").select("id, name").in("id", memberships.map((m) => m.workspace_id));
    if (workspaceError || !workspaces) return { status: "unavailable" };
    const cookieStore = await cookies();
    const cookieValue = cookieStore.get(ACTIVE_WORKSPACE_COOKIE)?.value ?? null;
    const selectedWorkspaceId = cookieValue && memberships.some((m) => m.workspace_id === cookieValue) ? cookieValue : memberships.length === 1 ? memberships[0].workspace_id : null;
    return { status: "success", workspaces: workspaces.map((workspace) => ({ id: workspace.id, name: workspace.name, role: memberships.find((m) => m.workspace_id === workspace.id)?.role ?? "member" })), selectedWorkspaceId };
  } catch { return { status: "unavailable" }; }
}
export async function selectActiveWorkspace(input: unknown): Promise<{ status: "success"; workspaceId: string } | { status: "error"; message: string }> {
  if (!isAuthFeatureEnabled()) return { status: "error", message: "A seleção de workspace ainda não está habilitada." };
  if (!input || typeof input !== "object" || !("workspaceId" in input) || typeof input.workspaceId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.workspaceId)) return { status: "error", message: "Workspace inválido." };
  const client = await createSupabaseServerClient();
  if (!client) return { status: "error", message: "O serviço de workspace está indisponível." };
  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const user = authData.user;
    if (authError || !user || !user.email_confirmed_at) return { status: "error", message: "Entre com uma conta confirmada." };
    const { data: membership, error } = await client.from("workspace_members").select("workspace_id").eq("workspace_id", input.workspaceId).eq("user_id", user.id).eq("status", "active").maybeSingle();
    if (error || !membership) return { status: "error", message: "Você não tem acesso ativo a esse workspace." };
    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_WORKSPACE_COOKIE, membership.workspace_id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return { status: "success", workspaceId: membership.workspace_id };
  } catch { return { status: "error", message: "Não foi possível alterar o workspace." }; }
}
