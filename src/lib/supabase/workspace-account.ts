import "server-only";

import { redirect } from "next/navigation";
import { hasCurrentLegalAcceptances } from "@/lib/legal/legal-documents";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type WorkspaceShellAccount = {
  displayName: string;
};

/**
 * Returns a minimal display-only account for the Seller/Affiliate shell.
 * When real Auth is enabled, the server revalidates the user and current legal
 * acknowledgements before rendering any workspace route.
 */
export async function getWorkspaceShellAccount(): Promise<WorkspaceShellAccount | null> {
  if (!isAuthFeatureEnabled()) return null;

  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    redirect("/login?auth=unavailable");
  }

  if (!supabase) redirect("/login?auth=unavailable");

  let authResult;
  try {
    authResult = await supabase.auth.getUser();
  } catch {
    redirect("/login?auth=unavailable");
  }

  if (authResult.error) redirect("/login?auth=unavailable");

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

  return { displayName };
}
