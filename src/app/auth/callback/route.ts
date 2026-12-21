import { NextResponse, type NextRequest } from "next/server";
import { verifyLegalAcceptanceToken } from "@/lib/legal/consent-token";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";
import { recordLegalAcceptancesForUser } from "@/lib/legal/record-acceptances";
import { getSafeInternalPath, isAuthEmailAllowed, isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function redirectTo(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, request.url));
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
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
  const user = data.user;

  if (userError || !user?.email_confirmed_at || !user.email || !isAuthEmailAllowed(user.email)) {
    await supabase.auth.signOut();
    return redirectTo(request, "/email-confirmation?status=expired");
  }

  // Signup must carry a short-lived server-signed intent tied to this exact
  // email and the exact currently published document versions.
  if (nextPath === "/onboarding") {
    const token = requestUrl.searchParams.get("legal_acceptance");
    const secret = process.env.LEGAL_CONSENT_SIGNING_SECRET;
    const verified = token && secret
      ? verifyLegalAcceptanceToken(token, user.email, secret)
      : null;
    const currentDocuments = await getCurrentLegalDocuments(supabase);

    const tokenDocuments = verified?.documents ?? [];
    const documentsMatch = Boolean(
      verified &&
      currentDocuments &&
      currentDocuments.length === tokenDocuments.length &&
      currentDocuments.every((current) =>
        tokenDocuments.some((accepted) =>
          accepted.id === current.id &&
          accepted.document_type === current.document_type &&
          accepted.version === current.version &&
          accepted.content_sha256 === current.content_sha256
        )
      )
    );

    if (!verified || !documentsMatch || !currentDocuments) {
      await supabase.auth.signOut();
      return redirectTo(request, "/email-confirmation?status=legal-updated");
    }

    const recorded = await recordLegalAcceptancesForUser(user.id, currentDocuments, new Date(verified.issued_at * 1000).toISOString());
    if (!recorded) {
      await supabase.auth.signOut();
      return redirectTo(request, "/email-confirmation?status=legal-unavailable");
    }
  }

  return redirectTo(request, nextPath);
}
