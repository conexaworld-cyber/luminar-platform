import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/auth-preview-forms";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      activeStep="account"
      topLinkHref="/login"
      topLinkLabel="Voltar ao login"
      eyebrow="RECUPERE SEU ACESSO"
      title="Vamos ajudar você a entrar."
      description="Informe o e-mail associado à sua conta. A resposta não revela se um endereço está cadastrado."
      isAuthEnabled={isAuthFeatureEnabled()}
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
