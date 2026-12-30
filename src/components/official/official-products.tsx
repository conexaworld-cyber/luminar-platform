"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { generateGarimpoAffiliateLinks } from "@/app/actions/shopee-garimpo-links";
import { garimpoLinkFeedback, type GarimpoLinkRequest } from "@/lib/affiliate/shopee-garimpo-link-request";
import { SHOPEE_MAX_BATCH_LINKS } from "@/lib/affiliate/shopee-link-contract";
import { searchShopeeGarimpo } from "@/app/actions/shopee-garimpo";
import { studioProductName } from "@/lib/affiliate/garimpo-selection";
import { catalogIdentity } from "@/lib/affiliate/shopee-catalog-merge";
import { catalogRequest, offerCardValues, officialCatalogRows, garimpoSelectionRequest, type CatalogProduct, type CatalogPage, type CatalogSort } from "./product-catalog";

const icon = (name: string) => <svg className="i" aria-hidden="true"><use href={"#i-" + name} /></svg>;

function ProductCard({ product, selected, select, announce, busy }: { product: CatalogProduct; selected: boolean; select: () => void; announce: () => void; busy:boolean }) {
  const offer = product.normalizedOffer;
  const values = offerCardValues(offer);
  const [brokenImage, setBrokenImage] = useState<string | null>(null);
  const title = offer.product.title || "Produto sem título";
  return <article className="prod" data-sel={selected}>
    <div className="ph">{values.image && brokenImage !== values.image ?
      // eslint-disable-next-line @next/next/no-img-element
      <img src={values.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBrokenImage(values.image)} /> : icon("image")}
      <span className="badge num">{values.rate}</span></div>
    <div><div className="from">Shopee</div><h3 title={title}>{title}</h3></div>
    <div className="meta"><span className="price num">{values.price}</span><span className="from num" title="Comissão máxima estimada por venda, informada pela Shopee">{values.commission}</span></div>
    <div className="acts"><button className="btn btn-or btn-sm" type="button" disabled={busy} onClick={announce}>Pegar link {icon("link")}</button>
      <button className="btn btn-ln btn-sm" type="button" aria-pressed={selected} disabled={busy} onClick={select}>{selected ? <>{icon("check")} Selecionado</> : "Selecionar"}</button></div>
  </article>;
}

type OfficialProductsProps = { released: boolean; active: boolean; linksEnabled: boolean; onStudio?: (name: string) => void };

export function OfficialProducts(props: OfficialProductsProps) {
  // Revocation/regrant must start with fresh catalog, selection and link state.
  return <ScopedOfficialProducts key={String(props.released) + ":" + String(props.linksEnabled)} {...props} />;
}

