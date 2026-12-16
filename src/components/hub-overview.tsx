import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CircleHelp, Layers3 } from "lucide-react";
import { getMarketplacesForHub, type HubId } from "@/lib/marketplaces";

const hubContent: Record<HubId, { title: string; intro: string; detail: string }> = {
  seller: {
    title: "Luminar Seller",
    intro: "Inteligência para quem vende.",
    detail: "Explore o mercado, entenda seus concorrentes e prepare decisões melhores para sua operação."
  },
  affiliate: {
    title: "Luminar Afiliado",
    intro: "Oportunidades para quem divulga.",
    detail: "Descubra produtos, acompanhe comissões e organize sua estratégia de divulgação."
  }
};

export function HubOverview({ hub }: { hub: HubId }) {
  const content = hubContent[hub];
  const marketplaces = getMarketplacesForHub(hub);

  return (
    <main className="min-h-screen bg-neutral-50 text-neutral-950">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="text-xl font-semibold tracking-[-0.07em]">luminar<span className="text-violet-600">.</span></Link>
          <Link href="/" className="inline-flex min-h-10 items-center gap-2 text-sm text-neutral-600 hover:text-neutral-950">
            <ArrowLeft size={16} aria-hidden="true" /> Voltar aos ambientes
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-700">Seu ambiente de trabalho</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{content.title}</h1>
          <p className="mt-3 text-lg text-neutral-700">{content.intro}</p>
          <p className="mt-2 text-sm leading-6 text-neutral-500">{content.detail}</p>
        </div>

        <section className="mt-10" aria-labelledby="marketplace-title">
          <div className="flex items-center gap-2">
            <Layers3 size={18} className="text-neutral-500" aria-hidden="true" />
            <h2 id="marketplace-title" className="text-lg font-semibold">Escolha um marketplace</h2>
          </div>
          <p className="mt-1 text-sm text-neutral-500">As ferramentas disponíveis variam de acordo com cada plataforma.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {marketplaces.map((marketplace) => {
              const opensGarimpo = hub === "affiliate" && marketplace.id === "shopee";
              const cardContent = (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold">{marketplace.name}</p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {opensGarimpo ? "Garimpo de produtos" : "Disponibilidade em validação"}
                    </p>
                  </div>
                  {opensGarimpo ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700">
                      Abrir Garimpo <ArrowUpRight size={14} aria-hidden="true" />
                    </span>
                  ) : (
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: marketplace.accent }}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );

              return opensGarimpo ? (
                <Link
                  key={marketplace.id}
                  href="/affiliate/shopee/garimpo"
                  aria-label="Abrir Garimpo da Shopee"
                  className="rounded-xl border border-violet-200 bg-white p-5 transition-colors hover:border-violet-400 hover:bg-violet-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                >
                  {cardContent}
                </Link>
              ) : (
                <article
                  key={marketplace.id}
                  className="rounded-xl border border-neutral-200 bg-white p-5"
                >
                  {cardContent}
                </article>
              );
            })}
          </div>
        </section>

        <section className="mt-10 flex max-w-2xl gap-3 rounded-xl border border-neutral-200 bg-white p-5">
          <CircleHelp size={19} className="mt-0.5 shrink-0 text-neutral-500" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold">Estamos preparando este ambiente</h2>
            <p className="mt-1 text-sm leading-6 text-neutral-500">As integrações ainda não foram conectadas. Nenhum dado de vendas, comissão ou desempenho é exibido como se fosse real.</p>
            <Link href="/" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-900">Conhecer a Luminar <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </div>
        </section>
      </div>
    </main>
  );
}
