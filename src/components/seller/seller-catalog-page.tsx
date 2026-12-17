"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Boxes, CircleAlert, Package, Search, SlidersHorizontal, Store, X } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { getMarketplacesForHub } from "@/lib/marketplaces";
import {
  filterSellerCatalogItems,
  type SellerCatalogItem,
  type SellerCatalogStatusFilter
} from "@/lib/seller-catalog";

const EMPTY_CATALOG: SellerCatalogItem[] = [];

export function SellerCatalogPage() {
  const [query, setQuery] = useState("");
  const [marketplaceId, setMarketplaceId] = useState("all");
  const [status, setStatus] = useState<SellerCatalogStatusFilter>("all");
  const marketplaces = getMarketplacesForHub("seller");

  const filters = useMemo(() => ({ query, marketplaceId, status }), [query, marketplaceId, status]);
  const filteredItems = useMemo(
    () => filterSellerCatalogItems(EMPTY_CATALOG, filters),
    [filters]
  );
  const hasActiveFilters = query.trim().length > 0 || marketplaceId !== "all" || status !== "all";

  function clearFilters() {
    setQuery("");
    setMarketplaceId("all");
    setStatus("all");
  }

  return (
    <WorkspaceShell hub="seller" activeItem="products">
      <main className="mx-auto w-full max-w-[1440px] space-y-7 px-4 py-7 sm:px-6 sm:py-9 lg:px-9 lg:py-10">
        <nav className="flex items-center gap-2 text-xs text-neutral-400" aria-label="Navegação estrutural">
          <Link href="/seller" className="hover:text-violet-700">Seller</Link>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-neutral-700">Produtos</span>
        </nav>

        <section aria-labelledby="catalog-title">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-700">
                <Package size={14} aria-hidden="true" />
                Operação do Seller
              </div>
              <h1 id="catalog-title" className="text-3xl font-semibold tracking-[-0.045em] text-neutral-950 sm:text-4xl">
                Catálogo de produtos
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-500">
                Reúna e organize os produtos dos seus canais em um só lugar. A importação será habilitada após a conexão oficial dos marketplaces.
              </p>
            </div>
            <span className="inline-flex min-h-9 items-center gap-2 self-start rounded-full border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-500 sm:self-auto">
              <span className="size-1.5 rounded-full bg-neutral-300" aria-hidden="true" />
              Catálogo em preparação
            </span>
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 sm:flex-row sm:items-start sm:p-5" aria-label="Estado das integrações">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 ring-1 ring-amber-200/80">
            <CircleAlert size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-neutral-900">Nenhum marketplace está conectado</h2>
            <p className="mt-1 text-sm leading-6 text-neutral-600">
              Esta tela já possui busca e filtros, mas ainda não recebe produtos. Não exibimos itens de demonstração como se fossem dados da sua loja.
            </p>
          </div>
          <Link
            href="/seller#marketplaces"
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 self-start text-sm font-semibold text-violet-700 hover:text-violet-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-600"
          >
            Ver marketplaces
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </section>

        <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5" aria-label="Buscar e filtrar catálogo">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_240px]">
            <label className="relative block">
              <span className="sr-only">Buscar produtos</span>
              <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar por nome ou SKU"
                className="min-h-11 w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-4 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
              />
            </label>
            <label className="flex min-h-11 items-center gap-2 rounded-xl border border-neutral-200 px-3.5 focus-within:border-violet-400 focus-within:ring-4 focus-within:ring-violet-100">
              <Store size={16} className="shrink-0 text-neutral-400" aria-hidden="true" />
              <span className="sr-only">Filtrar por marketplace</span>
              <select
                value={marketplaceId}
                onChange={(event) => setMarketplaceId(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-sm text-neutral-700 outline-none"
                aria-label="Filtrar por marketplace"
              >
                <option value="all">Todos os marketplaces</option>
                {marketplaces.map((marketplace) => (
                  <option key={marketplace.id} value={marketplace.id}>{marketplace.name}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-neutral-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por status">
              <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500">
                <SlidersHorizontal size={14} aria-hidden="true" />
                Status
              </span>
              {([
                { id: "all", label: "Todos" },
                { id: "active", label: "Ativos" },
                { id: "inactive", label: "Inativos" }
              ] as const).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={status === option.id}
                  onClick={() => setStatus(option.id)}
                  className={status === option.id
                    ? "min-h-8 rounded-lg bg-violet-50 px-3 text-xs font-semibold text-violet-800 ring-1 ring-violet-200"
                    : "min-h-8 rounded-lg px-3 text-xs font-medium text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-900"}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-8 items-center gap-1.5 self-start text-xs font-semibold text-neutral-500 hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-600 sm:self-auto"
              >
                <X size={13} aria-hidden="true" />
                Limpar filtros
              </button>
            ) : (
              <span className="text-xs text-neutral-400">Busca e filtros prontos para o catálogo conectado</span>
            )}
          </div>
        </section>

        <section aria-labelledby="results-title" aria-live="polite">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="results-title" className="text-base font-semibold text-neutral-900">Produtos</h2>
            <span className="text-xs text-neutral-400">{filteredItems.length} resultados</span>
          </div>

          {filteredItems.length > 0 ? (
            <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
              <ul className="divide-y divide-neutral-100">
                {filteredItems.map((item) => (
                  <li key={item.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-neutral-900">{item.title}</p>
                      <p className="mt-1 text-xs text-neutral-500">SKU: {item.sku}</p>
                    </div>
                    <span className="text-xs text-neutral-500">{item.marketplaceId} · {item.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white px-5 py-10 text-center sm:min-h-[340px]">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-neutral-50 text-neutral-400 ring-1 ring-neutral-200">
                {hasActiveFilters ? <Search size={21} aria-hidden="true" /> : <Boxes size={21} aria-hidden="true" />}
              </span>
              <h3 className="mt-5 text-base font-semibold text-neutral-900">
                {hasActiveFilters ? "Nenhum produto corresponde aos filtros atuais" : "Seu catálogo ainda está vazio"}
              </h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-neutral-500">
                {hasActiveFilters
                  ? "Não há produtos carregados para esta busca. Limpe os filtros ou conecte um marketplace para importar seu catálogo."
                  : "Conecte um marketplace para começar a importar e organizar seus produtos. A disponibilidade dependerá da autorização e dos recursos oficiais de cada canal."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex min-h-10 items-center justify-center rounded-lg border border-neutral-200 px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                  >
                    Limpar filtros
                  </button>
                ) : null}
                <Link
                  href="/seller#marketplaces"
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
                >
                  Ver conexões disponíveis
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </section>

        <footer className="border-t border-neutral-200 py-5 text-xs leading-5 text-neutral-400">
          O catálogo não está conectado a fontes comerciais neste ambiente. Nenhum produto foi importado ou simulado.
        </footer>
      </main>
    </WorkspaceShell>
  );
}
