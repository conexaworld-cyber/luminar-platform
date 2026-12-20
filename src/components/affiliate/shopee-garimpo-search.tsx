"use client";

import { FormEvent, useState, useTransition } from "react";
import { Search, LoaderCircle, ExternalLink, ChevronLeft, ChevronRight } from "lucide-react";
import { previewShopeeOffers, searchShopeeGarimpo, type ShopeeGarimpoSearchResult } from "@/app/actions/shopee-garimpo";

type Product = Extract<ShopeeGarimpoSearchResult, { status: "success" }>["products"][number];
const confidenceLabels: Record<Product["opportunityScoreConfidence"], string> = {
  high: "alta",
  medium: "média",
  low: "baixa",
  insufficient: "insuficiente"
};

export function ShopeeGarimpoSearch({ released, preview = false }: { released: boolean; preview?: boolean }) {
  const [keyword, setKeyword] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const [submitted, setSubmitted] = useState("");
  const [order, setOrder] = useState("source");
  const [rated, setRated] = useState(false);
  const visible = products.filter((p) => !rated || (p.ratingStar ?? 0) >= 4);
  if (order === "sales") visible.sort((a,b) => (b.sales ?? -1) - (a.sales ?? -1));
  if (order === "price") visible.sort((a,b) =>
    (a.normalizedOffer.pricing.min.value ?? Infinity) - (b.normalizedOffer.pricing.min.value ?? Infinity));
  if (order === "commission") visible.sort((a,b) =>
    (b.normalizedOffer.commission.perSale.value ?? -1) - (a.normalizedOffer.commission.perSale.value ?? -1));

  function runSearch(nextPage: number, event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const normalized = event ? keyword.trim() : submitted;
    if (!normalized) {
      setError("Digite o nome de um produto para começar.");
      return;
    }

    setError("");
    startTransition(async () => {
      let result: ShopeeGarimpoSearchResult;
      try {
        const search = preview ? previewShopeeOffers : searchShopeeGarimpo;
        result = await search({ keyword: normalized, page: nextPage });
      } catch {
        setError("Falha de conexão. Confira a internet e tente novamente.");
        return;
      }
      setSearched(true);
      if (result.status === "error") {

        setError(result.message);
        return;
      }
      setSubmitted(normalized);
      setProducts(result.products);
      setPage(result.page);
      setHasNextPage(result.hasNextPage);
    });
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
    <section className="mt-8 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="garimpo-search-title">
      <div className="mb-4">
        <p className="text-[10px] font-bold tracking-[0.15em] text-violet-700">BUSCA DE OFERTAS</p>
        <h2 id="garimpo-search-title" className="mt-1 text-lg font-semibold tracking-tight text-neutral-900">Encontre produtos na Shopee</h2>
        <p className="mt-1 text-sm leading-6 text-neutral-500">{preview ? "Consulta interna à API oficial, sem consumo de créditos. Até 12 ofertas por página." : "A consulta só acontece após validar sua sessão e seu workspace."}</p>
      </div>
      <form onSubmit={(event) => runSearch(1, event)} className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="shopee-garimpo-keyword">Nome do produto</label>
        <input
          id="shopee-garimpo-keyword"
          disabled={isPending}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          maxLength={120}
          placeholder="Ex.: fone bluetooth, cadeira de escritório..."
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-4 text-sm text-neutral-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
        />
        <button type="submit" disabled={isPending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60">
          {isPending ? <LoaderCircle size={17} className="animate-spin" /> : <Search size={17} />}
          {isPending ? "Buscando..." : "Buscar produtos"}
        </button>
      </form>

      {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

      {searched && !error && !isPending && products.length === 0 && (
        <p className="mt-5 rounded-xl bg-neutral-50 px-4 py-5 text-sm text-neutral-600">Nenhuma oferta foi retornada para essa busca.</p>
      )}

      {products.length > 0 && (
        <div className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-neutral-800"><span aria-live="polite">{visible.length} de {products.length} ofertas para “{submitted}”</span></h3>
            <span className="text-xs text-neutral-500">Página {page}</span>
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-4 text-sm text-neutral-700">
            <label>Ordenar nesta página
              <select className="ml-2 rounded-lg border border-neutral-200 bg-white p-2" value={order} onChange={e => setOrder(e.target.value)}>
                <option value="source">Ordem original</option>
                <option value="sales">Mais vendidos</option>
                <option value="price">Menor preço</option>
                <option value="commission">Maior comissão por venda</option>
              </select>
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-violet-700" checked={rated} onChange={e => setRated(e.target.checked)} />Avaliação ≥ 4</label>
          </div>
          {!visible.length && <p className="mb-4 text-sm text-neutral-600">Nenhuma oferta com essa avaliação nesta página. Desmarque o filtro ou mude de página.</p>}
          <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
            {visible.map((product, index) => (
              <article key={[product.itemId, product.normalizedOffer.shop.externalId, index].join("-")} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                {product.imageUrl && /^https:\/\/(?:[\w-]+\.)*(?:susercontent\.com|shopee\.com\.br|shopee\.io)\//i.test(product.imageUrl) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="" loading="lazy" referrerPolicy="no-referrer" width={104} height={104} src={product.imageUrl}
                    onError={event => { event.currentTarget.hidden = true; }}
                    className="size-24 shrink-0 rounded-xl bg-neutral-50 object-contain" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="mb-1 text-xs font-medium text-violet-700">{product.normalizedOffer.shop.name}</p>
                  <h4 className="text-sm font-semibold leading-5 text-neutral-900">{product.productName}</h4>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
                    {product.priceMin && <span>Preço informado (moeda não fornecida): {product.priceMin}{product.priceMax && product.priceMax !== product.priceMin ? ` – ${product.priceMax}` : ""}</span>}
                    {product.sales !== null && <span>Vendas reportadas: {product.sales.toLocaleString("pt-BR")}</span>}
                    {product.normalizedOffer.performance.salesPeriod.startAt && product.normalizedOffer.performance.salesPeriod.endAt && <span>Intervalo reportado: {new Date(product.normalizedOffer.performance.salesPeriod.startAt).toLocaleDateString("pt-BR")} – {new Date(product.normalizedOffer.performance.salesPeriod.endAt).toLocaleDateString("pt-BR")}</span>}
                    {product.ratingStar !== null && <span>Avaliação: {product.ratingStar}</span>}
                  </div>
                  {product.commissionRate && (
                    <p className="mt-2 text-xs font-medium text-emerald-700">
                      Taxa de comissão reportada: {product.commissionRate}
                    </p>
                  )}
                  {product.commission && (
                    <p className="mt-1 text-xs font-medium text-emerald-700">
                      Comissão estimada pela fonte (moeda não fornecida): {product.commission}
                    </p>
                  )}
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
                  <details className="mt-3 text-xs text-neutral-500">
                    <summary className="cursor-pointer font-medium text-neutral-600">
                      Origem e limitações dos dados
                    </summary>
                    <div className="mt-2 space-y-1 leading-5">
                      <p>Fonte: Shopee Affiliate Open API · {product.normalizedOffer.source.operation}</p>
                      <p>Consulta realizada: {new Date(product.normalizedOffer.fetchedAt).toLocaleString("pt-BR")}</p>
                      <p>Moeda e escala da avaliação não foram informadas neste retorno.</p>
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
          <div className="mt-4 flex items-center justify-between">
            <button type="button" disabled={isPending || page <= 1} onClick={() => runSearch(page - 1)} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-neutral-600 hover:bg-neutral-100 disabled:opacity-40">
              <ChevronLeft size={15} /> Anterior
            </button>
            <button type="button" disabled={isPending || !hasNextPage} onClick={() => runSearch(page + 1)} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-neutral-600 hover:bg-neutral-100 disabled:opacity-40">
              Próxima <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}
      <p className="mt-4 text-[11px] leading-5 text-neutral-400">Os valores são exibidos conforme retornados pela Shopee. A pontuação é experimental, depende de uma liberação separada e não estima concorrência entre afiliados.</p>
    </section>
  );
}
