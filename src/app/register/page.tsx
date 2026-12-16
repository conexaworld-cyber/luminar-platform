import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/auth-preview-forms";

export default function RegisterPage() {
  return (
    <AuthShell
      activeStep="account"
      topLinkHref="/login"
      topLinkLabel="Entrar"
      eyebrow="COMECE POR AQUI"
      title="Crie sua conta na Luminar."
      description="Uma única conta para acessar os ambientes Seller e Afiliado, no seu ritmo."
    >
      <RegisterForm />
    </AuthShell>
  );
}
