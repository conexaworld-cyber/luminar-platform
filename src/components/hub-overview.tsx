import Link from "next/link";
import {
  ArrowRight, ArrowUpRight, BarChart3, Boxes, CircleCheck, Clock3,
  Image, Package, ShoppingCart, Sparkles, Store, Wallet
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getMarketplacesForHub, type HubId } from "@/lib/marketplaces";
import { WorkspaceShell } from "@/components/workspace-shell";

type HubModule = { id: string; title: string; description: string; icon: LucideIcon; href?: string };

const hubContent: Record<HubId, { title: string; intro: string; description: string; modules: HubModule[] }> = {
  seller: {
    title: "Luminar Seller",
    intro: "Inteligência para quem vende.",
    description: "Organize o catálogo da sua operação Shopee e prepare seus produtos para publicação após a conexão oficial.",
    modules: [
      { id: "products", title: "Produtos", description: "Catálogo centralizado, organização e informações dos seus anúncios.", icon: Package, href: "/seller/products" },
      { id: "orders", title: "Pedidos", description: "Acompanhamento operacional conforme os dados liberados por cada marketplace.", icon: ShoppingCart },
      { id: "intelligence", title: "Inteligência", description: "Indicadores, concorrência e análises baseadas em fontes verificadas.", icon: BarChart3 }
    ]
  },
  affiliate: {
    title: "Luminar Afiliado",
    intro: "Oportunidades para quem divulga.",
    description: "Descubra produtos, organize campanhas e prepare conteúdos para uma operação de afiliados mais eficiente.",
    modules: [
      { id: "campaigns", title: "Campanhas", description: "Organização de campanhas, links e atividades de divulgação.", icon: Wallet },
      { id: "content", title: "Conteúdo", description: "Área de trabalho para imagens, vídeos e materiais de divulgação.", icon: Image }
    ]
  }
};

function StatusCard({ icon: Icon, label, value, detail }: { icon: LucideIcon; label: string; value: string; detail: string }) {
  return (
    <article className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-neutral-500">{label}</span>
        <span className="flex size-9 items-center justify-center rounded-xl bg-neutral-50 text-neutral-500">
          <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-4 text-lg font-semibold tracking-tight text-neutral-900">{value}</p>
      <p className="mt-1 text-xs leading-5 text-neutral-500">{detail}</p>
    </article>
  );
}

function ModuleCard({ module }: { module: HubModule }) {
  const Icon = module.icon;
  return (
    <article id={module.id} className="scroll-mt-24 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
          <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-medium text-neutral-500">
          <Clock3 size={12} aria-hidden="true" />
          {module.href ? "Primeira versão" : "Em desenvolvimento"}
        </span>
      </div>
      <h3 className="mt-5 text-base font-semibold text-neutral-900">{module.title}</h3>
      <p className="mt-2 min-h-12 text-sm leading-6 text-neutral-500">{module.description}</p>
      {module.href ? (
        <Link href={module.href} className="mt-4 inline-flex min-h-9 items-center gap-1.5 border-t border-neutral-100 pt-3 text-sm font-semibold text-violet-700 hover:text-violet-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-600">
          Abrir catálogo
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      ) : (
        <p className="mt-4 border-t border-neutral-100 pt-3 text-xs leading-5 text-neutral-400">
          Este módulo será habilitado após a implementação e validação das respectivas fontes e operações.
        </p>
      )}
    </article>
  );
}

