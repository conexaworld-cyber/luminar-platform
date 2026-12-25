"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { searchShopeeGarimpo } from "@/app/actions/shopee-garimpo";
import { catalogIdentity } from "@/lib/affiliate/shopee-catalog-merge";
import { catalogRequest, offerCardValues, officialCatalogRows, type CatalogProduct, type CatalogPage, type CatalogSort } from "./product-catalog";

const icon = (name: string) => <svg className="i" aria-hidden="true"><use href={"#i-" + name} /></svg>;

function ProductCard({ product, selected, select, announce }: { product: CatalogProduct; selected: boolean; select: () => void; announce: () => void }) {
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
    <div className="acts"><button className="btn btn-or btn-sm" type="button" onClick={announce}>Pegar link {icon("link")}</button>
      <button className="btn btn-ln btn-sm" type="button" aria-pressed={selected} onClick={select}>{selected ? <>{icon("check")} Selecionado</> : "Selecionar"}</button></div>
  </article>;
}

export function OfficialProducts({ released, active }: { released: boolean; active: boolean }) {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [sort, setSort] = useState<CatalogSort>("com");
  const [page, setPage] = useState<CatalogPage | null>(null);
  const [error, setError] = useState("");
  const [retrySmaller, setRetrySmaller] = useState(false);
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState("");
  const initialLoaded = useRef(false);
  const inFlight = useRef(false);
  const requestedPage = useRef(1);
  const lastContract = useRef<CatalogPage | undefined>(undefined);
  const lastSmaller = useRef(false);

  const load = useCallback((keyword: string, next: number, previous?: CatalogPage, smaller = false) => {
    if (!released || inFlight.current) return;
    inFlight.current = true;
    initialLoaded.current = true;
    requestedPage.current = next;
    lastContract.current = previous;
    lastSmaller.current = smaller;
    setSubmitted(keyword);
    setError("");
    setNotice("");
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
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 4500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    load(query.trim(), 1);
  }

  if (!active) return null;
  const rows = released && page ? officialCatalogRows(page.products, sort) : [];
  const message = !released ? "Busca oficial indisponível neste ambiente." : pending ? "Consultando ofertas da Shopee…" : error || (page ? rows.length + " ofertas " + (submitted ? "para “" + submitted + "”" : "em destaque") + " · Página " + page.page : "Carregando catálogo da Shopee…");
  const updated = rows[0]?.normalizedOffer.fetchedAt;
  function linkUnavailable() { setNotice("A geração de links individuais ainda não está liberada. Nenhum link de afiliado foi criado."); }
  return <>
    <div className="page-head"><div><h1>Produtos</h1><p className="sub">Escolha o que divulgar. Consulte as ofertas oficiais da Shopee.</p></div></div>
    <section className="card card-pad"><form className="toolbar" onSubmit={search}>
      <div className="field">{icon("search")}<input type="search" aria-label="Buscar produto" placeholder="Buscar produto" value={query} onChange={event => setQuery(event.target.value)} maxLength={120} disabled={!released || pending} /></div>
      <select aria-label="Marketplace" defaultValue="Shopee"><option>Shopee</option><option disabled>Todos os marketplaces</option><option disabled>Amazon</option><option disabled>Mercado Livre</option><option disabled>Shein</option><option disabled>AliExpress</option></select>
      <select aria-label="Ordenar" value={sort} onChange={event => setSort(event.target.value as CatalogSort)}><option value="com">Maior comissão</option><option value="pre">Menor preço</option><option value="gan">Maior ganho por venda</option></select>
      <button className="btn btn-or" type="submit" disabled={!released || pending}>{pending ? "Buscando..." : "Buscar"}</button>
    </form></section>
    <div className="sub" role="status">{message}{updated && !pending && <span> · {page?.cacheStatus === "stale" ? "Ofertas salvas; confirme preço e disponibilidade" : page?.cacheStatus === "saved" ? "Ofertas em cache" : "Dados da Shopee"} · Consulta: {new Date(updated).toLocaleString("pt-BR")}</span>}</div>
    {notice && <div className="toast on" role="status">{notice}</div>}
    {released && error && !pending && <div className="toolbar"><button className="btn btn-ln" type="button" onClick={() => load(submitted, requestedPage.current, lastContract.current, lastSmaller.current)}>Tentar novamente</button>{retrySmaller && <button className="btn btn-ln" type="button" onClick={() => load(submitted, 1, lastContract.current, true)}>Reiniciar com 10 ofertas por página</button>}</div>}
    {released && page && !rows.length && !pending && <section className="card"><div className="empty"><span className="empty-ic">{icon("tag")}</span><h3>Nenhum produto encontrado</h3><p>{page.hasNextPage ? "Avance para a próxima página ou tente outra busca." : "Tente outra busca."}</p></div></section>}
    <div className="pgrid" aria-busy={pending}>{rows.map(product => {
      const id = catalogIdentity(product)!;
      return <ProductCard key={id} product={product} selected={selected.has(id)} announce={linkUnavailable} select={() => setSelected(old => {
        const next = new Set(old);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
      })} />;
    })}</div>
    {released && page && <div className="toolbar"><button className="btn btn-ln" type="button" disabled={pending || page.page <= 1} onClick={() => load(submitted, page.page - 1, page)}>Anterior</button><span className="sub">Página {page.page}</span><button className="btn btn-ln" type="button" disabled={pending || !page.hasNextPage} onClick={() => load(submitted, page.page + 1, page)}>Próxima</button></div>}
    {released && selected.size > 0 && <div className="selbar" id="selbar"><span><b className="num">{selected.size}</b> {selected.size === 1 ? "produto selecionado" : "produtos selecionados"}</span><div className="sp"/><button className="btn btn-ln btn-sm" type="button" onClick={() => setSelected(new Set())} style={{background:"transparent", color:"#fff", borderColor:"var(--linha-inv)"}}>Limpar</button><button className="btn btn-or btn-sm" type="button" onClick={linkUnavailable}>Gerar links</button></div>}
  </>;
}
