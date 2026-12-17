"use client";

import Link from "next/link";
import styles from "./auth-shell.module.css";

type LegalAcknowledgementsProps = {
  termsAccepted: boolean;
  privacyAcknowledged: boolean;
  onTermsChange: (checked: boolean) => void;
  onPrivacyChange: (checked: boolean) => void;
  disabled?: boolean;
  termsError?: string;
  privacyError?: string;
};

export function LegalAcknowledgements({
  termsAccepted,
  privacyAcknowledged,
  onTermsChange,
  onPrivacyChange,
  disabled = false,
  termsError,
  privacyError
}: LegalAcknowledgementsProps) {
  return (
    <div className={styles.field}>
      <div>
        <label className={styles.checkboxRow} htmlFor="terms-accepted">
          <input
            id="terms-accepted"
            name="termsAccepted"
            type="checkbox"
            checked={termsAccepted}
            disabled={disabled}
            onChange={(event) => onTermsChange(event.target.checked)}
            aria-invalid={Boolean(termsError)}
            aria-describedby={termsError ? "terms-error" : undefined}
          />
          <span>Li e aceito os Termos de Uso.</span>
        </label>
        <p className={styles.fieldHint}>
          <Link className={styles.textLink} href="/legal/terms">Consultar Termos de Uso</Link>
        </p>
        {termsError ? <p className={styles.fieldError} id="terms-error" role="alert">{termsError}</p> : null}
      </div>
      <div>
        <label className={styles.checkboxRow} htmlFor="privacy-acknowledged">
          <input
            id="privacy-acknowledged"
            name="privacyAcknowledged"
            type="checkbox"
            checked={privacyAcknowledged}
            disabled={disabled}
            onChange={(event) => onPrivacyChange(event.target.checked)}
            aria-invalid={Boolean(privacyError)}
            aria-describedby={privacyError ? "privacy-error" : undefined}
          />
          <span>Li a Política de Privacidade e estou ciente sobre o tratamento de dados descrito.</span>
        </label>
        <p className={styles.fieldHint}>
          <Link className={styles.textLink} href="/legal/privacy">Consultar Política de Privacidade</Link>
        </p>
        {privacyError ? <p className={styles.fieldError} id="privacy-error" role="alert">{privacyError}</p> : null}
      </div>
    </div>
  );
}
