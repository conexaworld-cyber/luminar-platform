"use client";

import Link from "next/link";

import { useState, useTransition, type FormEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { loginAccount } from "@/app/actions/auth";
import { loginLeadMarkup } from "./loginLead-markup";
import { loginAsideMarkup } from "./loginAside-markup";
import { loginTermsMarkup } from "./loginTerms-markup";
import "./login.css";

const slides = [
  ["Escolha, combine e integre.", "Reúna seus marketplaces em um só painel."],
  ["Crie conteúdo que vende.", "Imagens e vídeos para divulgar seus produtos."],
  ["Acompanhe cada resultado.", "Pedidos, comissões e links no mesmo lugar."]
];

export function OfficialLogin({ notice }: { notice: string | null }) {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    setStatus("");
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email) || !password) {
      setError("Informe um e-mail e uma senha válidos.");
      return;
    }
    startTransition(async () => {
      try {
        const result = await loginAccount({ email, password });
        if (result.status === "error") setError(result.message);
        else setStatus(result.message);
        if (result.status === "success" && result.redirectTo) router.push(result.redirectTo);
      } catch {
        setError("Não foi possível entrar agora. Tente novamente.");
      }
    });
  }
  function changeSlide(event: MouseEvent<HTMLElement>) {
    const selected = (event.target as Element).closest("button");
    const dots = Array.from(event.currentTarget.querySelectorAll("#dots button"));
    const i = selected ? dots.indexOf(selected) : -1;
    if (i < 0 || !slides[i]) return;
    const title = event.currentTarget.querySelector("#st");
    const detail = event.currentTarget.querySelector("#sp");
    if (title) title.textContent = slides[i][0];
    if (detail) detail.textContent = slides[i][1];
    dots.forEach((dot, index) => index === i ? dot.setAttribute("aria-current", "true") : dot.removeAttribute("aria-current"));
  }
  return <div className="official-login">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;700;800&display=swap" />
    <div className="split">
      <main className="left">
        <div className="box">
          <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: loginLeadMarkup }} />
          {notice && <p className="note" role="status">{notice}</p>}
          <form method="post" onSubmit={handleSubmit} noValidate>
            <div><label className="l" htmlFor="em">E-mail</label><input type="email" id="em" name="email" autoComplete="username" placeholder="voce@exemplo.com" required maxLength={254} /></div>
            <div><label className="l" htmlFor="pw">Senha</label><div className="in"><input type={show ? "text" : "password"} id="pw" name="password" autoComplete="current-password" placeholder="Sua senha" maxLength={128} required />
              <button type="button" className="eye" onClick={() => setShow(!show)} aria-label={show ? "Ocultar senha" : "Mostrar senha"} aria-pressed={show}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>
              </button></div></div>
            {error && <p className="msg" role="alert">{error}</p>}
            <div className="row"><label><input type="checkbox" disabled title="A duração da sessão é gerenciada pelo Supabase." />Lembrar de mim</label><a className="lk" href="/forgot-password">Esqueceu a senha?</a></div>
            <button type="submit" className="go" disabled={pending}>{pending ? "Entrando..." : "Continuar"}</button>
          </form>
          {status && <p className="note" role="status">{status}</p>}
          <a className="lk" href="/register">Criar conta</a>
          <Link className="back" href="/">← Voltar ao site</Link>
        </div>
        <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: loginTermsMarkup }} />
      </main>
      <aside className="right" aria-label="O que a Luminar reúne" onClick={changeSlide} dangerouslySetInnerHTML={{ __html: loginAsideMarkup }} />
    </div>
  </div>;
}
