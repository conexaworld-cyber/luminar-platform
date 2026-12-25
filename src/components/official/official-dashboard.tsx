"use client";

import Link from "next/link";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { searchShopeeGarimpo, type ShopeeGarimpoSearchResult } from "@/app/actions/shopee-garimpo";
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
type Product = Extract<ShopeeGarimpoSearchResult, { status: "success" }>["products"][number];
const money = (value: number | null) => value === null ? "Não informado" : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const percent = (value: number | null) => value === null ? "Não informada" : value.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";
const icon = (name: string) => <svg className="i" aria-hidden="true"><use href={"#i-" + name} /></svg>;

function Products({ released }: { released: boolean }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("com");
  const [result, setResult] = useState<ShopeeGarimpoSearchResult | null>(null);
  const [pending, startTransition] = useTransition();
  const [searched, setSearched] = useState("");
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!released || pending || !query.trim()) return;
    setResult(null);
    const keyword = query.trim();
    setSearched(keyword);
    startTransition(async () => {
      try { setResult(await searchShopeeGarimpo({ keyword, page: 1 })); }
      catch { setResult({ status: "error", message: "Não foi possível concluir a busca." }); }
    });
  }
  function value(p: Product) {
    const offer = p.normalizedOffer;
    return sort === "pre" ? offer.pricing.min.value ?? Infinity :
      sort === "gan" ? offer.commission.perSale.value ?? -Infinity : offer.commission.rate.value ?? -Infinity;
  }
  const rows = result?.status === "success" ? [...result.products].sort((a,b) => sort === "pre" ? value(a) - value(b) : value(b) - value(a)) : [];
  return <>
    <div className="page-head"><div><h1>Produtos</h1><p className="sub">Pesquise ofertas oficiais da Shopee. Links individuais ainda não liberados.</p></div></div>
    <section className="card card-pad"><form className="toolbar" onSubmit={search}>
      <div className="field">{icon("search")}<input type="search" aria-label="Buscar produto" placeholder="Buscar produto" value={query} onChange={event => setQuery(event.target.value)} maxLength={120} required disabled={!released || pending} /></div>
      <select aria-label="Marketplace" defaultValue="Shopee"><option>Shopee</option><option disabled>Amazon</option><option disabled>Mercado Livre</option><option disabled>Shein</option><option disabled>AliExpress</option></select>
      <select aria-label="Ordenar" value={sort} onChange={event => setSort(event.target.value)}><option value="com">Maior comissão</option><option value="pre">Menor preço</option><option value="gan">Maior ganho por venda</option></select>
      <button className="btn btn-or" type="submit" disabled={!released || pending}>{pending ? "Buscando..." : "Buscar"}</button>
    </form></section>
    <div role="status" className="sub">{!released ? "Busca oficial não habilitada neste ambiente." : pending ? "Consultando ofertas..." : result?.status === "error" ? result.message : result?.status === "success" ? rows.length + " ofertas para " + searched : "Informe um produto para pesquisar."}</div>
    <div className="pgrid">{rows.map(p => {
      const offer = p.normalizedOffer;
      const image = offer.product.imageUrl;
      return <article className="prod" key={p.itemId}>
        <div className="ph">{image?.startsWith("https://") ?
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : icon("image")}
          <span className="badge num">Comissão {percent(offer.commission.rate.value)}</span></div>
        <div><div className="from">Shopee</div><h3>{offer.product.title ?? "Produto sem título"}</h3></div>
        <div className="meta"><span className="price num">{offer.pricing.currencyCode === "BRL" ? money(offer.pricing.min.value) : "Preço não informado"}</span><span className="from num">Comissão {offer.commission.currencyCode === "BRL" ? money(offer.commission.perSale.value) : "não informada"}</span></div>
        <div className="acts"><button className="btn btn-or btn-sm" disabled title="Atribuição individual ainda não liberada">Pegar link {icon("link")}</button><button className="btn btn-ln btn-sm" disabled>Selecionar</button></div>
      </article>;
    })}</div>
    {result?.status === "success" && result.hasNextPage && <a className="btn btn-ln" href="/affiliate/shopee/garimpo">Consultar mais ofertas no Garimpo</a>}
  </>;
}

