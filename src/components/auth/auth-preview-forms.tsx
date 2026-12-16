"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import styles from "./auth-shell.module.css";

type FieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "email";
  autoComplete: string;
  placeholder?: string;
  hint?: string;
  error?: string;
};

function TextField({
  id,
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  placeholder,
  hint,
  error
}: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className={styles.field}>
      <label className={styles.fieldLabel} htmlFor={id}>{label}</label>
      <input
        className={styles.input}
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required
        aria-invalid={Boolean(error)}
        aria-describedby={errorId ?? hintId}
      />
      {error ? <p className={styles.fieldError} id={errorId} role="alert">{error}</p> : null}
      {!error && hint ? <p className={styles.fieldHint} id={hintId}>{hint}</p> : null}
    </div>
  );
}

type PasswordFieldProps = Omit<FieldProps, "type">;

function PasswordField(props: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);
  const errorId = props.error ? `${props.id}-error` : undefined;
  const hintId = props.hint ? `${props.id}-hint` : undefined;

  return (
    <div className={styles.field}>
      <label className={styles.fieldLabel} htmlFor={props.id}>{props.label}</label>
      <div className={styles.passwordWrap}>
        <input
          className={styles.passwordInput}
          id={props.id}
          name={props.id}
          type={isVisible ? "text" : "password"}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          autoComplete={props.autoComplete}
          placeholder={props.placeholder}
          required
          aria-invalid={Boolean(props.error)}
          aria-describedby={errorId ?? hintId}
        />
        <button
          className={styles.passwordToggle}
          type="button"
          aria-label={isVisible ? "Ocultar senha" : "Mostrar senha"}
          onClick={() => setIsVisible((current) => !current)}
        >
          {isVisible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
      {props.error ? <p className={styles.fieldError} id={errorId} role="alert">{props.error}</p> : null}
      {!props.error && props.hint ? <p className={styles.fieldHint} id={hintId}>{props.hint}</p> : null}
    </div>
  );
}

function StatusMessage({ children }: { children: string }) {
  return <p className={styles.statusMessage} role="status" aria-live="polite" aria-atomic="true">{children}</p>;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

type RegisterErrors = Partial<Record<"name" | "email" | "password" | "confirmPassword" | "terms", string>>;

export function RegisterForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [status, setStatus] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: RegisterErrors = {};

    if (!name.trim()) nextErrors.name = "Informe seu nome.";
    if (!isValidEmail(email)) nextErrors.email = "Informe um e-mail válido.";
    if (password.length < 8) nextErrors.password = "A senha precisa ter pelo menos 8 caracteres.";
    if (confirmPassword !== password || !confirmPassword) nextErrors.confirmPassword = "As senhas não coincidem.";
    if (!acceptedTerms) nextErrors.terms = "Você precisa aceitar os termos para continuar.";

    setErrors(nextErrors);
    setStatus("");

    if (Object.keys(nextErrors).length === 0) {
      setStatus("Prévia validada. Nenhuma conta foi criada e nenhum e-mail foi enviado.");
    }
  }

  function updateField(field: "name" | "email" | "password" | "confirmPassword", value: string) {
    const setters = {
      name: setName,
      email: setEmail,
      password: setPassword,
      confirmPassword: setConfirmPassword
    };
    setters[field](value);
    setErrors((current) => ({ ...current, [field]: undefined }));
    setStatus("");
  }

  return (
    <>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <TextField
          id="name"
          label="Nome"
          value={name}
          onChange={(value) => updateField("name", value)}
          autoComplete="name"
          placeholder="Como podemos chamar você?"
          error={errors.name}
        />
        <TextField
          id="email"
          label="E-mail"
          value={email}
          onChange={(value) => updateField("email", value)}
          autoComplete="email"
          type="email"
          placeholder="voce@exemplo.com"
          error={errors.email}
        />
        <PasswordField
          id="password"
          label="Senha"
          value={password}
          onChange={(value) => updateField("password", value)}
          autoComplete="new-password"
          hint="Use pelo menos 8 caracteres."
          error={errors.password}
        />
        <PasswordField
          id="confirmPassword"
          label="Confirme sua senha"
          value={confirmPassword}
          onChange={(value) => updateField("confirmPassword", value)}
          autoComplete="new-password"
          error={errors.confirmPassword}
        />
        <div className={styles.field}>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(event) => {
                setAcceptedTerms(event.target.checked);
                setErrors((current) => ({ ...current, terms: undefined }));
                setStatus("");
              }}
              aria-invalid={Boolean(errors.terms)}
              aria-describedby={errors.terms ? "terms-error" : undefined}
            />
            <span>Li e aceito os Termos de Uso e a Política de Privacidade.</span>
          </label>
          {errors.terms ? <p className={styles.fieldError} id="terms-error" role="alert">{errors.terms}</p> : null}
        </div>
        <button className={styles.primaryButton} type="submit">Criar conta</button>
        {status ? <StatusMessage>{status}</StatusMessage> : null}
      </form>
      <p className={styles.formFootnote}>
        Ao criar sua conta, você poderá acessar os dois ambientes. As assinaturas e permissões continuam independentes.
      </p>
      <div className={styles.formMeta}>
        <span>Já tem uma conta?</span>
        <Link className={styles.textLink} href="/login">Entrar</Link>
      </div>
      <div className={styles.formMeta}>
        <span>Próxima etapa do fluxo</span>
        <Link className={styles.textLink} href="/email-confirmation">Ver confirmação de e-mail</Link>
      </div>
    </>
  );
}

