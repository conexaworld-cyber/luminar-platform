import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";

type SellerCatalogClient = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

export type SellerCatalogAccessResult =
  | { status: "ready"; userId: string; workspaceId: string; role: "owner" | "admin" | "member" | "analyst"; client: SellerCatalogClient }
  | { status: "disabled" | "unavailable" | "unauthenticated" | "legal_required" | "forbidden" };

export async function getSellerCatalogAccess(): Promise<SellerCatalogAccessResult> {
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

    const { data: memberships, error: membershipError } = await client
      .from("workspace_members")
      .select("workspace_id, role, status")
      .eq("user_id", user.id)
      .eq("status", "active");

    if (membershipError) return { status: "unavailable" };
    // Until workspace selection is implemented, do not choose an arbitrary tenant.
    if (!memberships || memberships.length !== 1 ||
      !["owner", "admin", "member", "analyst"].includes(memberships[0].role)) {
      return { status: "forbidden" };
    }

    return {
      status: "ready",
      userId: user.id,
      workspaceId: memberships[0].workspace_id,
      role: memberships[0].role as "owner" | "admin" | "member" | "analyst",
      client
    };
  } catch {
    return { status: "unavailable" };
  }
}
