"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import {
  getWorkspaceSwitcherOptions,
  LEGACY_SELLER_WORKSPACE_COOKIE,
  WORKSPACE_COOKIE
} from "@/lib/workspace-access";

const workspaceSelectionSchema = z.object({
  workspaceId: z.string().uuid()
}).strict();

export type WorkspaceSelectionResult =
  | { status: "success"; workspaceId: string }
  | { status: "error"; message: string };

export async function selectActiveWorkspace(input: unknown): Promise<WorkspaceSelectionResult> {
  const parsed = workspaceSelectionSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Workspace inválido." };

  const options = await getWorkspaceSwitcherOptions();
  if (options.status !== "success") return { status: "error", message: options.message };

  const isMember = options.workspaces.some((workspace) => workspace.id === parsed.data.workspaceId);
  if (!isMember) {
    return { status: "error", message: "Você não tem acesso ativo a este workspace." };
  }

  try {
    const cookieStore = await cookies();
    cookieStore.set(WORKSPACE_COOKIE, parsed.data.workspaceId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30
    });
    cookieStore.delete(LEGACY_SELLER_WORKSPACE_COOKIE);
    return { status: "success", workspaceId: parsed.data.workspaceId };
  } catch {
    return { status: "error", message: "Não foi possível salvar a seleção do workspace." };
  }
}
