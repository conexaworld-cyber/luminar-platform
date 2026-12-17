import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PrivacyCenter } from "@/components/privacy/privacy-center";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Privacidade e seus dados — Luminar",
  description: "Consulte e registre solicitações relacionadas aos seus dados pessoais.",
  robots: { index: false, follow: false }
};

export default async function PrivacyCenterPage() {
  const authEnabled = isAuthFeatureEnabled();
  if (!authEnabled) {
    return <PrivacyCenter authEnabled={false} isAuthenticated={false} requests={[]} />;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PrivacyCenter authEnabled requests={[]} isAuthenticated={false} />;

  const { data, error } = await supabase.auth.getUser();
  const user = data.user;
  if (error || !user || !user.email_confirmed_at) {
    return <PrivacyCenter authEnabled isAuthenticated={false} requests={[]} />;
  }

  const { data: requests } = await supabase
    .from("privacy_requests")
    .select("id, request_type, status, requested_at, completed_at, outcome_code")
    .order("requested_at", { ascending: false })
    .limit(20);

  return (
    <PrivacyCenter
      authEnabled
      isAuthenticated
      requests={requests ?? []}
    />
  );
}
