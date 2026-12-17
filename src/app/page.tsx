import Link from "next/link";
import { ArrowRight, BarChart3, Compass, Layers3, Sparkles, Store, Users } from "lucide-react";
import { MARKETPLACES } from "@/lib/marketplaces";

const hubs = [
  {
    href: "/seller",
    name: "Luminar Seller",
    eyebrow: "Para quem vende",
    description: "Encontre produtos, acompanhe o mercado e tome decisões melhores sobre preço, concorrência e rentabilidade.",
    action: "Conhecer o Seller",
    icon: Store,
    features: ["Garimpo e inteligência de mercado", "Concorrência e precificação", "Produtos e desempenho"]
  },
  {
    href: "/affiliate",
    name: "Luminar Afiliado",
    eyebrow: "Para quem divulga",
    description: "Descubra oportunidades, compare comissões e organize sua operação de conteúdo e divulgação.",
    action: "Conhecer o Afiliado",
    icon: Users,
    features: ["Oportunidades multimarketplace", "Links e campanhas", "Criação de conteúdo com IA"]
  }
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-white text-neutral-950">
      <header className="border-b border-neutral-200/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link href="/" aria-label="Luminar, página inicial" className="text-[25px] font-semibold tracking-[-0.07em]">
            luminar<span className="text-violet-600">.</span>
          </Link>
          <nav aria-label="Acesso à conta" className="flex items-center gap-3"><Link href="/login" className="text-sm font-medium text-neutral-600 hover:text-neutral-950">Entrar</Link><Link href="/register" className="inline-flex min-h-10 items-center rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-violet-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700">Criar conta</Link></nav>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 pb-16 pt-14 sm:px-8 sm:pt-20">
        <section className="max-w-3xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-100 bg-violet-50/70 px-3 py-1.5 text-xs font-medium text-violet-800">
            <Sparkles size={14} aria-hidden="true" />
            Inteligência multimarketplace
          </div>
          <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-[-0.055em] sm:text-5xl md:text-[58px]">
            Mais clareza para encontrar oportunidades e crescer.
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-neutral-600 sm:text-lg sm:leading-8">
            Uma plataforma. Dois ambientes especializados. Ferramentas inteligentes para quem vende e para quem divulga produtos.
          </p>
        </section>

        <section className="mt-12 grid gap-4 md:mt-16 md:grid-cols-2" aria-labelledby="hubs-heading">
          <div className="sr-only" id="hubs-heading">Escolha seu ambiente</div>
          {hubs.map((hub) => {
            const Icon = hub.icon;
            return (
              <article key={hub.href} className="group flex min-h-[300px] flex-col rounded-2xl border border-neutral-200 bg-white p-6 transition-colors hover:border-violet-200 sm:p-8">
                <div className="flex items-center justify-between">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-neutral-100 text-neutral-800">
                    <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="text-xs font-medium text-neutral-400">{hub.eyebrow}</span>
                </div>
                <h2 className="mt-7 text-2xl font-semibold tracking-tight">{hub.name}</h2>
                <p className="mt-3 max-w-md text-sm leading-6 text-neutral-600">{hub.description}</p>
                <ul className="mt-5 space-y-2">
                  {hub.features.map((feature) => (
                    <li key={feature} className="flex items-center gap-2 text-sm text-neutral-500">
                      <span className="size-1.5 rounded-full bg-violet-500" aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link href={hub.href} className="mt-8 inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-violet-700 outline-offset-4 hover:text-violet-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600">
                  {hub.action}
                  <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </article>
            );
          })}
        </section>

        <section className="mt-16 border-t border-neutral-200 pt-8 sm:mt-20" aria-labelledby="marketplaces-heading">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-400">Um só lugar</p>
              <h2 id="marketplaces-heading" className="mt-2 text-xl font-semibold tracking-tight">Marketplaces no nosso radar</h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-neutral-500">A disponibilidade de cada recurso depende das integrações e permissões de cada plataforma.</p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            {MARKETPLACES.map((marketplace) => (
              <div key={marketplace.name} className="inline-flex items-center gap-2.5 rounded-xl border border-neutral-200 px-3.5 py-2.5">
                <span className="flex size-7 items-center justify-center rounded-lg text-xs font-bold" style={{ backgroundColor: marketplace.accent, color: marketplace.id === "mercado-livre" || marketplace.id === "shein" ? "#171717" : "#ffffff" }}>
                  {marketplace.id === "shein" ? "SH" : marketplace.name.charAt(0)}
                </span>
                <span className="text-sm font-medium text-neutral-700">{marketplace.name}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12 grid gap-4 rounded-2xl bg-neutral-50 p-6 sm:grid-cols-3 sm:p-8">
          <div className="flex gap-3">
            <Compass size={19} className="mt-0.5 shrink-0 text-violet-700" aria-hidden="true" />
            <div><h3 className="text-sm font-semibold">Descobrir</h3><p className="mt-1 text-sm leading-5 text-neutral-500">Encontre oportunidades com contexto.</p></div>
          </div>
          <div className="flex gap-3">
            <BarChart3 size={19} className="mt-0.5 shrink-0 text-violet-700" aria-hidden="true" />
            <div><h3 className="text-sm font-semibold">Entender</h3><p className="mt-1 text-sm leading-5 text-neutral-500">Transforme dados em decisões.</p></div>
          </div>
          <div className="flex gap-3">
            <Layers3 size={19} className="mt-0.5 shrink-0 text-violet-700" aria-hidden="true" />
            <div><h3 className="text-sm font-semibold">Organizar</h3><p className="mt-1 text-sm leading-5 text-neutral-500">Trabalhe em ambientes especializados.</p></div>
          </div>
        </section>

        <footer className="mt-16 flex flex-col gap-2 border-t border-neutral-200 pt-6 text-xs text-neutral-400 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} Luminar. Uma experiência em evolução.</span>
          <span>Inteligência para vender e crescer.</span>
        </footer>
      </div>
    </main>
  );
}