export function OfficialDashboard({ released, initialTab }: { released: boolean; initialTab: Tab }) {
  const account = useWorkspaceShellAccount();
  const topbarRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (topbarRef.current) return attachOfficialTopbarMotion(topbarRef.current);
  }, []);
  const [tab, setTab] = useState<Tab>(initialTab);
  const items = groups.flatMap(group => [...group.items]);
  const title = items.find(item => item[0] === tab)?.[1] ?? "Início";
  const navigate = (id: Tab) => setTab(id);
  const navLink = (item: typeof items[number], mobile = false) => <a key={item[0]} href={"#" + item[0]} aria-current={tab === item[0] ? "page" : undefined} onClick={event => { event.preventDefault(); navigate(item[0]); }}>{icon(item[2])}<span>{mobile ? item[1].replace("Minha carteira", "Carteira").replace("Meus canais", "Canais") : item[1]}</span></a>;
  return <div className="official-painel">
    <style>{officialTopbarCss}</style>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:ital,wght@0,300;0,400;0,500;0,700;0,800;1,500&display=swap" />
    <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: painelSymbolsMarkup }} />
    <aside className="side" aria-label="Menu principal" tabIndex={0}>
      <div className="brand">Luminar<sup>*</sup></div>
      <nav className="nav">{groups.map(group => <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(item => navLink(item))}</div>)}</nav>
      <div className="me"><div className="avatar">{account?.displayName.slice(0,2).toUpperCase() ?? "LU"}</div><div><b>Minha conta</b><span>{account?.displayName ?? "Prévia sem sessão"}</span><span className="sair">{account && <form action={signOutAccount}><button type="submit">Sair</button></form>}<Link href="/">Ver site</Link></span></div></div>
    </aside>
    <div className="main">
      <header className="topbar" ref={topbarRef}><div className="topbar-in"><div className="crumb"><Link className="home" href="/">Luminar</Link><b>{title}</b></div><div className="sp"/>{account && <form action={signOutAccount}><button className="btn btn-ln btn-sm sair-m" type="submit">Sair</button></form>}<button className="btn btn-or btn-sm topbar-action" disabled type="button">{icon("link")}<span>Gerar link</span></button></div></header>
      <main className="page">
        {tab === "inicio" ? <>
          <section className="hero"><div><h1>Boas-vindas à <em>Luminar</em></h1><p>Gestão e criação de conteúdo para quem vende e divulga.</p><div className="acts"><button className="btn btn-or" type="button" disabled>Criar canal {icon("arrow")}</button><button className="btn btn-ln" type="button" onClick={() => navigate("produtos")}>Ver produtos</button></div></div>
            <div className="bal"><small>Saldo disponível</small><div className="val num">—</div><div style={{display:"flex",gap:".75rem",flexWrap:"wrap",alignItems:"center"}}><button className="btn btn-or btn-sm" disabled>Solicitar saque</button><button type="button" className="lnk-inv" onClick={() => navigate("carteira")}>Ver carteira</button></div></div>
          </section>
          <section className="grid g4">{["Comissões do mês","Cliques nos links","Pedidos aprovados","Conversão"].map(label => <div className="card kpi" key={label}><small>{label}</small><b className="num">—</b><span className="sub">Sem fonte conectada</span></div>)}</section>
          <section className="grid g2"><div className="card card-pad"><div className="card-h"><h2 className="h2">Primeiros passos</h2></div><div className="steps"><button className="step" type="button" onClick={() => navigate("produtos")}><span className="dot">{icon("check")}</span><span><b>Escolha um produto</b><span>Pesquise ofertas da Shopee.</span></span></button></div></div><div className="card card-pad"><div className="card-h"><h2 className="h2">Marketplaces que mais pagam</h2></div><p className="sub">Ainda não há dados de comissões por marketplace para esta conta.</p></div></section>
          <section className="card card-pad"><div className="card-h"><div><h2 className="h2">Produtos quentes</h2><p className="sub">Pesquise ofertas oficiais, sem recomendações fictícias.</p></div><button type="button" className="btn btn-ln" onClick={() => navigate("produtos")}>Ver produtos</button></div></section>
          <section className="invite"><div><h2>Indique e ganhe</h2><p>Programa de indicação ainda indisponível.</p></div><button className="btn" disabled>Saiba como {icon("arrow")}</button></section>
        </> : tab === "produtos" ? <Products released={released && !!account} /> : tab === "estudio" ? <><div className="page-head"><h1>Estúdio</h1></div><div className="card card-pad"><p className="sub">O Estúdio existente continua disponível com os gates originais. A integração ao novo visual está pendente.</p><a className="btn btn-ln" href="/affiliate/studio">Abrir Estúdio</a></div></> : <><div className="page-head"><h1>{title}</h1></div><section className="card card-pad"><p className="sub">Este recurso ainda não possui uma fonte de dados validada. Nenhum valor será exibido como real.</p></section></>}
      </main>
    </div>
    <nav className="bottom" aria-label="Menu principal">{items.map(item => navLink(item, true))}</nav>
  </div>;
}
