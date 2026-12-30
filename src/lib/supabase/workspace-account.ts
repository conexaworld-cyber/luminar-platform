import "server-only";

import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { hasCurrentLegalAcceptances } from "@/lib/legal/legal-documents";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type WorkspaceShellAccount = {
  displayName: string;
  scopeKey: string;
};

/**
 * Returns a minimal account presentation and server-derived UI scope for the Seller/Affiliate shell.
 * When real Auth is enabled, the server revalidates the user and current legal
 * acknowledgements before rendering any workspace route.
 */
export async function getWorkspaceShellAccount(): Promise<WorkspaceShellAccount | null> {
  if (!isAuthFeatureEnabled()) return null;

  const supabase = await createSupabaseServerClient().catch(() => null);
  if (!supabase) redirect("/login?auth=unavailable");

  const authResult = await supabase.auth.getUser().catch(() => null);
  if (!authResult || authResult.error) redirect("/login?auth=unavailable");

  const user = authResult.data.user;
  if (!user?.email_confirmed_at) {
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // The route still fails closed; the next request must authenticate again.
    }
    redirect("/login?status=session-expired");
  }

  let hasCurrentAcceptances = false;
  try {
    hasCurrentAcceptances = await hasCurrentLegalAcceptances(supabase);
  } catch {
    redirect("/login?auth=unavailable");
  }

  if (!hasCurrentAcceptances) redirect("/legal/review");

  const rawName = user.user_metadata?.full_name;
  const displayName =
    typeof rawName === "string" && rawName.trim().length > 0
      ? rawName.trim().slice(0, 80)
      : user.email?.trim() || "Conta";

  // The scope only keys the client subtree; it is not an authorization token.
  // Never derive it from mutable or non-unique profile names or emails.
  if (typeof user.id !== "string" || !user.id) redirect("/login?auth=unavailable");
  const scopeKey = createHash("sha256").update("luminar:workspace-shell:v1:" + user.id).digest("hex");
  return { displayName, scopeKey };
}