type LoginErrors = Partial<Record<"email" | "password", string>>;

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<LoginErrors>({});
  const [status, setStatus] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: LoginErrors = {};
    if (!isValidEmail(email)) nextErrors.email = "Informe um e-mail válido.";
    if (!password) nextErrors.password = "Informe sua senha.";
    setErrors(nextErrors);
    setStatus(nextErrors.email || nextErrors.password ? "" : "Prévia validada. Nenhuma sessão foi iniciada; o login ainda não está conectado.");
  }

  return (
    <>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <TextField
          id="email"
          label="E-mail"
          value={email}
          onChange={(value) => {
            setEmail(value);
            setErrors((current) => ({ ...current, email: undefined }));
            setStatus("");
          }}
          autoComplete="email"
          type="email"
          placeholder="voce@exemplo.com"
          error={errors.email}
        />
        <PasswordField
          id="password"
          label="Senha"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setErrors((current) => ({ ...current, password: undefined }));
            setStatus("");
          }}
          autoComplete="current-password"
          error={errors.password}
        />
        <div className={styles.formMeta}>
          <span>Acesse sua conta Luminar</span>
          <Link className={styles.textLink} href="/forgot-password">Esqueceu sua senha?</Link>
        </div>
        <button className={styles.primaryButton} type="submit">Entrar</button>
        {status ? <StatusMessage>{status}</StatusMessage> : null}
      </form>
      <div className={styles.formMeta}>
        <span>Ainda não tem uma conta?</span>
        <Link className={styles.textLink} href="/register">Criar conta</Link>
      </div>
    </>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidEmail(email)) {
      setError("Informe um e-mail válido.");
      setStatus("");
      return;
    }

    setError("");
    setStatus("Prévia: nenhum e-mail foi enviado. Quando conectado, enviaremos instruções sem revelar se o endereço está cadastrado.");
  }

  return (
    <>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <TextField
          id="email"
          label="E-mail"
          value={email}
          onChange={(value) => {
            setEmail(value);
            setError("");
            setStatus("");
          }}
          autoComplete="email"
          type="email"
          placeholder="voce@exemplo.com"
          error={error}
        />
        <button className={styles.primaryButton} type="submit">Enviar instruções</button>
        {status ? <StatusMessage>{status}</StatusMessage> : null}
      </form>
      <div className={styles.formMeta}>
        <Link className={styles.textLink} href="/login">Voltar ao login</Link>
        <Link className={styles.textLink} href="/register">Criar conta</Link>
      </div>
    </>
  );
}

type HubChoice = "seller" | "affiliate" | "both";
const hubChoices: Array<{ value: HubChoice; label: string; description: string }> = [
  { value: "seller", label: "Luminar Seller", description: "Para encontrar produtos e tomar decisões melhores para sua operação de vendas." },
  { value: "affiliate", label: "Luminar Afiliado", description: "Para descobrir oportunidades e organizar sua divulgação de produtos." },
  { value: "both", label: "Quero usar os dois ambientes", description: "Uma conta, com Seller e Afiliado separados em recursos e assinaturas." }
];

export function OnboardingForm() {
  const [choice, setChoice] = useState<HubChoice | "">("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice) {
      setError("Escolha por onde deseja começar.");
      setStatus("");
      return;
    }

    const selected = hubChoices.find((item) => item.value === choice);
    const selectedLabel = selected?.value === "both" ? "Seller e Afiliado" : selected?.label ?? "seu ambiente";
    setError("");
    setStatus(`Prévia concluída: ${selectedLabel}. Essa escolha não ativa nenhuma assinatura; nenhuma assinatura foi ativada.`);
  }

  return (
    <>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <fieldset className={styles.choiceGroup}>
          <legend className={styles.choiceLegend}>Escolha uma opção</legend>
          {hubChoices.map((item) => (
            <label
              className={choice === item.value ? `${styles.choiceCard} ${styles.choiceCardSelected}` : styles.choiceCard}
              key={item.value}
            >
              <input
                className={styles.visuallyHidden}
                type="radio"
                name="startingHub"
                value={item.value}
                checked={choice === item.value}
                onChange={() => {
                  setChoice(item.value);
                  setError("");
                  setStatus("");
                }}
              />
              <span className={styles.radioMark} aria-hidden="true" />
              <span>
                <span className={styles.choiceText}>{item.label}</span>
                <span className={styles.choiceDescription}>{item.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {error ? <p className={styles.fieldError} role="alert">{error}</p> : null}
        <button className={styles.primaryButton} type="submit">Continuar</button>
        {status ? <StatusMessage>{status}</StatusMessage> : null}
      </form>
      <p className={styles.formFootnote}>
        Você pode ativar o outro ambiente depois. Cada hub terá seu próprio plano, acesso e consumo.
      </p>
      <div className={styles.formMeta}>
        <Link className={styles.textLink} href="/email-confirmation">Voltar à confirmação de e-mail</Link>
        <Link className={styles.textLink} href="/">Página inicial</Link>
      </div>
    </>
  );
}
