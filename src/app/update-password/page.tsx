import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";

export default async function UpdatePasswordPage() {
  if (isAuthFeatureEnabled()) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = supabase ? await supabase.auth.getUser() : { data: { user: null }, error: null };

    if (error || !data.user?.email_confirmed_at) {
      redirect("/forgot-password?status=expired");
    }
  }

  return (
    <AuthShell
      activeStep="account"
      topLinkHref="/login"
      topLinkLabel="Voltar ao login"
      eyebrow="RECUPERAÇÃO DE ACESSO"
      title="Defina uma nova senha."
      description="Escolha uma senha forte para voltar a acessar seus ambientes Luminar."
      isAuthEnabled={isAuthFeatureEnabled()}
    >
      <UpdatePasswordForm />
    </AuthShell>
  );
}
