import type { Metadata } from "next";
import { PrivacyAdminConsole } from "@/components/privacy/privacy-admin-console";
import { getPrivacyAdminContext } from "@/lib/privacy/server-access";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Análise de privacidade — Luminar",
  robots: { index: false, follow: false }
};

export default async function PrivacyAdminPage() {
  const context = await getPrivacyAdminContext();

  if (context.status !== "ready") {
    return <PrivacyAdminConsole access={context.status} requests={[]} events={[]} />;
  }
  if (!context.permissions.canAccessQueue) {
    return <PrivacyAdminConsole access="forbidden" requests={[]} events={[]} />;
  }

  const { data: requests, error: requestError } = await context.admin
    .from("privacy_requests")
    .select("id, subject_user_id, request_type, status, requested_at, identity_verified_at, completed_at, outcome_code")
    .order("requested_at", { ascending: false })
    .limit(100);

  const requestIds = (requests ?? []).map((request) => request.id);
  const eventsResult = requestIds.length > 0
    ? await context.admin
        .from("privacy_request_events")
        .select("id, privacy_request_id, actor_user_id, actor_role, event_type, status_before, status_after, decision_code, legal_basis_reference, retention_period_days, created_at")
        .in("privacy_request_id", requestIds)
        .order("created_at", { ascending: true })
        .limit(1000)
    : { data: [], error: null };

  if (requestError || eventsResult.error) {
    return <PrivacyAdminConsole access="unavailable" requests={[]} events={[]} />;
  }

  return (
    <PrivacyAdminConsole
      access="ready"
      permissions={context.permissions}
      requests={requests ?? []}
      events={eventsResult.data ?? []}
    />
  );
}
