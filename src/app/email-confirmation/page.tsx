import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import styles from "@/components/auth/auth-shell.module.css";

type EmailConfirmationPageProps = {
  searchParams: Promise<{ requested?: string; status?: string }>;
};

export default async function EmailConfirmationPage({ searchParams }: EmailConfirmationPageProps) {
  const params = await searchParams;
  const authEnabled = isAuthFeatureEnabled();
  const requestWasMade = authEnabled && params.requested === "1";
  const linkExpired = params.status === "expired";
  const legalUpdated = params.status === "legal-updated";
  const legalUnavailable = params.status === "legal-unavailable";

  const title = legalUpdated
    ? "Os documentos foram atualizados."
    : legalUnavailable
      ? "Não foi possível registrar as confirmações."
      : linkExpired
        ? "Este link não está mais válido"
        : requestWasMade
          ? "Confira sua caixa de entrada"
          : "Prévia da etapa de confirmação";

  const message = legalUpdated
    ? "As versões legais mudaram desde o início do cadastro. Volte ao cadastro e revise os documentos atuais antes de solicitar um novo link."
    : legalUnavailable
      ? "A confirmação do e-mail foi recebida, mas não conseguimos registrar as versões legais. Não foi criado nenhum ambiente. Tente novamente."
      : linkExpired
        ? "O link pode ter expirado ou já ter sido usado. Volte ao cadastro ou solicite novas instruções."
        : requestWasMade
          ? "Se o cadastro foi aceito, enviamos as instruções de confirmação para o endereço informado. Confira também a pasta de spam."
          : "Quando a autenticação estiver habilitada, esta etapa confirmará seu e-mail antes da criação do ambiente.";

  return (
    <AuthShell
      activeStep="email"
      topLinkHref="/login"
      topLinkLabel="Entrar"
      eyebrow="ETAPA 02 · CONFIRMAÇÃO"
      title="Confirme seu endereço de e-mail."
      description="A confirmação ajuda a proteger sua conta e garante que você consiga recuperar seu acesso."
      isAuthEnabled={authEnabled}
    >
      <div className={styles.confirmationPanel}>
        <strong>{title}</strong>
        <p>{message}</p>
        {!authEnabled ? (
          <p><strong>Nenhum e-mail foi enviado nesta versão.</strong> Esta tela permanece em modo de prévia.</p>
        ) : null}
      </div>
      <div className={styles.formMeta}>
        <Link className={styles.textLink} href="/register">Voltar ao cadastro</Link>
        <Link className={styles.textLink} href="/login">Ir para o login</Link>
        {!authEnabled ? (
          <Link className={styles.textLink} href="/onboarding">Ver prévia do onboarding</Link>
        ) : null}
      </div>
    </AuthShell>
  );
}