function ScopedOfficialProducts({ released, active, linksEnabled, onStudio }: OfficialProductsProps) {
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const sortButton = useRef<HTMLButtonElement>(null);
  const sortOptions = [["com", "Maior comissão", "Comissão"], ["pre", "Menor preço", "Preço"], ["gan", "Maior ganho", "Ganho"]] as const;
  useEffect(() => { if (searchOpen) searchInput.current?.focus(); }, [searchOpen]);
  const [submitted, setSubmitted] = useState("");
  const [sort, setSort] = useState<CatalogSort>("com");
  const [page, setPage] = useState<CatalogPage | null>(null);
  const [error, setError] = useState("");
  const [retrySmaller, setRetrySmaller] = useState(false);
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState("");
  const [linkBusy,setLinkBusy]=useState(false);
  const [copyFallback,setCopyFallback]=useState("");
  const linkInFlight=useRef(false);
  const linkScope=useRef(0);
  // Ignore late results after leaving this view or changing release state.
  useLayoutEffect(()=>{
    const epoch=++linkScope.current;
    const timer=window.setTimeout(()=>{
      if (linkScope.current===epoch) {setCopyFallback("");setNotice("");}
    },0);
    return ()=>{window.clearTimeout(timer);linkScope.current=epoch+1;};
  },[active,released,linksEnabled]);
  const initialLoaded = useRef(false);
  const inFlight = useRef(false);
  const requestedPage = useRef(1);
  const lastContract = useRef<CatalogPage | undefined>(undefined);
  const lastSmaller = useRef(false);

  const load = useCallback((keyword: string, next: number, previous?: CatalogPage, smaller = false) => {
    if (!released || inFlight.current || linkInFlight.current) return;
    inFlight.current = true;
    initialLoaded.current = true;
    requestedPage.current = next;
    lastContract.current = previous;
    lastSmaller.current = smaller;
    setSubmitted(keyword);
    setError("");
    setNotice("");
    setCopyFallback("");
    setRetrySmaller(false);
    setPage(null);
    setSelected(new Set());
    startTransition(async () => {
      try {
        const result = await searchShopeeGarimpo(catalogRequest(keyword, next, previous, smaller));
        if (result.status === "success" && result.page === next) {
          setPage(result);
          lastContract.current = result;
        } else if (result.status === "error") {
          setError(result.message);
          setRetrySmaller(result.retrySmallerPage === true);
        } else setError("A Shopee retornou uma página diferente da solicitada. Tente novamente.");
      } catch { setError("Não foi possível consultar as ofertas. Tente novamente."); }
      finally { inFlight.current = false; }
    });
  }, [released]);

  useEffect(() => {
    // Only on entry into Products, not SSR, prefetching or dashboard navigation.
    if (!active || !released || initialLoaded.current) return;
    const timer = window.setTimeout(() => { if (!initialLoaded.current) load("", 1); }, 0);
    return () => window.clearTimeout(timer);
  }, [active, released, load]);

  useEffect(() => {
    if (!notice || copyFallback || linkBusy) return;
    const timeout = window.setTimeout(() => setNotice(""), 4500);
    return () => window.clearTimeout(timeout);
  }, [notice,copyFallback,linkBusy]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || linkInFlight.current) return;
    load(query.trim(), 1);
  }

  if (!active) return null;
  const rows = released && page ? officialCatalogRows(page.products, sort) : [];
  const studioName = selected.size === 1 ? studioProductName(rows.find(row => selected.has(catalogIdentity(row) ?? ""))?.normalizedOffer.product.title) : "";
  const message = !released ? "Busca oficial indisponível neste ambiente." : pending ? "Consultando ofertas da Shopee…" : error || (page ? rows.length + " ofertas " + (submitted ? "para “" + submitted + "”" : "em destaque") + " · Página " + page.page : "Carregando catálogo da Shopee…");
  const updated = rows[0]?.normalizedOffer.fetchedAt;
  async function copyLinks(text:string,epoch:number) {
    if (linkScope.current!==epoch) return false;
    try {await navigator.clipboard.writeText(text);return linkScope.current===epoch;}
    catch {return false;}
  }
  async function generate(ids:ReadonlySet<string>,mode:GarimpoLinkRequest["mode"]) {
    if (!linksEnabled) {setNotice("A geração de links individuais ainda não está liberada. Nenhum link de afiliado foi criado.");return;}
    if (linkInFlight.current || inFlight.current || !active || !released) return;
    const request=garimpoSelectionRequest(rows,ids,mode);
    if (!request) {setNotice("Selecione de 1 a 50 produtos desta página.");return;}
    const epoch=linkScope.current;
    linkInFlight.current=true;setLinkBusy(true);setCopyFallback("");setNotice("Gerando links de afiliado…");
    try {
      const result=await generateGarimpoAffiliateLinks(request);
      if (linkScope.current!==epoch) return;
      if (result.status==="error") {setNotice(result.message);return;}
      const feedback=garimpoLinkFeedback(request,result);
      if (!feedback) {setNotice("Não foi possível confirmar o resultado da geração.");return;}
      if (!feedback.text) {setNotice(feedback.message);return;}
      if (mode==="batch") {
        // Keep only failed items selected, so a deliberate retry won't
        // regenerate successes. No automatic retry or extra request.
        const completed=new Set(result.items.flatMap(item=>item.status==="success" ? [item.shopId+":"+item.itemId] : []));
        setSelected(old=>new Set([...old].filter(id=>!completed.has(id))));
      }
      const copied=await copyLinks(feedback.text,epoch);
      if (linkScope.current!==epoch) return;
      if (copied) setNotice(feedback.message+" Copiado.");
      else {setNotice(feedback.message+" Copie os links abaixo.");setCopyFallback(feedback.text);}
    } catch {
      if (linkScope.current===epoch) setNotice("Não foi possível confirmar o resultado. Verifique a conexão antes de tentar novamente.");
    } finally {linkInFlight.current=false;setLinkBusy(false);}
  }
  async function retryCopy() {
    const epoch=linkScope.current;
    if (copyFallback && await copyLinks(copyFallback,epoch) && linkScope.current===epoch) {
      setCopyFallback("");setNotice("Links copiados.");
    }
  }
  return <>
    <div className="page-head"><div><h1>Produtos</h1><p className="sub">Escolha o que divulgar. Consulte as ofertas oficiais da Shopee.</p></div></div>
    <div className="tools">
      <div id="so" className={"fs" + (sortOpen ? " open" : "")}>
        <button ref={sortButton} className="fico" type="button" aria-label="Ordenar produtos" aria-expanded={sortOpen} onClick={() => { setSortOpen(value => !value); setSearchOpen(false); }}>{icon("sort")}</button>
        <div className="sopts" hidden={!sortOpen} role="group" aria-label="Ordenar por">{sortOptions.map(([value, label, short]) => <button key={value} type="button" aria-label={label} aria-pressed={sort === value} onClick={() => { setSort(value); setSortOpen(false); sortButton.current?.focus(); }}><span className="long">{label}</span><span className="short">{short}</span></button>)}</div>
        <button className="fx" hidden={!sortOpen} type="button" aria-label="Fechar ordenação" onClick={() => { setSortOpen(false); sortButton.current?.focus(); }}>{icon("x")}</button>
      </div>
      <form id="fs" className={"fs" + (searchOpen ? " open" : "") + (pending ? " busy" : "")} onSubmit={search}>
        <button ref={searchButton} className="fico" type={searchOpen ? "submit" : "button"} aria-label={searchOpen ? "Buscar produto" : "Pesquisar produto"} aria-expanded={searchOpen} disabled={!released || pending || linkBusy} onClick={event => { if (!searchOpen) { event.preventDefault(); setSearchOpen(true); setSortOpen(false); } }}>{pending ? <svg className="i spin" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12c-2-3-2-8 0-8s2 5 0 8c3-2 8-2 8 0s-5 2-8 0c2 3 2 8 0 8s-2-5 0-8c-3 2-8 2-8 0s5-2 8 0"/></svg> : icon("search")}</button>
        <input ref={searchInput} type="search" tabIndex={searchOpen ? 0 : -1} aria-label="Pesquisar produto" placeholder="Pesquisar..." value={query} onChange={event => setQuery(event.target.value)} maxLength={120} disabled={!released || pending || linkBusy} />
        <button className="fx" tabIndex={searchOpen ? 0 : -1} type="button" aria-label="Fechar busca" onClick={() => { setSearchOpen(false); setQuery(""); searchButton.current?.focus(); if (submitted && !pending) load("", 1); }}>{icon("x")}</button>
      </form>
    </div>
    <div className="sub" role="status">{message}{updated && !pending && <span> · {page?.cacheStatus === "stale" ? "Ofertas salvas; confirme preço e disponibilidade" : page?.cacheStatus === "saved" ? "Ofertas em cache" : "Dados da Shopee"} · Consulta: {new Date(updated).toLocaleString("pt-BR")}</span>}</div>
    {notice && !copyFallback && <div className="toast on" role="status">{notice}</div>}
    {copyFallback && <div className="card card-pad"><p className="sub" role="status">{notice}</p>
      <textarea className="link-copy-output" aria-label="Links gerados" readOnly value={copyFallback} rows={Math.min(6,copyFallback.split("\n").length+1)} onFocus={event=>event.currentTarget.select()} />
      <div className="toolbar"><button className="btn btn-dk btn-sm" type="button" onClick={()=>void retryCopy()}>Copiar {icon("copy")}</button><button className="btn btn-ln btn-sm" type="button" onClick={()=>{setCopyFallback("");setNotice("");}}>Fechar</button></div>
    </div>}
    {released && error && !pending && <div className="toolbar"><button className="btn btn-ln" type="button" onClick={() => load(submitted, requestedPage.current, lastContract.current, lastSmaller.current)}>Tentar novamente</button>{retrySmaller && <button className="btn btn-ln" type="button" onClick={() => load(submitted, 1, lastContract.current, true)}>Reiniciar com 10 ofertas por página</button>}</div>}
    {released && page && !rows.length && !pending && <section className="card"><div className="empty"><span className="empty-ic">{icon("tag")}</span><h3>Nenhum produto encontrado</h3><p>{page.hasNextPage ? "Avance para a próxima página ou tente outra busca." : "Tente outra busca."}</p></div></section>}
    <div className="pgrid" aria-busy={pending}>{rows.map(product => {
      const id = catalogIdentity(product)!;
      return <ProductCard key={id} product={product} selected={selected.has(id)} busy={linkBusy} announce={()=>void generate(new Set([id]),"single")} select={() => setSelected(old => {
        const next = new Set(old);
        if (next.has(id)) next.delete(id); else if (next.size<SHOPEE_MAX_BATCH_LINKS) next.add(id);
        return next;
      })} />;
    })}</div>
    {released && page && <div className="pfoot"><nav className="pager" aria-label="Páginas"><button className="arw prev" type="button" aria-label="Página anterior" disabled={pending || linkBusy || page.page <= 1} onClick={() => { load(submitted, page.page - 1, page); document.querySelector(".tools")?.scrollIntoView({ block: "start" }); }}>{<svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>}</button>
      {page.page > 1 && <button type="button" disabled={linkBusy} aria-label={"Página " + (page.page - 1)} onClick={() => load(submitted, page.page - 1, page)}>{page.page - 1}</button>}
      <button type="button" aria-current="page" aria-label={"Página " + page.page}>{page.page}</button>
      {page.hasNextPage && <button type="button" disabled={linkBusy} aria-label={"Página " + (page.page + 1)} onClick={() => load(submitted, page.page + 1, page)}>{page.page + 1}</button>}
      <button className="arw" type="button" aria-label="Próxima página" disabled={pending || linkBusy || !page.hasNextPage} onClick={() => { load(submitted, page.page + 1, page); document.querySelector(".tools")?.scrollIntoView({ block: "start" }); }}>{<svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>}</button></nav><p className="count num">{rows.length} resultados nesta página</p></div>}
    {released && selected.size > 0 && <div className="selbar" id="selbar"><span><b className="num">{selected.size}</b> {selected.size === 1 ? "produto selecionado" : "produtos selecionados"}</span><div className="sp"/><button className="btn btn-ln btn-sm" type="button" disabled={linkBusy} onClick={() => setSelected(new Set())} style={{background:"transparent", color:"#fff", borderColor:"var(--linha-inv)"}}>Limpar</button>{onStudio && studioName && <button className="btn btn-ln btn-sm studio-transfer" type="button" disabled={linkBusy} onClick={() => onStudio(studioName)}>Estúdio</button>}<button className="btn btn-or btn-sm" type="button" disabled={linkBusy} onClick={()=>void generate(selected,"batch")}>Gerar links</button></div>}
  </>;
}

