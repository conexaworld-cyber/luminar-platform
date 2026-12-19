import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Layers3,
  Package,
  Sparkles,
  Store,
  Users
} from "lucide-react";
import { MARKETPLACES } from "@/lib/marketplaces";

const nextMarketplaces = MARKETPLACES.filter((marketplace) => marketplace.id !== "shopee");

export default function HomePage() {
  return (
    <main className="home-page min-h-screen bg-[#f7f6f9] text-[#17151d]">
      <section className="home-hero relative isolate overflow-hidden bg-[#171320] text-white">
        <div className="home-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="home-hero-light home-hero-light-one pointer-events-none absolute" aria-hidden="true" />
        <div className="home-hero-light home-hero-light-two pointer-events-none absolute" aria-hidden="true" />

        <header className="relative z-20 mx-auto flex w-full max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
          <Link href="/" aria-label="Luminar, página inicial" className="inline-flex items-center text-[27px] font-semibold tracking-[-0.075em] text-white">
            luminar<span className="text-[#a99cff]">.</span>
          </Link>

          <nav aria-label="Navegação principal" className="hidden items-center gap-8 text-[13px] font-medium text-white/65 md:flex">
            <Link href="#plataforma" className="transition-colors hover:text-white">Plataforma</Link>
            <Link href="#hubs" className="transition-colors hover:text-white">Ambientes</Link>
            <Link href="#marketplaces" className="transition-colors hover:text-white">Marketplaces</Link>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/login" className="inline-flex min-h-10 items-center rounded-full px-3 text-[13px] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white sm:px-4">
              Entrar
            </Link>
            <Link href="/register" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-semibold text-[#211a31] transition-transform hover:-translate-y-0.5 hover:bg-[#f1edff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:px-5">
              Criar conta
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </header>

        <div className="relative z-10 mx-auto grid w-full max-w-[1440px] items-center gap-12 px-5 pb-16 pt-14 sm:px-8 sm:pb-20 sm:pt-16 lg:min-h-[690px] lg:grid-cols-[1.02fr_.98fr] lg:gap-6 lg:px-12 lg:pb-24 lg:pt-10">
          <div className="relative z-10 max-w-[700px]">
            <div className="mb-7 inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.055] px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.19em] text-[#d5ceff] sm:text-[11px]">
              <span className="home-kicker-mark" aria-hidden="true"><Sparkles size={12} /></span>
              Inteligência comercial multimarketplace
            </div>

            <h1 className="max-w-[760px] text-[clamp(3.35rem,6.2vw,6.35rem)] font-medium leading-[0.98] tracking-[-0.075em]">
              Seu próximo passo começa com <span className="home-heading-accent">mais clareza.</span>
            </h1>

            <p className="mt-7 max-w-[560px] text-[15px] leading-7 text-white/65 sm:text-[17px] sm:leading-8">
              Uma plataforma para organizar decisões, oportunidades e operações de quem vende e de quem divulga produtos.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="#hubs" className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#a99cff] px-6 text-sm font-semibold text-[#211a31] transition-all hover:-translate-y-0.5 hover:bg-[#beb5ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                Explorar a Luminar
                <ArrowDownRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/register" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/20 px-6 text-sm font-medium text-white/80 transition-colors hover:border-white/45 hover:bg-white/[0.06] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                Começar agora
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-14 flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-white/12 pt-6 text-xs text-white/50 sm:mt-16">
              <div className="flex items-center gap-2.5">
                <span className="home-stat-mark">01</span>
                <span>Uma conta</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="home-stat-mark">02</span>
                <span>Ambientes especializados</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="home-stat-mark">↗</span>
                <span>Expansão por etapas</span>
              </div>
            </div>
          </div>

          <div className="home-visual-wrap relative mx-auto w-full max-w-[650px] lg:ml-auto lg:mr-0">
            <div className="home-visual-label flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.2em] text-white/40 sm:text-[10px]">
              <span>Arquitetura da plataforma</span>
              <span>Seller <span className="mx-1 text-white/20">/</span> Afiliado</span>
            </div>

            <div className="home-visual-stage relative mt-4" role="img" aria-label="Diagrama conceitual que conecta os ambientes Seller e Afiliado a uma única conta Luminar">
              <div className="home-visual-grid absolute inset-0" aria-hidden="true" />
              <div className="home-visual-ring home-visual-ring-outer" aria-hidden="true" />
              <div className="home-visual-ring home-visual-ring-inner" aria-hidden="true" />
              <div className="home-visual-cross home-visual-cross-horizontal" aria-hidden="true" />
              <div className="home-visual-cross home-visual-cross-vertical" aria-hidden="true" />

              <div className="home-visual-core">
                <span className="home-core-symbol">L<span>.</span></span>
                <span className="home-core-name">LUMINAR</span>
                <span className="home-core-caption">UMA CONTA</span>
              </div>

              <div className="home-visual-node home-visual-node-seller">
                <div className="flex items-center justify-between gap-3">
                  <span className="home-node-index">01 / SELLER</span>
                  <span className="home-node-icon"><Store size={16} aria-hidden="true" /></span>
                </div>
                <strong>Operação</strong>
                <span className="home-node-detail">Produtos e gestão</span>
                <div className="home-node-rule"><span /></div>
              </div>

              <div className="home-visual-node home-visual-node-affiliate">
                <div className="flex items-center justify-between gap-3">
                  <span className="home-node-index">02 / AFILIADO</span>
                  <span className="home-node-icon"><Users size={16} aria-hidden="true" /></span>
                </div>
                <strong>Oportunidades</strong>
                <span className="home-node-detail">Descoberta e divulgação</span>
                <div className="home-node-rule"><span /></div>
              </div>

              <div className="home-visual-footnote">
                <span className="home-footnote-dot" aria-hidden="true" />
                <span>Estrutura de produto em evolução</span>
              </div>
            </div>
            <p className="mt-3 text-center text-[10px] tracking-wide text-white/35">Dois espaços de trabalho. Uma experiência integrada.</p>
          </div>
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-[1440px] items-center justify-between border-t border-white/10 px-5 py-4 text-[10px] uppercase tracking-[0.18em] text-white/35 sm:px-8 lg:px-12">
          <span>Clareza para decidir. Estrutura para crescer.</span>
          <a href="#plataforma" className="hidden items-center gap-2 transition-colors hover:text-white/70 sm:inline-flex">
            Conheça a plataforma <ArrowDownRight size={13} aria-hidden="true" />
          </a>
          <span className="sm:hidden">01 — 02</span>
        </div>
      </section>

      <section id="plataforma" className="relative overflow-hidden bg-[#f7f6f9] px-5 py-20 sm:px-8 sm:py-28 lg:px-12">
        <div className="mx-auto grid max-w-[1320px] gap-10 lg:grid-cols-[.82fr_1.18fr] lg:gap-20">
          <div className="max-w-[420px]">
            <p className="home-section-kicker"><span /> UMA PLATAFORMA, DOIS CONTEXTOS</p>
            <h2 className="mt-6 text-[clamp(2.4rem,4vw,4.2rem)] font-medium leading-[1.02] tracking-[-0.065em] text-[#211d2a]">
              Seu trabalho muda. <span className="text-[#7667c9]">Seu ambiente acompanha.</span>
            </h2>
          </div>
          <div className="flex flex-col justify-end gap-7 lg:pb-1">
            <p className="max-w-[610px] text-base leading-7 text-[#6b6673] sm:text-lg sm:leading-8">
              Vender e divulgar produtos são atividades diferentes. A Luminar organiza cada jornada em um espaço próprio, mantendo a experiência simples e a identidade conectada.
            </p>
            <div className="flex flex-wrap gap-x-8 gap-y-3 text-xs font-semibold text-[#484251]">
              <span className="inline-flex items-center gap-2"><Compass size={15} className="text-[#7667c9]" /> Descobrir</span>
              <span className="inline-flex items-center gap-2"><Layers3 size={15} className="text-[#7667c9]" /> Organizar</span>
              <span className="inline-flex items-center gap-2"><Package size={15} className="text-[#7667c9]" /> Operar</span>
            </div>
          </div>
        </div>
      </section>

      <section id="hubs" className="bg-[#f7f6f9] px-5 pb-20 sm:px-8 sm:pb-28 lg:px-12">
        <div className="mx-auto max-w-[1320px]">
          <div className="mb-8 flex flex-col gap-3 border-t border-[#e4e1e9] pt-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="home-section-kicker"><span /> ESCOLHA SEU AMBIENTE</p>
              <h2 className="mt-3 text-2xl font-medium tracking-[-0.045em] text-[#211d2a] sm:text-3xl">Dois hubs. Um ponto de partida.</h2>
            </div>
            <p className="max-w-[360px] text-sm leading-6 text-[#827c89]">Acesse o ambiente que corresponde à sua rotina e explore a estrutura disponível.</p>
          </div>

          <div className="grid items-stretch gap-4 lg:grid-cols-12">
            <article className="home-hub-seller relative flex min-h-[470px] flex-col overflow-hidden rounded-[26px] p-7 sm:p-10 lg:col-span-7 lg:min-h-[520px]">
              <div className="relative z-10 flex items-center justify-between">
                <span className="home-hub-index">01 <span>/</span> SELLER</span>
                <span className="home-hub-tag">Vendas e operação</span>
              </div>

              <div className="relative z-10 mt-12 max-w-[490px] sm:mt-16">
                <h3 className="max-w-[440px] text-[clamp(2.7rem,4.5vw,4.55rem)] font-medium leading-[0.98] tracking-[-0.07em] text-[#24202d]">
                  Sua operação, em perspectiva.
                </h3>
                <p className="mt-5 max-w-[400px] text-sm leading-6 text-[#6d6877] sm:text-base sm:leading-7">
                  Organize seu catálogo e prepare a gestão dos seus canais em um espaço pensado para quem vende.
                </p>
                <Link href="/seller" className="mt-7 inline-flex min-h-11 items-center gap-3 rounded-full bg-[#25202f] px-5 text-sm font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-[#3b3153] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6558d3]">
                  Entrar no Seller <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>

              <div className="home-catalog-visual" aria-hidden="true">
                <div className="home-catalog-topline"><span>CATÁLOGO</span><span>ESTRUTURA DE PRODUTOS</span></div>
                <div className="home-catalog-heading"><span>Produto</span><span>SKU</span><span>Status</span></div>
                <div className="home-catalog-empty">
                  <span className="home-catalog-plus">+</span>
                  <span>Seu catálogo começa aqui</span>
                </div>
                <div className="home-catalog-foot"><span>Organização centralizada</span><span>01 / 02</span></div>
              </div>
            </article>

            <article className="home-hub-affiliate relative flex min-h-[470px] flex-col overflow-hidden rounded-[26px] p-7 text-white sm:p-10 lg:col-span-5 lg:min-h-[520px]">
              <div className="relative z-10 flex items-center justify-between">
                <span className="home-hub-index text-white/55">02 <span>/</span> AFILIADO</span>
                <span className="home-hub-tag home-hub-tag-dark">Produtos e divulgação</span>
              </div>

              <div className="relative z-10 mt-12 max-w-[420px] sm:mt-16">
                <h3 className="text-[clamp(2.55rem,4vw,3.8rem)] font-medium leading-[0.98] tracking-[-0.07em]">
                  Da descoberta à divulgação.
                </h3>
                <p className="mt-5 max-w-[370px] text-sm leading-6 text-white/60 sm:text-base sm:leading-7">
                  Explore a estrutura do Garimpo Shopee e conheça o ambiente que está sendo preparado para afiliados.
                </p>
                <Link href="/affiliate" className="mt-7 inline-flex min-h-11 items-center gap-3 rounded-full bg-[#b9adff] px-5 text-sm font-semibold text-[#221b35] transition-all hover:-translate-y-0.5 hover:bg-[#d0c8ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                  Entrar no Afiliado <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>

              <div className="home-affiliate-visual" aria-hidden="true">
                <div className="home-affiliate-orbit home-affiliate-orbit-one" />
                <div className="home-affiliate-orbit home-affiliate-orbit-two" />
                <div className="home-affiliate-center"><Sparkles size={24} strokeWidth={1.4} /></div>
                <div className="home-affiliate-label home-affiliate-label-one"><span>GARIMPO</span><strong>Shopee</strong></div>
                <div className="home-affiliate-label home-affiliate-label-two"><span>CONTEÚDO</span><strong>Em evolução</strong></div>
              </div>
              <p className="relative z-10 mt-auto pt-10 text-[10px] uppercase tracking-[0.16em] text-white/35">Prévia de interface · integração não conectada</p>
            </article>
          </div>
        </div>
      </section>

      <section id="marketplaces" className="relative overflow-hidden bg-[#eae7f0] px-5 py-20 sm:px-8 sm:py-24 lg:px-12">
        <div className="mx-auto grid max-w-[1320px] gap-12 lg:grid-cols-[.9fr_1.1fr] lg:gap-20">
          <div>
            <p className="home-section-kicker"><span /> EXPANSÃO POR ETAPAS</p>
            <h2 className="mt-6 max-w-[540px] text-[clamp(2.5rem,4.5vw,4.4rem)] font-medium leading-[1.02] tracking-[-0.065em] text-[#211d2a]">
              Começamos com foco. <span className="text-[#7667c9]">Crescemos com consistência.</span>
            </h2>
            <p className="mt-6 max-w-[490px] text-sm leading-7 text-[#706a79] sm:text-base">
              Shopee é o primeiro marketplace no plano de lançamento. Os demais entram na expansão conforme cada capacidade for desenvolvida e validada.
            </p>
          </div>

          <div className="flex flex-col justify-center">
            <div className="flex items-center gap-4 rounded-2xl border border-[#d5d0de] bg-white/75 p-5 sm:p-6">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#ee4d2d] text-base font-bold text-white">S</span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#817a8a]">Primeiro foco</p>
                <h3 className="mt-1 text-lg font-semibold tracking-tight text-[#272230]">Shopee</h3>
                <p className="mt-1 text-xs leading-5 text-[#817a8a]">Primeira etapa do produto. Recursos externos seguem sujeitos à validação.</p>
              </div>
              <span className="hidden rounded-full border border-[#e6e0f4] bg-[#f5f2fc] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#6c5db7] sm:inline-flex">Foco inicial</span>
            </div>

            <div className="mt-5">
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.17em] text-[#817a8a]">Na expansão</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {nextMarketplaces.map((marketplace) => (
                  <div key={marketplace.id} className="flex min-h-[84px] flex-col justify-between rounded-xl border border-[#d5d0de] bg-white/45 p-3">
                    <span className="text-sm font-semibold tracking-tight text-[#3a3542]">{marketplace.name}</span>
                    <span className="text-[10px] text-[#898392]">Em breve</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-[#171320] px-5 py-10 text-white sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link href="/" aria-label="Luminar, página inicial" className="inline-flex text-[27px] font-semibold tracking-[-0.075em]">
              luminar<span className="text-[#a99cff]">.</span>
            </Link>
            <p className="mt-3 max-w-[390px] text-xs leading-6 text-white/45">Inteligência para vender e crescer. Uma experiência em evolução.</p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-xs text-white/55">
            <Link href="/seller" className="transition-colors hover:text-white">Seller</Link>
            <Link href="/affiliate" className="transition-colors hover:text-white">Afiliado</Link>
            <Link href="/privacy" className="transition-colors hover:text-white">Privacidade</Link>
            <Link href="/login" className="transition-colors hover:text-white">Entrar</Link>
          </div>
          <p className="text-[10px] text-white/35 sm:text-right">© {new Date().getFullYear()} Luminar.</p>
        </div>
      </footer>
    </main>
  );
}
