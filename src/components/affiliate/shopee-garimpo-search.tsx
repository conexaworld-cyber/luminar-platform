"use client";

import { blankCriteria, formatGarimpoCurrency, matchesOffer, parseCriteria, simulate, type Criteria } from "@/lib/affiliate/garimpo-analysis";
import { FormEvent, useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { uniqueCatalogPage } from "@/lib/affiliate/shopee-catalog-merge";
import { COMPARE_LIMIT, FAVORITE_LIMIT, hasOffer, offerKey, studioHref, studioProductName, toggleOffer } from "@/lib/affiliate/garimpo-selection";
import { Bookmark, Columns3, PenLine, Search, LoaderCircle, ExternalLink, ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { favoriteIdentitySchema, type FavoritesListResult } from "@/lib/affiliate/favorites-contract";
import { shopeeProductIdentitySchema, type ShopeeLinkResult } from "@/lib/affiliate/shopee-link-contract";
import { generateShopeeProductLink, setShopeeFavorite, previewShopeeOffers, searchShopeeGarimpo, type ShopeeGarimpoSearchResult } from "@/app/actions/shopee-garimpo";

type Product = Extract<ShopeeGarimpoSearchResult, { status: "success" }>["products"][number];
const confidenceLabels: Record<Product["opportunityScoreConfidence"], string> = {
  high: "alta",
  medium: "média",
  low: "baixa",
  insufficient: "insuficiente"
};

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 });

const labels: Record<keyof Criteria, string> = {
  minimum: "Preço mínimo", maximum: "Preço máximo", sales: "Vendas mínimas",
  commission: "Comissão mínima por venda", spend: "Custo total da campanha",
  conversions: "Vendas previstas por você", target: "Meta de lucro (opcional)"
};

