import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/auth-preview-forms";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import styles from "@/components/auth/auth-shell.module.css";

type LoginPageProps = {
  searchParams: Promise<{ status?: string; auth?: string }>;
};

function getLoginNotice(status?: string, auth?: string): string | null {
  if (status === "signed-out") return "Você saiu da sua conta neste navegador.";
  if (status === "session-expired") return "Sua sessão expirou. Entre novamente para continuar.";
  if (auth === "unavailable") return "Não foi possível validar sua sessão agora. Tente novamente.";
  if (auth === "signout-failed") return "Não foi possível confirmar o encerramento da sessão. Tente novamente.";
  if (auth === "disabled") return "A autenticação ainda não está habilitada neste ambiente.";
  return null;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const notice = getLoginNotice(params.status, params.auth);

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
      {notice ? <p className={styles.statusMessage} role="status" aria-live="polite">{notice}</p> : null}
      <LoginForm />
    </AuthShell>
  );
}
