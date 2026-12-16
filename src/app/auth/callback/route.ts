import { NextResponse, type NextRequest } from "next/server";
import { getSafeInternalPath, isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function redirectTo(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.url));
}

export async function GET(request: NextRequest) {
  if (!isAuthFeatureEnabled()) {
    return redirectTo(request, "/login?auth=disabled");
  }

  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextPath = getSafeInternalPath(requestUrl.searchParams.get("next"));

  if (!code) {
    return redirectTo(request, "/email-confirmation?status=expired");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return redirectTo(request, "/login?auth=unavailable");

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return redirectTo(request, "/email-confirmation?status=expired");
  }

  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user?.email_confirmed_at) {
    await supabase.auth.signOut();
    return redirectTo(request, "/email-confirmation?status=expired");
  }

  return redirectTo(request, nextPath);
}