export function HubOverview({ hub }: { hub: HubId }) {
  const content = hubContent[hub];
  const marketplaces = getMarketplacesForHub(hub);
  const isAffiliate = hub === "affiliate";

  return (
    <WorkspaceShell hub={hub}>
      <main className="mx-auto w-full max-w-[1440px] space-y-9 px-4 py-7 sm:px-6 sm:py-9 lg:px-9 lg:py-10">
        <section id="overview" className="scroll-mt-24">
          <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
            <div className="max-w-3xl">
              <div className="mb-3 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-700">
                <span className="size-1.5 rounded-full bg-violet-600" aria-hidden="true" />
                {isAffiliate ? "Hub de afiliados" : "Hub de vendedores"}
              </div>
              <h1 className="text-3xl font-semibold tracking-[-0.045em] text-neutral-950 sm:text-4xl">{content.title}</h1>
              <p className="mt-3 text-lg font-medium text-neutral-700">{content.intro}</p>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-500">{content.description}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2 self-start rounded-full border border-violet-100 bg-white px-3 py-2 text-xs font-medium text-violet-800 xl:self-auto">
              <Sparkles size={14} aria-hidden="true" />
              Prévia da plataforma
            </div>
          </div>
        </section>

        <section aria-label="Status do ambiente" className="rounded-2xl border border-violet-100 bg-[linear-gradient(110deg,#f5f3ff_0%,#ffffff_72%)] p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-violet-700 shadow-sm ring-1 ring-violet-100">
              <Sparkles size={19} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-neutral-900">Seu ambiente está sendo preparado</h2>
                <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-violet-800">Prévia</span>
              </div>
              <p className="mt-1.5 max-w-3xl text-sm leading-6 text-neutral-600">
                O primeiro lançamento da Luminar será concentrado em Shopee Afiliados e Shopee Vendedores. Os outros marketplaces aparecem apenas como Em breve e permanecem bloqueados.
              </p>
            </div>
            <Link href="#marketplaces" className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 self-start rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700">
              Ver marketplaces
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section aria-label="Situação operacional" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <StatusCard icon={Store} label="Conexões" value="Aguardando configuração" detail="Nenhum conector foi apresentado como conectado." />
          <StatusCard icon={Boxes} label="Fontes de dados" value="Aguardando autorização" detail="Os dados serão carregados de fontes oficiais validadas." />
          <StatusCard icon={CircleCheck} label="Módulos" value="Evolução em andamento" detail="Os recursos serão liberados após implementação e testes." />
        </section>

        <section id="marketplaces" className="scroll-mt-24" aria-labelledby="marketplaces-title">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">Canais de operação</p>
              <h2 id="marketplaces-title" className="mt-1.5 text-xl font-semibold tracking-tight text-neutral-950">Escolha um marketplace</h2>
              <p className="mt-1 text-sm text-neutral-500">No lançamento inicial, somente Shopee terá acesso aos módulos do marketplace.</p>
            </div>
            <span className="text-xs text-neutral-400">{marketplaces.length} canais no catálogo</span>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {marketplaces.map((marketplace) => {
              const isShopeeAffiliate = isAffiliate && marketplace.id === "shopee";
              return (
                <article key={marketplace.id} className="rounded-2xl border border-neutral-200 bg-white p-5 transition-colors hover:border-neutral-300">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex size-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                        style={{ backgroundColor: marketplace.accent, color: marketplace.id === "mercado-livre" || marketplace.id === "shein" ? "#171717" : "#ffffff" }}
                        aria-hidden="true"
                      >
                        {marketplace.id === "shein" ? "SH" : marketplace.name.charAt(0)}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-neutral-900">{marketplace.name}</h3>
                        <p className="mt-0.5 text-xs text-neutral-500">Canal de operação</p>
                      </div>
                    </div>
                    <span className="mt-1 size-2 shrink-0 rounded-full bg-neutral-300" aria-label="Não conectado" />
                  </div>
                  <div className="mt-4 border-t border-neutral-100 pt-3">
                    {marketplace[hub].launchAccess === "coming_soon" ? (
                      <>
                        <span className="inline-flex rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-semibold text-neutral-600">
                          Em breve
                        </span>
                        <p className="mt-2 text-xs leading-5 text-neutral-500">
                          Disponibilidade bloqueada no primeiro lançamento, que será focado na Shopee.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-semibold text-neutral-700">{marketplace[hub].label}</p>
                        <p className="mt-1 text-xs leading-5 text-neutral-500">{marketplace[hub].detail}</p>
                      </>
                    )}
                  </div>
                  {marketplace.id === "shopee" && hub === "affiliate" && (
                    <Link href="/affiliate/shopee/garimpo" className="mt-4 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-violet-700 hover:text-violet-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-600">
                      Abrir prévia do Garimpo
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  )}
                  {marketplace.id === "shopee" && hub === "seller" && (
                    <Link href="/seller/products" className="mt-4 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-violet-700 hover:text-violet-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-600">
                      Abrir catálogo Seller
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="modules-title">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">Seu espaço de trabalho</p>
            <h2 id="modules-title" className="mt-1.5 text-xl font-semibold tracking-tight text-neutral-950">
              {isAffiliate ? "Ferramentas do Afiliado" : "Operação do Seller"}
            </h2>
            <p className="mt-1 text-sm text-neutral-500">Acesse a estrutura dos módulos que estão sendo construídos para este ambiente.</p>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {content.modules.map((module) => <ModuleCard key={module.id} module={module} />)}
          </div>
        </section>

        <footer className="flex flex-col gap-2 border-t border-neutral-200 py-5 text-xs leading-5 text-neutral-400 sm:flex-row sm:items-center sm:justify-between">
          <span>Luminar · Muita capacidade por trás. Pouca complexidade na frente.</span>
          <span>Prévia de interface. Nenhuma métrica operacional é simulada.</span>
        </footer>
      </main>
    </WorkspaceShell>
  );
}
