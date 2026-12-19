import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import styles from "@/components/auth/auth-shell.module.css";
import {
  getSafeSupabaseAuthEmailLink,
  getSafeSupabaseAuthRecoveryTokenHash
} from "@/lib/supabase/email-links";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type AuthEmailLinkPageProps = {
  searchParams: Promise<{
    confirmation_url?: string | string[];
    token_hash?: string | string[];
    type?: string | string[];
  }>;
};

export default async function AuthEmailLinkPage({ searchParams }: AuthEmailLinkPageProps) {
  const params = await searchParams;
  const rawConfirmationUrl = typeof params.confirmation_url === "string"
    ? params.confirmation_url
    : null;
  const rawTokenHash = typeof params.token_hash === "string" ? params.token_hash : null;
  const rawType = typeof params.type === "string" ? params.type : null;

  const safeLink = rawConfirmationUrl
    ? getSafeSupabaseAuthEmailLink(rawConfirmationUrl)
    : getSafeSupabaseAuthRecoveryTokenHash(rawTokenHash, rawType);

  const isSignup = safeLink?.purpose === "signup";
  const title = safeLink
    ? isSignup ? "Confirme seu endereço de e-mail." : "Continue a recuperação da senha."
    : "Este link não é válido.";
  const description = safeLink
    ? isSignup
      ? "A confirmação só será concluída quando você clicar no botão abaixo."
      : "Por segurança, a recuperação só continuará quando você clicar no botão abaixo."
    : "O endereço recebido não passou pela validação de segurança ou já está incompleto. Solicite uma nova mensagem e tente novamente.";

  return (
    <AuthShell
      activeStep="email"
      topLinkHref="/login"
      topLinkLabel="Voltar ao login"
      eyebrow={safeLink ? isSignup ? "CONFIRMAÇÃO DE CONTA" : "RECUPERAÇÃO DE ACESSO" : "LINK INDISPONÍVEL"}
      title={title}
      description={description}
      isAuthEnabled={isAuthFeatureEnabled()}
    >
      {safeLink ? (
        <div className={styles.form}>
          <div className={styles.confirmationPanel}>
            <strong>{isSignup ? "Sua conta ainda não foi confirmada." : "Sua senha ainda não foi alterada."}</strong>
            <p>
              {isSignup
                ? "Abra o link de confirmação somente quando estiver pronto. Essa etapa evita que verificadores automáticos de e-mail consumam o link antes de você."
                : "A recuperação só será validada depois do envio explícito deste formulário. A abertura automática da mensagem não consome o token."}
            </p>
          </div>
          {safeLink.purpose === "recovery" && safeLink.tokenHash ? (
            <form method="post" action="/auth/confirm" className={styles.form}>
              <input type="hidden" name="token_hash" value={safeLink.tokenHash} />
              <input type="hidden" name="type" value="recovery" />
              <button className={styles.primaryButton} type="submit">
                Continuar para redefinir senha
              </button>
            </form>
          ) : safeLink.href ? (
            <a
              className={styles.primaryButton}
              href={safeLink.href}
              rel="noreferrer noopener"
              referrerPolicy="no-referrer"
            >
              Confirmar meu e-mail
            </a>
          ) : null}
          <div className={styles.formMeta}>
            <span>O link é de uso único.</span>
            <Link className={styles.textLink} href="/login">Voltar ao login</Link>
          </div>
        </div>
      ) : (
        <div className={styles.confirmationPanel}>
          <strong>Nenhuma confirmação foi executada.</strong>
          <p>{description}</p>
          <div className={styles.formMeta}>
            <Link className={styles.textLink} href="/register">Voltar ao cadastro</Link>
            <Link className={styles.textLink} href="/forgot-password">Solicitar recuperação</Link>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