export function ShopeeGarimpoSearch({ released, preview = false, pilot = false, accountFavorites }: { released: boolean; preview?: boolean; pilot?: boolean; accountFavorites?: Extract<FavoritesListResult, { status: "success" }> }) {
  const router = useRouter();
  const [savingAccount, startAccountSave] = useTransition();
  const [accountMessage, setAccountMessage] = useState("");
  const [keyword, setKeyword] = useState("");
  const [linkWorkspaceId, setLinkWorkspaceId] = useState<string | null>(null);
  const [cacheStatus, setCacheStatus] = useState<"saved" | "stale" | undefined>();
  const [products, setProducts] = useState<Product[]>([]);
  const [page, setPage] = useState(1);
  const [previewPageSize, setPreviewPageSize] = useState<1 | 12>(12);
  const [pageSize, setPageSize] = useState<50 | 10>(50);
  const [searchSort, setSearchSort] = useState<1 | 2>(1);
  const initialLoaded = useRef(false);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [retrySmallerPage, setRetrySmallerPage] = useState(false);
  const [isPending, startTransition] = useTransition();

  const results = useRef<HTMLDivElement>(null);
  const shownIdentities = useRef(new Map<number, Set<string>>());
  // Cache only internal preview pages. Workspace access is always revalidated.
  const pages = useRef(new Map<number, {
    at: number; result: Extract<ShopeeGarimpoSearchResult, {status:"success"}>;
  }>());
  const [submitted, setSubmitted] = useState("");
  const [order, setOrder] = useState("source");
  const [rated, setRated] = useState(false);
  const [criteria, setCriteria] = useState(blankCriteria);
  const [onlyGoals, setOnlyGoals] = useState(false);
  const [favorites, setFavorites] = useState<Product[]>([]);
  const [comparison, setComparison] = useState<Product[]>([]);
  const primary = products.find(p => p.normalizedOffer.source.channel === "official_api");
  const partnerCount = products.filter(p => p.normalizedOffer.source.channel === "approved_partner_api").length;
  const analysis = parseCriteria(criteria);
  const scenario = analysis.scenario;
  function field(key: keyof Criteria) {
    return <label key={key} className="flex min-w-0 flex-col justify-end gap-1.5 text-xs font-medium text-neutral-700">
      {labels[key]}
      <input inputMode={key === "sales" || key === "conversions" ? "numeric" : "decimal"}
        value={criteria[key]} placeholder={key === "target" ? "Acima de zero" : "—"} maxLength={14}
        onChange={e => setCriteria({...criteria, [key]:e.target.value})}
        className="min-h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 tabular-nums focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-100" />
    </label>;
  }
  const estimates = new Map(products.map(product => [product, scenario
    ? simulate(product.normalizedOffer.commission.perSale.value, scenario) : null] as const));
  const filtered = products.filter(p => (!rated || (p.ratingStar ?? 0) >= 4) &&
    analysis.values && matchesOffer(p.normalizedOffer.pricing.min.value, p.sales,
      p.normalizedOffer.commission.perSale.value, analysis.values));
  const goals = filtered.filter(p => estimates.get(p)?.meetsGoal);
  const visible = scenario && onlyGoals ? goals : filtered;
  if (order === "sales") visible.sort((a,b) => (b.sales ?? -1) - (a.sales ?? -1));
  if (order === "price") visible.sort((a,b) =>
    (a.normalizedOffer.pricing.min.value ?? Infinity) - (b.normalizedOffer.pricing.min.value ?? Infinity));
  if (order === "commission") visible.sort((a,b) =>
    (b.normalizedOffer.commission.perSale.value ?? -1) - (a.normalizedOffer.commission.perSale.value ?? -1));

  function actions(product: Product, compact = false) {
    const favorite = hasOffer(favorites, product);
    const compared = hasOffer(comparison, product);
    const identity = favoriteIdentitySchema.safeParse({shopId: product.normalizedOffer.shop.externalId, itemId: product.itemId});
    const isOfficial = product.normalizedOffer.source.channel === "official_api";
    const saved = identity.success && accountFavorites?.rows.some(row => row.shop_id === identity.data.shopId && row.item_id === identity.data.itemId);
    const key = offerKey(product);
    const linkIdentity = shopeeProductIdentitySchema.safeParse({shopId:product.normalizedOffer.shop.externalId,itemId:product.itemId});
    const button = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-violet-600 disabled:opacity-50";
    const active = " border-violet-300 bg-violet-50 text-violet-800";
    const inactive = " border-neutral-200 bg-white text-neutral-700 hover:border-violet-300";
    return <div className="flex flex-wrap gap-2">
      {!compact && <button type="button" aria-pressed={favorite} aria-label={"Favoritar " + product.productName}
        disabled={!key || (!favorite && favorites.length >= FAVORITE_LIMIT)}
        className={button + (favorite ? active : inactive)} onClick={() => setFavorites(items => toggleOffer(items, product, FAVORITE_LIMIT))}>
        <Bookmark size={15} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />{favorite ? "Favoritado" : "Favoritar"}
      </button>}
      {!compact && isOfficial && accountFavorites && identity.success && <button type="button" aria-pressed={!!saved}
        aria-label={(saved ? "Remover da conta " : "Salvar na conta ") + product.productName}
        disabled={savingAccount || (!saved && accountFavorites.rows.length >= FAVORITE_LIMIT)}
        className={button + (saved ? active : inactive)}
        onClick={() => startAccountSave(async () => {
          setAccountMessage("");
          try {
            const change = await setShopeeFavorite({ ...identity.data, workspaceId: accountFavorites.workspaceId, saved: !saved });
            setAccountMessage(change.status === "error" ? change.message : change.saved ? "Favorito salvo na conta." : "Favorito removido da conta.");
            router.refresh();
          } catch { setAccountMessage("Não foi possível salvar na conta. Atualize a página."); }
        })}>{saved ? "Salvo na conta" : "Salvar na conta"}</button>}
      <button type="button" aria-pressed={compared} aria-label={"Comparar " + product.productName}
        disabled={!key || (!compared && comparison.length >= COMPARE_LIMIT)}
        className={button + (compared ? active : inactive)} onClick={() => setComparison(items => toggleOffer(items, product, COMPARE_LIMIT))}>
        <Columns3 size={15} aria-hidden="true" />{compared ? "Selecionado" : "Comparar"}
      </button>
      {!compact && isOfficial && !preview && linkWorkspaceId && linkIdentity.success && <ShopeeLinkButton key={linkWorkspaceId + ":" + key} workspaceId={linkWorkspaceId} {...linkIdentity.data} />}
      {studioProductName(product.productName) && <Link href={studioHref(product.productName)} prefetch={false}
        className={button + " border-violet-200 bg-white text-violet-700 hover:bg-violet-50"} aria-label={"Enviar " + product.productName + " ao Estúdio"}>
        <PenLine size={15} aria-hidden="true" /> Estúdio
      </Link>}
    </div>;
  }

  const loadPage = useCallback((nextPage: number, normalized: string, fresh: boolean,
    previousSize?: 50 | 10, previousPreviewSize?: 1 | 12, previousSort?: 1 | 2, restartSmaller = false) => {
    initialLoaded.current = true;
    setError("");
    setRetrySmallerPage(false);
    if (fresh) {
      // Clear the old query immediately. A failed new search must never show the
      // previous product under the new input (or offer a stale affiliate link).
      setSubmitted(normalized);
      setProducts([]);
      setPage(1);
      setHasNextPage(false);
      setLinkWorkspaceId(null);
      setPageSize(50);
      setSearchSort(1);
      setSearched(false);
      pages.current.clear();
      shownIdentities.current.clear();
      setCacheStatus(undefined);
    }
    startTransition(async () => {
      let result: ShopeeGarimpoSearchResult;
      try {
        const cached = preview && !fresh ? pages.current.get(nextPage) : undefined;
        if (cached && Date.now() - cached.at < 60000) {
          result = cached.result;
        } else {
          result = preview
            ? await previewShopeeOffers({keyword:normalized,page:nextPage,...(!fresh ? {pageSize:previousPreviewSize} : {})})
            : await searchShopeeGarimpo({
                ...(normalized ? {keyword:normalized} : {featured:true}),
                page:nextPage, ...(!fresh || restartSmaller ? {pageSize:previousSize, ...(normalized ? {searchSort:previousSort} : {})} : {})
              });
          if (preview && result.status === "success") {
            if (pages.current.size >= 5) {
              const oldest = pages.current.keys().next().value;
              if (oldest !== undefined) pages.current.delete(oldest);
            }
            if (result.products.length) pages.current.set(nextPage, {at: Date.now(), result});
          }
        }
      } catch {
        setError("Falha de conexão. Confira a internet e tente novamente.");
        return;
      }
      if (result.status === "error") {
        setError(fresh ? result.message : "Não foi possível carregar a página " + nextPage + ". " + result.message);
        setRetrySmallerPage(result.retrySmallerPage === true);
        return;
      }
      setSearched(true);
      setSubmitted(normalized);
      setCacheStatus(result.cacheStatus);
      setProducts(uniqueCatalogPage(shownIdentities.current,result.page,result.products));
      setLinkWorkspaceId(result.linkWorkspaceId ?? null);
      setPage(result.page);
      if (result.previewPageSize !== undefined) setPreviewPageSize(result.previewPageSize);
      if (result.pageSize !== undefined) setPageSize(result.pageSize);
      setSearchSort(result.searchSort ?? 1);
      setHasNextPage(result.hasNextPage);
      if (!fresh) requestAnimationFrame(() => results.current?.scrollIntoView({ block: "start", behavior: "auto" }));
    });
  }, [preview]);

  useEffect(() => {
    // Client mount only: prefetching or server rendering a link must not consume
    // the user's quota. The deferred call is cancelled on a StrictMode remount.
    if (!released || preview || initialLoaded.current) return;
    const timer = window.setTimeout(() => {
      if (!initialLoaded.current) loadPage(1, "", true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [released, preview, loadPage]);

  function runSearch(nextPage: number, event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (isPending) return;
    const normalized = event ? keyword.trim() : submitted;
    if (preview && !normalized) {
      setError("Digite o nome de um produto para começar.");
      return;
    }
    loadPage(nextPage, normalized, !!event, pageSize, previewPageSize, searchSort);
  }

  function showFeatured() {
    if (isPending || preview) return;
    setKeyword("");
    loadPage(1, "", true);
  }

  if (!released) {
    return (
      <section className="mt-8 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6" aria-labelledby="garimpo-search-title">
        <div>
          <p className="text-[10px] font-bold tracking-[0.15em] text-violet-700">BUSCA DE OFERTAS</p>
          <h2 id="garimpo-search-title" className="mt-1 text-lg font-semibold tracking-tight text-neutral-900">
            Busca oficial em validação
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-neutral-500">
            Estamos conferindo o acesso e os campos retornados pela API oficial da Shopee.
            A busca será apresentada aqui quando os testes de integração e os controles
            de acesso estiverem aprovados.
          </p>
        </div>
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
          <p className="text-xs leading-5 text-neutral-600">
            Nenhuma consulta será iniciada e nenhum crédito será consumido enquanto
            esta etapa permanecer em validação.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-4 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="garimpo-search-title">
      <div className="mb-4">
        <h2 id="garimpo-search-title" className="text-lg font-semibold tracking-tight text-neutral-900">Encontre produtos na Shopee</h2>
        <p className="mt-1 text-sm leading-6 text-neutral-500">{pilot ? "Pesquisar e gerar links não consome créditos. Até 50 ofertas por página." : preview ? "Consulta interna à API oficial, sem consumo de créditos. Até 12 ofertas por página." : "Pesquisar e mudar de página não consome créditos. Os limites de consultas do workspace continuam valendo."}</p>
        <p className="mt-1 text-xs leading-5 text-neutral-600">Links de afiliado exigem uma conta Shopee individual validada. Os links de produto não incluem atribuição compartilhada.</p>
      </div>
      <form onSubmit={(event) => runSearch(1, event)} className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="shopee-garimpo-keyword">Nome do produto</label>
        <input
          id="shopee-garimpo-keyword"
          name="keyword"
          type="search"
          autoComplete="off"
          disabled={isPending}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          maxLength={120}
          placeholder="Ex.: teclado, ventilador, caixa de som…"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-4 text-sm text-neutral-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
        />
        <button type="submit" disabled={isPending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60">
          {isPending ? <LoaderCircle size={17} className="motion-safe:animate-spin" /> : <Search size={17} />}
          {isPending ? "Buscando..." : "Buscar produtos"}
        </button>
      </form>

      {!preview && <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" disabled={isPending} onClick={showFeatured}
          className={"min-h-10 rounded-lg border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-violet-600 disabled:opacity-50 " + (!submitted ? "border-violet-300 bg-violet-50 text-violet-800" : "border-neutral-200 text-neutral-700 hover:border-violet-300")}>
          Produtos em destaque
        </button>
        {submitted && <span className="text-xs text-neutral-600">{searchSort === 2 ? "Busca por vendas" : "Busca por relevância"} · {submitted}</span>}
      </div>}
      <details className="mt-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
        <summary className="cursor-pointer rounded-md text-sm font-semibold text-neutral-900 focus-visible:outline-2 focus-visible:outline-violet-600">Minha seleção <span className="ml-2 font-normal text-violet-800" aria-live="polite">Favoritos: {favorites.length}/{FAVORITE_LIMIT} · Comparação: {comparison.length}/{COMPARE_LIMIT}</span></summary>
        <p className="mt-1 text-xs leading-5 text-neutral-600">Guarde até {FAVORITE_LIMIT} ofertas e compare até {COMPARE_LIMIT} de buscas diferentes. A seleção permanece nesta tela e é descartada ao sair ou atualizar. Valores registrados na consulta, sem atualização automática.</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span role="status" className="font-medium text-violet-800">Favoritos: {favorites.length}/{FAVORITE_LIMIT} · Comparação: {comparison.length}/{COMPARE_LIMIT}</span>
          {(favorites.length > 0 || comparison.length > 0) && <button type="button" className="min-h-11 text-xs font-semibold text-violet-700 hover:underline"
            onClick={() => { setFavorites([]); setComparison([]); }}>Limpar seleção</button>}
        </div>
        {favorites.length > 0 && <details open className="mt-3 rounded-lg border border-neutral-200 bg-white">
          <summary className="cursor-pointer px-3 py-3 text-sm font-semibold text-neutral-800">Favoritos ({favorites.length})</summary>
          <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
            {favorites.map(product => <li key={offerKey(product)} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-neutral-900 [overflow-wrap:anywhere]">{product.productName}</p>
                <p className="mt-1 text-xs text-neutral-500">{product.normalizedOffer.shop.name || "Loja não informada"} · {new Date(product.normalizedOffer.fetchedAt).toLocaleString("pt-BR")}</p>
              </div>
              <div className="flex flex-wrap gap-2">{actions(product, true)}
                <button type="button" aria-label={"Remover favorito " + product.productName} className="min-h-11 px-2 text-xs font-semibold text-neutral-600 hover:underline"
                  onClick={() => setFavorites(items => toggleOffer(items, product, FAVORITE_LIMIT))}>Remover</button>
              </div>
            </li>)}
          </ul>
        </details>}
        {comparison.length > 0 && <section className="mt-4 rounded-lg border border-neutral-200 bg-white p-3" aria-labelledby="compare-title">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 id="compare-title" className="text-sm font-semibold text-neutral-900">Comparação lado a lado</h4>
            <button type="button" className="min-h-11 text-xs font-semibold text-violet-700 hover:underline" onClick={() => setComparison([])}>Limpar comparação</button>
          </div>
          {comparison.length === 1 && <p className="mb-3 text-xs text-neutral-600">Selecione outra oferta para comparar.</p>}
          <div role="region" aria-label="Tabela de comparação, role horizontalmente se necessário" tabIndex={0} className="max-w-full overflow-x-auto focus-visible:outline-2 focus-visible:outline-violet-600">
            <table className="w-full table-fixed border-collapse text-left text-xs text-neutral-700" style={{minWidth: 120 + comparison.length * 180}}>
              <thead><tr><th scope="col" className="w-[120px] p-2 align-top">Indicador</th>
                {comparison.map(product => <th key={offerKey(product)} scope="col" className="border-l border-neutral-100 p-2 align-top">
                  <span className="block [overflow-wrap:anywhere] text-neutral-900">{product.productName}</span>
                  <button type="button" aria-label={"Remover da comparação " + product.productName} onClick={() => setComparison(items => toggleOffer(items, product, COMPARE_LIMIT))}
                    className="min-h-11 font-medium text-violet-700 hover:underline">Remover</button>
                </th>)}
              </tr></thead>
              <tbody>
                {([
                  ["Loja", (p: Product) => p.normalizedOffer.shop.name || "Não informado"],
                  ["Preço", (p: Product) => p.priceMin ? formatGarimpoCurrency(p.priceMin) + (p.priceMax && p.priceMax !== p.priceMin ? " – " + formatGarimpoCurrency(p.priceMax) : "") : "Não informado"],
                  ["Comissão estimada", (p: Product) => p.commission ? formatGarimpoCurrency(p.commission) : "Não informada"],
                  ["Vendas reportadas", (p: Product) => p.sales === null ? "Não informado" : p.sales.toLocaleString("pt-BR")],
                  ["Avaliação", (p: Product) => p.ratingStar === null ? "Não informada" : decimal.format(p.ratingStar)],
                  ["Consulta", (p: Product) => new Date(p.normalizedOffer.fetchedAt).toLocaleString("pt-BR")]
                ] as const).map(([label, value]) => <tr key={label} className="border-t border-neutral-100">
                  <th scope="row" className="p-2 font-medium">{label}</th>
                  {comparison.map(product => <td key={offerKey(product)} className="border-l border-neutral-100 p-2 tabular-nums [overflow-wrap:anywhere]">{value(product)}</td>)}
                </tr>)}
                <tr className="border-t border-neutral-100"><th scope="row" className="p-2 font-medium">Criar briefing</th>
                  {comparison.map(product => <td key={offerKey(product)} className="border-l border-neutral-100 p-2">
                    {studioProductName(product.productName) && <Link prefetch={false} href={studioHref(product.productName)} aria-label={"Enviar da comparação " + product.productName + " ao Estúdio"}
                      className="inline-flex min-h-11 items-center font-semibold text-violet-700 hover:underline">Abrir Estúdio</Link>}
                  </td>)}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs leading-5 text-neutral-500">Valores em reais; período de vendas não confirmado. A comparação não representa previsão de ganhos.</p>
        </section>}
      </details>

      {!preview && searched && searchSort === 2 && <p role="status" className="mt-4 text-sm text-neutral-600">A busca por relevância está instável na Shopee. Exibindo resultados relacionados, ordenados por vendas.</p>}
      {!preview && searched && pageSize === 10 && <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">A Shopee recusou a consulta com 50 ofertas. Esta navegação usa até 10 por página até você iniciar uma nova busca.</p>}
      {preview && searched && previewPageSize === 1 && <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">A Shopee apresentou instabilidade na consulta maior. Esta busca usa uma oferta por página, mantendo a mesma paginação. Você pode continuar selecionando e comparando ofertas de outras páginas.</p>}
      {accountFavorites && accountMessage && <p role="status" className="mt-3 text-sm text-neutral-700">{accountMessage}</p>}
      {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

      {!searched && !error && !preview && <div role="status" className="mt-5 rounded-xl bg-neutral-50 p-5 text-sm text-neutral-600">Carregando produtos {submitted ? "da busca" : "em destaque"}…</div>}
      {!preview && error && retrySmallerPage && <button type="button" disabled={isPending} onClick={() => loadPage(1, submitted, true, 10, undefined, searchSort, true)} className="mt-3 min-h-11 rounded-lg border border-violet-200 px-3 text-sm font-semibold text-violet-700">Reiniciar na página 1 com 10 ofertas</button>}
      {error && !searched && <button type="button" disabled={isPending} onClick={() => loadPage(1, submitted, true)} className="mt-3 min-h-11 rounded-lg border border-violet-200 px-3 text-sm font-semibold text-violet-700">Tentar novamente</button>}
      {searched && !isPending && products.length === 0 && (
        <p className="mt-5 rounded-xl bg-neutral-50 px-4 py-5 text-sm text-neutral-600">{submitted ? "Nenhuma oferta relevante nesta página. " : "Nenhum destaque nesta página. "}{hasNextPage ? "Avance para a próxima página ou refine a pesquisa." : "Tente outro termo de pesquisa."}</p>
      )}

      {products.length > 0 && (
        <div ref={results} className="mt-6 scroll-mt-24" aria-busy={isPending}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 break-words">
            <h3 className="min-w-0 text-sm font-semibold text-neutral-800 [overflow-wrap:anywhere]"><span aria-live="polite">{visible.length} de {products.length} {submitted ? "ofertas para “" + submitted + "”" : "produtos em destaque"}</span></h3>
            <span className="text-xs text-neutral-500">Página {page} · Até {preview ? previewPageSize : pageSize} ofertas</span>
          </div>
          {primary && <p className="mb-2 text-xs text-neutral-500">Última atualização: {new Date(primary.normalizedOffer.fetchedAt).toLocaleString("pt-BR")} · {cacheStatus === "stale" ? "Ofertas salvas; Shopee temporariamente indisponível. Confira preço e disponibilidade." : cacheStatus === "saved" ? "Ofertas salvas" : "Dados da Shopee"} · Valores em reais (API brasileira)</p>}
          {partnerCount > 0 && <p role="status" className="mb-3 text-xs text-neutral-600">{primary ? "Catálogo complementado" : "Catálogo alternativo"} · {partnerCount} {partnerCount === 1 ? "oferta parceira" : "ofertas parceiras"}. Confira preço e disponibilidade; comissão, vendas e links de afiliado não informados. A data de cada consulta aparece na oferta.</p>}
          <details className="mb-4 rounded-xl border border-neutral-200">
            <summary className="cursor-pointer rounded-md px-4 py-3 text-sm font-semibold text-neutral-900 focus-visible:outline-2 focus-visible:outline-violet-600">Filtros da página</summary>
            <div className="flex items-center justify-end gap-3 px-4">
              <button type="button" className="min-h-9 text-xs font-semibold text-violet-700 hover:underline" onClick={() => {
                setCriteria(blankCriteria); setOnlyGoals(false); setRated(false); setOrder("source");
              }}>Limpar tudo</button>
            </div>
            <div className="grid grid-cols-2 gap-3 p-4 pt-2 lg:grid-cols-4">
              {field("minimum")}{field("maximum")}{field("sales")}{field("commission")}
            </div>
            <p className="px-4 pb-4 text-xs text-neutral-500">A faixa usa o preço inicial de cada oferta. Filtros ativos excluem ofertas sem o dado solicitado. Filtros e ordenação usam os valores originais, antes do arredondamento.</p>
            <details className="rounded-b-xl border-t border-violet-100 bg-violet-50/60">
              <summary className="cursor-pointer p-4 text-sm font-semibold text-violet-800">Simular rentabilidade</summary>
              <div className="px-4 pb-4">
                <p className="mb-3 text-xs leading-5 text-neutral-600">Simule uma oferta por vez. Informe todos os custos em reais e conte apenas vendas que gerariam comissão para você. Não usamos as vendas da loja para projetar seu resultado.</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {field("spend")}{field("conversions")}{field("target")}
                </div>
                <p className="mt-3 text-xs leading-5 text-neutral-600">Resultado = comissão por venda × vendas previstas − custo total. Retorno = resultado ÷ custo. O cálculo usa os valores originais, antes do arredondamento.</p>
                {analysis.incomplete && <p className="mt-2 text-xs text-violet-800">Preencha custo total e vendas previstas para comparar as ofertas.</p>}
                {scenario && <label className="mt-3 flex items-center gap-2 text-sm font-medium text-violet-900">
                  <input type="checkbox" checked={onlyGoals} onChange={e=>setOnlyGoals(e.target.checked)} className="accent-violet-700" />
                  Mostrar só ofertas com lucro positivo que atingem a meta ({goals.length})
                </label>}
              </div>
            </details>
          </details>
          {analysis.error && <p role="alert" className="mb-3 text-sm text-rose-700">{analysis.error}</p>}
          {scenario && <p role="status" className="mb-4 text-sm text-violet-800">{goals.length} de {filtered.length} ofertas com resultado positivo dentro da meta · Simulação por oferta</p>}
          <div className="mb-4 flex flex-wrap items-center gap-4 text-sm text-neutral-700">
            <label className="flex flex-wrap items-center gap-2">Ordenar nesta página
              <select className="max-w-full rounded-lg border border-neutral-200 bg-white p-2" value={order} onChange={e => setOrder(e.target.value)}>
                <option value="source">{submitted ? (searchSort === 2 ? "Vendas (ordem da Shopee)" : "Relevância da busca") : "Destaques da Shopee"}</option>
                <option value="sales">Mais vendidos</option>
                <option value="price">Menor preço</option>
                <option value="commission">Maior comissão por venda</option>
              </select>
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-violet-700" checked={rated} onChange={e => setRated(e.target.checked)} />Avaliação ≥ 4</label>
          </div>
          {!analysis.error && !visible.length && <p className="mb-4 text-sm text-neutral-600">Nenhuma oferta atende aos filtros nesta página. Ajuste os critérios ou avance para outra página.</p>}
          <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
            {visible.map((product, index) => (
              <article key={[product.itemId, product.normalizedOffer.shop.externalId, index].join("-")} className="flex flex-col gap-4 p-4 transition-colors hover:bg-violet-50/30 md:flex-row md:items-center md:justify-between">
                {product.imageUrl && /^https:\/\/(?:[\w-]+\.)*(?:susercontent\.com|shopee\.com\.br|shopee\.io)\//i.test(product.imageUrl) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="" loading="lazy" referrerPolicy="no-referrer" width={104} height={104} src={product.imageUrl}
                    onError={event => { event.currentTarget.hidden = true; }}
                    className="size-24 shrink-0 rounded-xl bg-neutral-50 object-contain" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="mb-1 text-xs font-medium text-violet-700">{product.normalizedOffer.shop.name || (product.normalizedOffer.source.channel === "approved_partner_api" ? "Catálogo parceiro" : "Loja não informada")}</p>
                  {product.normalizedOffer.source.channel === "approved_partner_api" && <p className="mb-1 text-xs text-neutral-600">{product.normalizedOffer.source.operation === "lomadeeCampaignOffer" ? "Lomadee · campanha promocional (preço e estoque não confirmados)" : product.normalizedOffer.source.operation === "lomadeeProductSearch" ? "Lomadee" : "Fonte parceira"} · {new Date(product.normalizedOffer.fetchedAt).toLocaleString("pt-BR")}</p>}
                  <h4 className="text-sm font-semibold leading-5 text-neutral-900 [overflow-wrap:anywhere]">{product.productName}</h4>
                  <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-2 text-xs text-neutral-600 tabular-nums">
                    {product.priceMin && <span>Preço <strong className="block text-base text-neutral-900">{formatGarimpoCurrency(product.priceMin)}{product.priceMax && product.priceMax !== product.priceMin ? " – " + formatGarimpoCurrency(product.priceMax) : ""}</strong></span>}
                    {product.commission && <span>Comissão máxima estimada <strong className="block text-base text-emerald-700">{formatGarimpoCurrency(product.commission)}</strong></span>}
                    {product.sales !== null && <span>Vendas reportadas <strong className="block text-base text-neutral-900">{product.sales.toLocaleString("pt-BR")}</strong></span>}
                    {product.ratingStar !== null && <span>Avaliação <strong className="block text-base text-neutral-900">{decimal.format(product.ratingStar)}</strong></span>}
                  </div>
                  {scenario && <Projection value={estimates.get(product) ?? null} />}
                  {product.opportunityScore !== null && (
                    <div className="mt-3 rounded-lg border border-violet-100 bg-violet-50/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-violet-900">
                          Índice experimental: {product.opportunityScore}/100
                        </p>
                        <span className="text-[11px] text-violet-700">
                          Confiança {confidenceLabels[product.opportunityScoreConfidence]} · cobertura {product.opportunityScoreCoverage}%
                        </span>
                      </div>
                      <details className="mt-2 text-xs text-neutral-600">
                        <summary className="cursor-pointer font-medium text-violet-700">
                          Ver composição da pontuação
                        </summary>
                        <ul className="mt-2 space-y-1">
                          {product.opportunityScoreReasons.map((reason) => (
                            <li key={reason.metric} className="flex flex-wrap justify-between gap-2">
                              <span>{reason.label}: {reason.value}</span>
                              <span>{reason.points}/{reason.maxPoints} pontos</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </div>
                  )}
                  <div className="mt-3">{actions(product)}</div>
                  <details className="mt-3 text-xs text-neutral-500">
                    <summary className="cursor-pointer font-medium text-neutral-600">
                      Origem e limitações dos dados
                    </summary>
                    <div className="mt-2 space-y-1 leading-5">
                      <p>Fonte: {product.normalizedOffer.source.channel === "approved_partner_api" ? (product.normalizedOffer.source.operation === "lomadeeCampaignOffer" ? "Lomadee · campanha promocional" : product.normalizedOffer.source.operation === "lomadeeProductSearch" ? "Lomadee · catálogo parceiro" : "Catálogo parceiro") : "Shopee Affiliate Open API"} · {product.normalizedOffer.source.operation}</p>
                      <p>Consulta realizada: {new Date(product.normalizedOffer.fetchedAt).toLocaleString("pt-BR")}</p>
                      {product.normalizedOffer.commission.rate.value !== null && <p>Taxa máxima de comissão: {decimal.format(product.normalizedOffer.commission.rate.value)}%</p>}
                      {product.normalizedOffer.offerPeriod.startAt && <p>Início da oferta: {new Date(product.normalizedOffer.offerPeriod.startAt).toLocaleString("pt-BR")}</p>}
                      {product.normalizedOffer.offerPeriod.endAt && <p>Fim da oferta: {new Date(product.normalizedOffer.offerPeriod.endAt).toLocaleString("pt-BR")}</p>}
                      <p>O período das vendas não foi confirmado. Os valores não representam uma previsão de ganhos.</p>
                      <p>A moeda local é BRL. A escala da avaliação não foi explicitada no contrato.</p>
                      <p>Quantidade de afiliados concorrentes não está presente nesta consulta.</p>
                    </div>
                  </details>
                  {product.sales === null && !product.commissionRate && !product.commission && (
                    <p className="mt-2 text-xs text-neutral-400">Dados de vendas e comissão não informados nesta oferta.</p>
                  )}
                </div>
                {(product.offerLink || product.productLink) && (
                  <a href={product.offerLink || product.productLink} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-violet-200 px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50">
                    {product.offerLink ? "Ver oferta" : "Ver produto"} <ExternalLink size={14} />
                  </a>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
      {searched && <nav aria-label="Paginação do Garimpo" className="mt-4 flex items-center justify-between gap-3">
            <button type="button" disabled={isPending || page <= 1} onClick={() => runSearch(page - 1)} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-neutral-600 hover:bg-neutral-100 disabled:opacity-40">
              <ChevronLeft size={15} /> Anterior
            </button>
            <span className="text-sm font-semibold text-neutral-700">Página {page}</span>
            <button type="button" disabled={isPending || !hasNextPage} onClick={() => runSearch(page + 1)} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-neutral-600 hover:bg-neutral-100 disabled:opacity-40">
              Próxima <ChevronRight size={15} />
            </button>
          </nav>}
      <p className="mt-4 text-[11px] leading-5 text-neutral-400">Valores em reais; a janela de vendas não foi confirmada. Comissões são estimativas.</p>
    </section>
  );
}

function Projection({value}: {value: ReturnType<typeof simulate>}) {
  if (!value) return <p className="mt-3 text-xs text-neutral-600">Sem comissão informada para simular.</p>;
  return (
    <div className="mt-4 rounded-xl bg-neutral-50 p-3 text-xs text-neutral-600">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Simulação</span>
        {value.meetsGoal && <span className="rounded-full bg-emerald-100 px-2 py-1 font-semibold text-emerald-900">Meta atingida</span>}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-3 tabular-nums xl:grid-cols-4 [&_dd]:break-words [&_dd]:font-semibold">
        <div><dt>Comissão total</dt><dd>{formatGarimpoCurrency(value.revenue)}</dd></div>
        <div><dt>Resultado</dt><dd className={value.net < 0 ? "text-rose-700" : "text-neutral-900"}>{formatGarimpoCurrency(value.net)}</dd></div>
        <div><dt>Retorno (ROI)</dt><dd>{value.roi === null ? "Sem custo" : decimal.format(value.roi) + "%"}</dd></div>
        <div><dt>Vendas para cobrir custos</dt><dd>{value.breakEven === null ? "Inviável" : decimal.format(value.breakEven)}</dd></div>
      </dl>
    </div>
  );
}

function ShopeeLinkButton({workspaceId, shopId, itemId}: {workspaceId:string; shopId:string; itemId:string}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ShopeeLinkResult | null>(null);
  const [copied, setCopied] = useState(false);
  return <div className="flex min-w-0 flex-wrap items-center gap-2">
    {result?.status !== "success" && <button type="button" disabled={pending}
      className="min-h-11 rounded-lg border border-violet-200 px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50 focus-visible:outline-2 focus-visible:outline-violet-600 disabled:opacity-50"
      onClick={() => startTransition(async () => {
        setResult(null);
        try { setResult(await generateShopeeProductLink({workspaceId,shopId,itemId})); }
        catch { setResult({status:"error",message:"Não foi possível gerar o link. Tente novamente."}); }
      })}>{pending ? "Gerando..." : "Gerar link de afiliado"}</button>}
    {result?.status === "success" && <>
      <a href={result.url} target="_blank" rel="noopener noreferrer" className="break-all text-xs font-semibold text-violet-700 underline">{result.url}</a>
      <button type="button" className="min-h-11 rounded-lg border border-violet-200 px-3 text-xs font-semibold text-violet-700 focus-visible:outline-2 focus-visible:outline-violet-600"
        onClick={async () => { try { await navigator.clipboard.writeText(result.url); setCopied(true); } catch { setCopied(false); } }}>Copiar link</button>
      {copied && <span role="status" className="text-xs text-emerald-800">Copiado.</span>}
    </>}
    {result?.status === "error" && <span role="status" className="text-xs text-neutral-700">{result.message}</span>}
  </div>;
}
