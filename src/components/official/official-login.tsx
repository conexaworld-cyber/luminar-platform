"use client";

import { useEffect, useRef, type FormEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { loginAccount } from "@/app/actions/auth";
import { loginMarkup } from "./login-markup";
import "./login.css";

const slides = [
  ["Escolha, combine e integre.", "Reúna seus marketplaces em um só painel."],
  ["Crie conteúdo que vende.", "Imagens e vídeos para divulgar seus produtos."],
  ["Acompanhe cada resultado.", "Pedidos, comissões e links no mesmo lugar."]
];

export function OfficialLogin({ notice, preview, panelHref }: { notice: string | null; preview: boolean; panelHref: string }) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  function showNote(message: string, link?: { href: string; label: string }) {
    const el = root.current?.querySelector<HTMLElement>("#note");
    if (!el) return;
    el.textContent = message;
    if (link) {
      const a = document.createElement("a");
      a.href = link.href;
      a.textContent = link.label;
      el.append(document.createTextNode(" "), a);
    }
    el.hidden = false;
  }
  useEffect(() => {
    if (notice) showNote(notice);
    else if (preview) showNote("Prévia de desenvolvimento: nenhuma sessão foi iniciada.", { href: panelHref, label: "Entrar no app →" });
  }, [notice, preview, panelHref]);
  function clear() {
    const el = root.current;
    const error = el?.querySelector<HTMLElement>("#err");
    const note = el?.querySelector<HTMLElement>("#note");
    if (error) error.hidden = true;
    if (note) note.hidden = true;
    el?.querySelectorAll("input[aria-invalid]").forEach(input => input.removeAttribute("aria-invalid"));
  }
  function fail(input: HTMLInputElement | null, message: string) {
    const error = root.current?.querySelector<HTMLElement>("#err");
    if (error) { error.textContent = message; error.hidden = false; }
    if (input) { input.setAttribute("aria-invalid", "true"); input.focus(); }
  }
  async function handleSubmit(event: FormEvent<HTMLDivElement>) {
    event.preventDefault();
    if (pending.current) return;
    clear();
    const email = root.current?.querySelector<HTMLInputElement>("#em") ?? null;
    const password = root.current?.querySelector<HTMLInputElement>("#pw") ?? null;
    const remember = root.current?.querySelector<HTMLInputElement>("#rm");
    if (!email || !/^\S+@\S+\.\S+$/.test(email.value.trim())) return fail(email, "Digite um e-mail válido.");
    if (!password || password.value.length < 1) return fail(password, "Digite a senha correta.");
    pending.current = true;
    try {
      const result = await loginAccount({ email: email.value.trim(), password: password.value, rememberMe: remember?.checked ?? true });
      if (result.status === "error") fail(null, result.message);
      else if (result.status === "preview") {
        password.value = "";
        if (preview) showNote("Prévia de desenvolvimento: nenhuma sessão foi iniciada.", { href: panelHref, label: "Entrar no app →" });
        else fail(null, "A autenticação está temporariamente indisponível. Tente novamente mais tarde.");
      } else {
        password.value = "";
        if (result.redirectTo) router.replace(result.redirectTo === "/affiliate" ? panelHref : result.redirectTo);
        else showNote(result.message);
      }
    } catch {
      fail(null, "Não foi possível entrar agora. Tente novamente.");
    } finally { pending.current = false; }
  }
  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const button = (event.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    if (button.id === "eye") {
      const pw = root.current?.querySelector<HTMLInputElement>("#pw");
      if (pw) {
        const show = pw.type === "password";
        pw.type = show ? "text" : "password";
        button.setAttribute("aria-pressed", String(show));
        button.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");
      }
      return;
    }
    const d = button.dataset.demo;
    if (d === "Recuperação de senha") return router.push("/forgot-password");
    if (d === "Termos de Uso") return router.push("/legal/terms");
    if (d === "Política de Privacidade") return router.push("/legal/privacy");
    if (d === "Ajuda para entrar") return showNote("Problemas para entrar? Você também pode cadastrar sua conta.", { href: "/register", label: "Criar conta" });
    if (d === "Google" || d === "GitHub") {
      return showNote(d + ": disponível quando o backend OAuth estiver conectado.", preview ? { href: panelHref, label: "Ver o app de exemplo →" } : undefined);
    }
    const dots = Array.from(root.current?.querySelectorAll("#dots button") ?? []);
    const i = dots.indexOf(button);
    if (i < 0) return;
    const title = root.current?.querySelector("#st");
    const detail = root.current?.querySelector("#sp");
    if (title) title.textContent = slides[i][0];
    if (detail) detail.textContent = slides[i][1];
    dots.forEach((dot, index) => index === i ? dot.setAttribute("aria-current", "true") : dot.removeAttribute("aria-current"));
  }
  return <div ref={root} className="official-login" onClick={handleClick} onInput={clear} onSubmit={handleSubmit}>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;700;800&display=swap" />
    <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: loginMarkup }} />
  </div>;
}
