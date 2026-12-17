import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { buildPersonalDataExport } from "@/lib/privacy/export";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ROW_LIMIT = 1001;
const RECENT_SIGN_IN_WINDOW_MS = 15 * 60 * 1000;

function unavailable() {
  return Response.json(
    { error: "A exportação de dados não está disponível neste ambiente." },
    { status: 503, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET() {
  if (!isAuthFeatureEnabled()) return unavailable();

  const supabase = await createSupabaseServerClient();
  if (!supabase) return unavailable();

  try {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = authData.user;

    if (authError || !user || !user.email_confirmed_at) {
      return Response.json(
        { error: "Entre com uma conta confirmada para exportar seus dados." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const lastSignIn = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) : 0;
    if (!lastSignIn || Date.now() - lastSignIn > RECENT_SIGN_IN_WINDOW_MS) {
      return Response.json(
        { error: "Por segurança, saia da conta e entre novamente antes de baixar seus dados." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const [profileResult, workspacesResult, membershipsResult, acceptancesResult, requestsResult] = await Promise.all([
      supabase.from("profiles")
        .select("id, full_name, starting_hub, created_at, updated_at")
        .eq("id", user.id).maybeSingle(),
      supabase.from("workspaces")
        .select("id, name, workspace_type, created_by, created_at, updated_at")
        .eq("created_by", user.id).limit(ROW_LIMIT),
      supabase.from("workspace_members")
        .select("workspace_id, user_id, role, status, created_at")
        .eq("user_id", user.id).limit(ROW_LIMIT),
      supabase.from("user_legal_acceptances")
        .select("id, action_type, locale, occurred_at, document:legal_document_versions(document_type, version, content_sha256, document_path, published_at)")
        .eq("user_id", user.id).limit(ROW_LIMIT),
      supabase.from("privacy_requests")
        .select("id, request_type, status, requested_at, identity_verified_at, completed_at, outcome_code, created_at, updated_at")
        .eq("subject_user_id", user.id).limit(ROW_LIMIT)
    ]);

    if ([profileResult.error, workspacesResult.error, membershipsResult.error, acceptancesResult.error, requestsResult.error].some(Boolean)) {
      return Response.json(
        { error: "Não foi possível montar sua exportação com segurança. Tente novamente mais tarde." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const bundle = buildPersonalDataExport(
      { userId: user.id, email: user.email ?? null, accountCreatedAt: user.created_at },
      {
        profile: profileResult.data,
        ownedWorkspaces: workspacesResult.data ?? [],
        memberships: membershipsResult.data ?? [],
        legalAcceptances: acceptancesResult.data ?? [],
        privacyRequests: requestsResult.data ?? []
      }
    );

    const date = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify(bundle, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": "attachment; filename=\"luminar-dados-pessoais-" + date + ".json\"",
        "Cache-Control": "private, no-store, max-age=0",
        "Pragma": "no-cache",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer"
      }
    });
  } catch {
    return Response.json(
      { error: "Não foi possível gerar sua exportação agora. Tente novamente." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
