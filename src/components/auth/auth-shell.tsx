import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./auth-shell.module.css";

type AuthStep = "account" | "email" | "workspace";

type AuthShellProps = {
  activeStep: AuthStep;
  topLinkHref: string;
  topLinkLabel: string;
  eyebrow: string;
  title: string;
  description: string;
  isAuthEnabled?: boolean;
  children: ReactNode;
};

const steps: Array<{ id: AuthStep; number: string; label: string }> = [
  { id: "account", number: "01", label: "Conta" },
  { id: "email", number: "02", label: "E-mail" },
  { id: "workspace", number: "03", label: "Ambiente" }
];

export function AuthShell({
  activeStep,
  topLinkHref,
  topLinkLabel,
  eyebrow,
  title,
  description,
  isAuthEnabled = false,
  children
}: AuthShellProps) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="Luminar, página inicial">
          luminar<span aria-hidden="true">.</span>
        </Link>
        <div className={styles.headerAction}>
          <span>Já conhece a Luminar?</span>
          <Link href={topLinkHref}>{topLinkLabel}</Link>
        </div>
      </header>

      <main className={styles.main}>
        <aside className={styles.storyPanel} aria-label="Sobre a Luminar">
          <div>
            <p className={styles.storyKicker}>INTELIGÊNCIA MULTIMARKETPLACE</p>
            <h2 className={styles.storyTitle}>
              Uma conta.
              <br />
              Dois ambientes.
              <br />
              <span>Mais clareza.</span>
            </h2>
            <p className={styles.storyDescription}>
              Seller para quem vende. Afiliado para quem divulga. Uma experiência conectada para organizar seu próximo passo.
            </p>
          </div>

          <nav className={styles.stepNav} aria-label="Etapas da conta">
            <p className={styles.stepHeading}>SEU CAMINHO NA LUMINAR</p>
            <ol className={styles.stepList}>
              {steps.map((step) => (
                <li
                  key={step.id}
                  className={step.id === activeStep ? styles.stepItemActive : styles.stepItem}
                  aria-current={step.id === activeStep ? "step" : undefined}
                >
                  <span className={styles.stepNumber}>{step.number}</span>
                  <span>{step.label}</span>
                </li>
              ))}
            </ol>
          </nav>

          <div className={styles.hubTags} aria-label="Ambientes Luminar">
            <span>SELLER</span>
            <span>AFILIADO</span>
          </div>
        </aside>

        <section className={styles.contentPanel} aria-labelledby="auth-title">
          <div className={styles.contentInner}>
            <div className={styles.previewNotice}>
              <span className={styles.previewDot} aria-hidden="true" />
              {isAuthEnabled ? "Autenticação Supabase habilitada neste ambiente." : "Prévia interativa — autenticação protegida até a configuração do ambiente."}
            </div>
            <p className={styles.eyebrow}>{eyebrow}</p>
            <h1 className={styles.title} id="auth-title">{title}</h1>
            <p className={styles.description}>{description}</p>
            {children}
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <span>© {new Date().getFullYear()} Luminar. Inteligência para vender e crescer.</span>
        <span>Uma conta, dois ambientes independentes.</span>
      </footer>
    </div>
  );
}
