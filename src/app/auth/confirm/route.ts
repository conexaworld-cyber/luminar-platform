import { NextResponse, type NextRequest } from "next/server";
import { getSafeSupabaseAuthRecoveryTokenHash, } from "@/lib/supabase/email-links";
import { isAuthEmailAllowed, isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function redirectTo(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, request.url), 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

function forbidden() {
  return new NextResponse("Forbidden", {
    status: 403,
    headers: {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer"
    }
  });
}

export async function POST(request: NextRequest) {
  // The confirmation form is same-origin and POST-only. Mail scanners that
  // prefetch the interstitial GET cannot consume a one-time recovery token.
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return forbidden();
  }

  if (!isAuthFeatureEnabled()) {
    return redirectTo(request, "/login?auth=disabled");
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return redirectTo(request, "/forgot-password?status=invalid-link");
  }

  const tokenHashValue = formData.get("token_hash");
  const typeValue = formData.get("type");
  const safeLink = getSafeSupabaseAuthRecoveryTokenHash(
    typeof tokenHashValue === "string" ? tokenHashValue : null,
    typeof typeValue === "string" ? typeValue : null
  );

  if (!safeLink?.tokenHash) {
    return redirectTo(request, "/forgot-password?status=invalid-link");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return redirectTo(request, "/login?auth=unavailable");

  const { data, error } = await supabase.auth.verifyOtp({
    token_hash: safeLink.tokenHash,
    type: "recovery"
  });

  if (error || !data.session || !data.user?.email_confirmed_at || !isAuthEmailAllowed(data.user.email)) {
    if (data.session) await supabase.auth.signOut();
    return redirectTo(request, "/forgot-password?status=expired");
  }

  return redirectTo(request, "/update-password");
}
