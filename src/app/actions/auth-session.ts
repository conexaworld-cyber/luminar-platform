"use server";

import { redirect } from "next/navigation";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signOutAccount(): Promise<void> {
  if (!isAuthFeatureEnabled()) {
    redirect("/login?auth=disabled");
  }

  const supabase = await createSupabaseServerClient().catch(() => null);
  if (!supabase) redirect("/login?auth=unavailable");

  let failed = false;
  try {
    // Keep other browser/device sessions active; sign out only this cookie session.
    const { error } = await supabase.auth.signOut({ scope: "local" });
    failed = Boolean(error);
  } catch {
    failed = true;
  }

  redirect(failed ? "/login?auth=signout-failed" : "/login?status=signed-out");
}
