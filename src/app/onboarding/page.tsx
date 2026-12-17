import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { OnboardingForm } from "@/components/auth/auth-preview-forms";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const authEnabled = isAuthFeatureEnabled();

  if (authEnabled) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) redirect("/login");

    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user?.email_confirmed_at) {
      redirect("/login");
    }
  }

  return (
    <AuthShell
      activeStep="workspace"
      topLinkHref="/"
      topLinkLabel="Página inicial"
      eyebrow="ETAPA 03 · SEU AMBIENTE"
      title="Por onde você quer começar?"
      description="Escolha o ambiente que faz mais sentido agora. Você pode usar os dois com a mesma conta."
      isAuthEnabled={authEnabled}
    >
      <OnboardingForm />
    </AuthShell>
  );
}
