import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";

export type SellerCatalogAccessResult =
  | { status: "ready"; userId: string; role: "owner" | "admin" | "member" | "analyst"; admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>> }
  | { status: "disabled" | "unavailable" | "unauthenticated" | "legal_required" | "forbidden" };

export async function getSellerCatalogAccess(workspaceId: string): Promise<SellerCatalogAccessResult> {
  if (!isAuthFeatureEnabled()) return { status: "disabled" };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { status: "unavailable" };

  try {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = authData.user;
    if (authError || !user || !user.email_confirmed_at) return { status: "unauthenticated" };

    const documents = await getCurrentLegalDocuments(supabase);
    if (!documents) return { status: "legal_required" };
    const { data: acceptances, error: acceptanceError } = await supabase
      .from("user_legal_acceptances")
      .select("document_version_id, action_type")
      .eq("user_id", user.id)
      .in("document_version_id", documents.map((document) => document.id));
    if (acceptanceError || !acceptances || !documents.every((document) => {
      const expected = document.document_type === "terms_of_use" ? "accepted_terms" : "acknowledged_privacy";
      return acceptances.some((item) => item.document_version_id === document.id && item.action_type === expected);
    })) return { status: "legal_required" };

    const { data: membership, error: membershipError } = await supabase
      .from("workspace_members")
      .select("role, status")
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError) return { status: "unavailable" };
    if (!membership || membership.status !== "active" ||
      !["owner", "admin", "member", "analyst"].includes(membership.role)) {
      return { status: "forbidden" };
    }

    const admin = createSupabaseAdminClient();
    if (!admin) return { status: "unavailable" };

    return { status: "ready", userId: user.id, role: membership.role, admin };
  } catch {
    return { status: "unavailable" };
  }
}
