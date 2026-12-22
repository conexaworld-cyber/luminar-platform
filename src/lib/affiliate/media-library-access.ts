import "server-only";
import { cookies } from "next/headers";
import { getSupabasePublicConfig, isMediaLibraryLocalEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createPrivateMediaLibrary } from "./media-private-storage";
import { libraryAssetId } from "./media-library-page";

// A cookie selects a workspace, never authorizes it. The actual JWT and current
// account membership are checked here; the private DB RPC repeats all checks.
export async function resolveMediaLibrary() {
  if (!isMediaLibraryLocalEnabled()) return { status: "closed" } as const;
  try {
    const config = getSupabasePublicConfig();
    const serviceCredential = process.env.SUPABASE_SECRET_KEY;
    const client = await createSupabaseServerClient();
    if (!config || !serviceCredential || !client) return { status: "unavailable" } as const;
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    const token = sessionData.session?.access_token;
    if (sessionError || !token) return { status: "denied" } as const;
    const { data, error } = await client.auth.getUser(token);
    const user = data.user;
    if (error || !user || !user.email_confirmed_at || user.is_anonymous ||
        user.id !== sessionData.session?.user.id) return { status: "denied" } as const;
    const jar = await cookies();
    const selected = jar.get("luminar_affiliate_workspace")?.value ?? jar.get("luminar_workspace")?.value;
    const { data: memberships, error: membershipError } = await client.from("workspace_members")
      .select("workspace_id, role").eq("user_id", user.id).eq("status", "active");
    if (membershipError || !memberships) return { status: "unavailable" } as const;
    if (!selected && memberships.length !== 1) return { status: "denied" } as const;
    const workspace = libraryAssetId.safeParse(selected ?? memberships[0]?.workspace_id);
    if (!workspace.success || !memberships.some(m => m.workspace_id === workspace.data && ["owner", "admin", "member"].includes(m.role))) {
      return { status: "denied" } as const;
    }
    const library = createPrivateMediaLibrary({ projectUrl: config.url, publishableKey: config.publishableKey, accessToken: token, serviceCredential });
    return { status: "ready", library, workspaceId: workspace.data } as const;
  } catch {
    return { status: "unavailable" } as const;
  }
}
