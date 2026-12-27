"use client";

import Link from "next/link";

import { useEffect, useRef, useState } from "react";
import { OfficialProducts } from "./official-products";
import { signOutAccount } from "@/app/actions/auth-session";
import { useWorkspaceShellAccount } from "@/components/workspace-session-provider";
import { painelSymbolsMarkup } from "./painelSymbols-markup";
import "./painel.css";
import { attachOfficialTopbarMotion, officialTopbarCss } from "./topbar-motion";

const groups = [
  { label: "Painel", items: [["inicio", "Início", "home"], ["carteira", "Minha carteira", "wallet"], ["canais", "Meus canais", "mega"]] },
  { label: "Performance", items: [["pedidos", "Pedidos", "box"], ["insights", "Insights", "spark"]] },
  { label: "Catálogo", items: [["produtos", "Produtos", "tag"]] },
  { label: "Criação", items: [["estudio", "Estúdio", "wand"]] }
] as const;
export type Tab = typeof groups[number]["items"][number][0];
const icon = (name: string) => <svg className="i" aria-hidden="true"><use href={"#i-" + name} /></svg>;

export function OfficialDashboard({ released, initialTab }: { released: boolean; initialTab: Tab }) {
  const account = useWorkspaceShellAccount();
  const topbarRef = useRef<HTMLElement>(null);
  const walletRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletNote, setWalletNote] = useState("");
  const [headerNote, setHeaderNote] = useState("");
  useEffect(() => {
    if (!walletOpen) return;
    function outside(event: PointerEvent) {
      if (!walletRef.current?.contains(event.target as Node)) setWalletOpen(false);
    }
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape") { setWalletOpen(false); openerRef.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keyboard);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", keyboard); };
  }, [walletOpen]);
  const initials = account?.displayName.slice(0, 2).toUpperCase() || "LU";
  function toggleWallet() { setWalletNote(""); setWalletOpen(value => !value); }
  function mode(mobile = false) {
    return <div className={"mode" + (mobile ? " mode-m" : "")} role="group" aria-label="Tipo de painel">
      <button type="button" aria-pressed="true" onClick={() => setTab("inicio")}>{mobile ? "Afiliado Shopee" : "Afiliado"}</button>
      <Link href="/seller">{mobile ? "Vendedor Shopee" : "Vendedor"}</Link>
    </div>;
  }
  useEffect(() => {
    if (topbarRef.current) return attachOfficialTopbarMotion(topbarRef.current);
  }, []);
  const [tab, setTab] = useState<Tab>(initialTab);
  const items = groups.flatMap(group => [...group.items]);
  const title = items.find(item => item[0] === tab)?.[1] ?? "Início";
  const navigate = (id: Tab) => { setTab(id); setHeaderNote(""); window.scrollTo({ top: 0, behavior: "auto" }); };
  const navLink = (item: typeof items[number], mobile = false) => <a key={item[0]} href={"#" + item[0]} aria-current={tab === item[0] ? "page" : undefined} onClick={event => { event.preventDefault(); navigate(item[0]); }}>{icon(item[2])}<span>{mobile ? item[1].replace("Minha carteira", "Carteira").replace("Meus canais", "Canais") : item[1]}</span></a>;
  return <div className="official-painel">
    <style>{officialTopbarCss}</style>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:ital,wght@0,300;0,400;0,500;0,700;0,800;1,500&display=swap" />
    <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: painelSymbolsMarkup }} />
    <aside className="side" aria-label="Menu principal" tabIndex={0}>
      <div className="brand">Luminar<sup>*</sup></div>
      {mode()}<nav className="nav">{groups.map(group => <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(item => navLink(item))}</div>)}</nav>
    </aside>
    <div className="main">
      <header className="topbar" ref={topbarRef}><div className="topbar-in">
        <div className="crumb"><Link className="home" href="/">Luminar</Link><button className="totop" type="button" aria-label="Voltar ao topo" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>{icon("home")}</button><span className="vh">{title}</span></div><div className="sp"/>
        <div className="wl" ref={walletRef}>
          <button ref={openerRef} className="wl-pill" type="button" aria-label="Créditos de criação" aria-expanded={walletOpen} aria-controls="wl-card" onClick={toggleWallet}><i className="coin" aria-hidden="true">L</i><span className="wl-num">—</span><span className="wl-word">créditos</span></button>
          <button className="wl-av" type="button" aria-label="Minha conta" aria-expanded={walletOpen} aria-controls="wl-card" onClick={toggleWallet}><span className="av"><b>{initials}</b></span></button>
          <div className="wl-card" id="wl-card" role="dialog" aria-label="Minha conta e créditos" hidden={!walletOpen}>
            <div className="wl-head"><span className="av"><b>{initials}</b></span><span><b>Minha conta</b><small>{account?.displayName ?? "Sem sessão"}</small></span></div>
            <div className="wl-box"><div className="wl-row"><span>Créditos restantes</span></div><div className="wl-stage"><span className="wl-num wl-big">—</span></div><p className="wl-notice">Saldo ainda não disponível neste painel. Somente geração de imagem e vídeo Shopee Afiliado utiliza créditos.</p><button className="wl-buy" type="button" onClick={() => setWalletNote("Compra de créditos ainda indisponível. Nenhuma cobrança foi realizada.")}>Comprar créditos</button></div>
            <div className="wl-menu"><button type="button" onClick={() => setWalletNote("Gerenciamento da conta: integração em breve.")}>Gerenciar conta</button><button type="button" onClick={() => setWalletNote("Central de ajuda: em breve.")}>Central de ajuda</button><button type="button" onClick={() => setWalletNote("Comunidade: em breve.")}>Entrar na comunidade</button><Link href="/">Ver site</Link><hr/>{account && <form action={signOutAccount}><button type="submit">Sair</button></form>}</div>
            {walletNote && <p className="wl-notice" role="status">{walletNote}</p>}
          </div>
        </div>
        <button className="btn btn-or btn-sm topbar-action" id="open-link" type="button" aria-label="Gerar link" onClick={() => setHeaderNote("A geração de links individuais ainda não está liberada. Nenhum link foi criado.")}>{icon("link")}<span>Gerar link</span></button>
      </div></header>
      {mode(true)}
      {headerNote && <p className="sub" role="status">{headerNote}</p>}
      <main className="page">
        {tab === "inicio" ? <>
          <section className="hero"><div><h1>Boas-vindas à <em>Luminar</em></h1><p>Gestão e criação de conteúdo para quem vende e divulga.</p><div className="acts"><button className="btn btn-or" type="button" disabled>Criar canal {icon("arrow")}</button><button className="btn btn-ln" type="button" onClick={() => navigate("produtos")}>Ver produtos</button></div></div>
            <div className="bal"><small>Saldo disponível</small><div className="val num">—</div><div style={{display:"flex",gap:".75rem",flexWrap:"wrap",alignItems:"center"}}><button className="btn btn-or btn-sm" disabled>Solicitar saque</button><button type="button" className="lnk-inv" onClick={() => navigate("carteira")}>Ver carteira</button></div></div>
          </section>
          <section className="grid g4">{["Comissões do mês","Cliques nos links","Pedidos aprovados","Conversão"].map(label => <div className="card kpi" key={label}><small>{label}</small><b className="num">—</b><span className="sub">Sem fonte conectada</span></div>)}</section>
          <section className="grid g2"><div className="card card-pad"><div className="card-h"><h2 className="h2">Primeiros passos</h2></div><div className="steps"><button className="step" type="button" onClick={() => navigate("produtos")}><span className="dot">{icon("check")}</span><span><b>Escolha um produto</b><span>Pesquise ofertas da Shopee.</span></span></button></div></div><div className="card card-pad"><div className="card-h"><h2 className="h2">Marketplaces que mais pagam</h2></div><p className="sub">Ainda não há dados de comissões por marketplace para esta conta.</p></div></section>
          <section className="card card-pad"><div className="card-h"><div><h2 className="h2">Produtos quentes</h2><p className="sub">Pesquise ofertas oficiais, sem recomendações fictícias.</p></div><button type="button" className="btn btn-ln" onClick={() => navigate("produtos")}>Ver produtos</button></div></section>
          <section className="invite"><div><h2>Indique e ganhe</h2><p>Programa de indicação ainda indisponível.</p></div><button className="btn" disabled>Saiba como {icon("arrow")}</button></section>
        </> : tab === "produtos" ? null : tab === "estudio" ? <><div className="page-head"><h1>Estúdio</h1></div><div className="card card-pad"><p className="sub">O Estúdio existente continua disponível com os gates originais. A integração ao novo visual está pendente.</p><a className="btn btn-ln" href="/affiliate/studio">Abrir Estúdio</a></div></> : <><div className="page-head"><h1>{title}</h1></div><section className="card card-pad"><p className="sub">Este recurso ainda não possui uma fonte de dados validada. Nenhum valor será exibido como real.</p></section></>}
        <OfficialProducts released={released && !!account} active={tab === "produtos"} />
      </main>
    </div>
    <nav className="bottom" aria-label="Menu principal">{items.map(item => navLink(item, true))}</nav>
  </div>;
}

