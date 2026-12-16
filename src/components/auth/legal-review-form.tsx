"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { acceptCurrentLegalDocuments } from "@/app/actions/auth";
import { LegalAcknowledgements } from "@/components/auth/legal-acknowledgements";
import styles from "./auth-shell.module.css";

export function LegalReviewForm() {
  const router = useRouter();
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [termsError, setTermsError] = useState("");
  const [privacyError, setPrivacyError] = useState("");
  const [status, setStatus] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextTermsError = termsAccepted ? "" : "Você precisa aceitar os Termos de Uso.";
    const nextPrivacyError = privacyAcknowledged ? "" : "Você precisa reconhecer a Política de Privacidade.";
    setTermsError(nextTermsError);
    setPrivacyError(nextPrivacyError);
    setStatus("");
    if (nextTermsError || nextPrivacyError) return;

    startTransition(() => {
      void acceptCurrentLegalDocuments({ termsAccepted, privacyAcknowledged }).then((result) => {
        setStatus(result.message);
        if (result.redirectTo) router.replace(result.redirectTo);
      }).catch(() => {
        setStatus("Não foi possível registrar sua confirmação. Tente novamente.");
      });
    });
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <LegalAcknowledgements
        termsAccepted={termsAccepted}
        privacyAcknowledged={privacyAcknowledged}
        onTermsChange={(checked) => {
          setTermsAccepted(checked);
          setTermsError("");
          setStatus("");
        }}
        onPrivacyChange={(checked) => {
          setPrivacyAcknowledged(checked);
          setStatus("");
          setPrivacyError("");
        }}
        disabled={isPending}
        termsError={termsError}
        privacyError={privacyError}
      />
      <button className={styles.primaryButton} type="submit" disabled={isPending}>
        {isPending ? "Registrando..." : "Confirmar documentos"}
      </button>
      {status ? <p className={styles.statusMessage} role="status" aria-live="polite">{status}</p> : null}
    </form>
  );
}
