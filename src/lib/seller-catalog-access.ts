import "server-only";

import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";
import { LEGACY_SELLER_WORKSPACE_COOKIE, WORKSPACE_COOKIE } from "@/lib/workspace-access";

type SellerCatalogClient = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
type SellerRole = "owner" | "admin" | "member" | "analyst";

export type SellerCatalogAccessResult =
  | { status: "ready"; userId: string; workspaceId: string; role: SellerRole; client: SellerCatalogClient }
  | { status: "disabled" | "unavailable" | "unauthenticated" | "legal_required" | "forbidden" | "workspace_required" };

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
    const cookieWorkspaceId = cookieStore.get(WORKSPACE_COOKIE)?.value
      ?? cookieStore.get(LEGACY_SELLER_WORKSPACE_COOKIE)?.value;
    const { data: memberships, error: membershipError } = await client
      .from("workspace_members")
      .select("workspace_id, role")
      .eq("user_id", user.id)
      .eq("status", "active");
    if (membershipError || !memberships) return { status: "unavailable" };

    const validCookieWorkspaceId = cookieWorkspaceId && memberships.some((item) => item.workspace_id === cookieWorkspaceId)
      ? cookieWorkspaceId
      : null;
    const workspaceId = requestedWorkspaceId ?? validCookieWorkspaceId;
    if (!workspaceId && memberships.length > 1) return { status: "workspace_required" };
    const selectedWorkspaceId = workspaceId ?? memberships[0]?.workspace_id;
    if (!selectedWorkspaceId) return { status: "forbidden" };

    const membership = memberships.find((item) => item.workspace_id === selectedWorkspaceId);
    if (!membership || !["owner", "admin", "member", "analyst"].includes(membership.role)) {
      return { status: "forbidden" };
    }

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

