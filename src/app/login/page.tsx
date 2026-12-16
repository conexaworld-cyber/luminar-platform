import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/auth-preview-forms";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";

export default function LoginPage() {
  return (
    <AuthShell
      activeStep="account"
      topLinkHref="/register"
      topLinkLabel="Criar conta"
      eyebrow="BEM-VINDO DE VOLTA"
      title="Entre na sua conta."
      description="Acesse seus ambientes Luminar com o mesmo e-mail e senha."
      isAuthEnabled={isAuthFeatureEnabled()}
    >
      <LoginForm />
    </AuthShell>
  );
}
