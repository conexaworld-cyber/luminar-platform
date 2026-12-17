"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { updateAccountPassword } from "@/app/actions/auth";
import { Eye, EyeOff } from "lucide-react";
import styles from "./auth-shell.module.css";

export function UpdatePasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");

    startTransition(() => {
      void updateAccountPassword({ password, confirmPassword }).then((result) => {
        setStatus(result.message);
        if (result.redirectTo) router.replace(result.redirectTo);
      });
    });
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <label className={styles.fieldLabel} htmlFor="new-password">Nova senha</label>
      <PasswordInput
        id="new-password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
      />

      <label className={styles.fieldLabel} htmlFor="confirm-new-password">Confirme a nova senha</label>
      <PasswordInput
        id="confirm-new-password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        autoComplete="new-password"
      />

      <button className={styles.primaryButton} type="submit" disabled={isPending}>
        {isPending ? "Atualizando..." : "Atualizar senha"}
      </button>

      {status ? (
        <p className={styles.statusMessage} role="status" aria-live="polite">{status}</p>
      ) : null}
    </form>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.passwordWrap}>
      <input
        id={id}
        className={styles.passwordInput}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        minLength={8}
        required
      />
      <button
        className={styles.passwordToggle}
        type="button"
        aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      </button>
    </div>
  );
}
