import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getPrivacyAdminPermissions } from "@/lib/privacy/operator-access";

const RECENT_SIGN_IN_WINDOW_MS = 15 * 60 * 1000;

export async function getPrivacyAdminContext() {
  if (!isAuthFeatureEnabled()) {
    return { status: "disabled" as const };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { status: "unavailable" as const };
  }

  try {
    const { data, error } = await supabase.auth.getUser();
    const user = data.user;

    if (error || !user || !user.email_confirmed_at) {
      return { status: "unauthenticated" as const };
    }

    const permissions = getPrivacyAdminPermissions(user.app_metadata);
    if (!permissions.canAccessQueue && !permissions.canAccessRetentionGovernance) {
      return { status: "forbidden" as const };
    }

    const lastSignIn = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) : 0;
    if (!lastSignIn || Date.now() - lastSignIn > RECENT_SIGN_IN_WINDOW_MS) {
      return { status: "reauthenticate" as const };
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return { status: "unavailable" as const };
    }

    return {
      status: "ready" as const,
      userId: user.id,
      permissions,
      admin
    };
  } catch {
    return { status: "unavailable" as const };
  }
}
