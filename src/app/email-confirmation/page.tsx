import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import styles from "@/components/auth/auth-shell.module.css";

export default function EmailConfirmationPage() {
  return (
    <AuthShell
      activeStep="email"
      topLinkHref="/login"
      topLinkLabel="Entrar"
      eyebrow="ETAPA 02 · CONFIRMAÇÃO"
      title="Confirme seu endereço de e-mail."
      description="A confirmação ajuda a proteger sua conta e garante que você consiga recuperar seu acesso."
    >
      <div className={styles.confirmationPanel}>
        <strong>Prévia da etapa de confirmação</strong>
        Depois que o cadastro estiver conectado, enviaremos um link para o endereço informado. Abra a mensagem para confirmar sua conta e seguir para a escolha do ambiente.
        <p><strong>Nenhum e-mail foi enviado nesta versão.</strong> Esta tela é apenas uma prévia visual do fluxo.</p>
      </div>
      <div className={styles.formMeta}>
        <Link className={styles.textLink} href="/register">Voltar ao cadastro</Link>
        <Link className={styles.textLink} href="/onboarding">Ver prévia do onboarding</Link>
      </div>
    </AuthShell>
  );
}
