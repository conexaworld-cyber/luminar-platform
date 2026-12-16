import { AuthShell } from "@/components/auth/auth-shell";
import { OnboardingForm } from "@/components/auth/auth-preview-forms";

export default function OnboardingPage() {
  return (
    <AuthShell
      activeStep="workspace"
      topLinkHref="/"
      topLinkLabel="Página inicial"
      eyebrow="ETAPA 03 · SEU AMBIENTE"
      title="Por onde você quer começar?"
      description="Escolha o ambiente que faz mais sentido agora. Você pode usar os dois com a mesma conta."
    >
      <OnboardingForm />
    </AuthShell>
  );
}
