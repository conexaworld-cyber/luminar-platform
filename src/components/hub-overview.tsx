import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  Compass,
  Image,
  Layers3,
  Package,
  ShoppingCart,
  Sparkles,
  Wallet
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getMarketplacesForHub, type HubId } from "@/lib/marketplaces";
import { WorkspaceShell } from "@/components/workspace-shell";

type ModuleAvailability = "available" | "preview" | "planned";
type HubModule = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  href?: string;
  actionLabel?: string;
  availability: ModuleAvailability;
};

type HubContent = {
  title: string;
  eyebrow: string;
  intro: string;
  description: string;
  marketplaceDescription: string;
  modulesTitle: string;
  modulesDescription: string;
  modules: HubModule[];
};

const hubContent: Record<HubId, HubContent> = {
  seller: {
    title: "Luminar Seller",
    eyebrow: "Hub de vendedores",
    intro: "Clareza para organizar e conduzir sua operação.",
    description: "Comece pelo catálogo central e prepare a estrutura dos seus produtos. As informações de cada canal serão apresentadas quando suas fontes estiverem conectadas e validadas.",
    marketplaceDescription: "A Shopee é o primeiro foco do plano de lançamento. O catálogo central já oferece uma base para organizar produtos, sem representar uma conexão ativa com a loja.",
    modulesTitle: "Operação do Seller",
    modulesDescription: "Um ponto de partida para estruturar produtos e, gradualmente, ampliar o controle da operação.",
    modules: [
      {
        id: "products",
        title: "Catálogo de produtos",
        description: "Organize produtos em um catálogo central e consulte os dados disponíveis no seu workspace.",
        icon: Package,
        href: "/seller/products",
        actionLabel: "Abrir catálogo",
        availability: "available"
      },
      {
        id: "orders",
        title: "Pedidos",
        description: "Prepare o acompanhamento operacional para quando houver uma fonte de pedidos validada.",
        icon: ShoppingCart,
        availability: "planned"
      },
      {
        id: "intelligence",
        title: "Inteligência comercial",
        description: "Estruture análises de mercado, concorrência e desempenho com dados de origem verificável.",
        icon: BarChart3,
        availability: "planned"
      }
    ]
  },
  affiliate: {
    title: "Luminar Afiliado",
    eyebrow: "Hub de afiliados",
    intro: "Da descoberta à divulgação, com mais organização.",
    description: "Explore a prévia do Garimpo Shopee e conheça a estrutura que vai reunir pesquisa de oportunidades, campanhas e criação de conteúdo em um só ambiente.",
    marketplaceDescription: "A Shopee é o primeiro foco do hub Afiliado. O Garimpo está disponível como prévia de interface; a busca oficial e os dados de oportunidades continuam indisponíveis.",
    modulesTitle: "Ferramentas do Afiliado",
    modulesDescription: "A estrutura está sendo construída para acompanhar as etapas de pesquisa, planejamento e criação.",
    modules: [
      {
        id: "garimpo",
        title: "Garimpo Shopee",
        description: "Conheça a experiência planejada para explorar produtos e entender os sinais de oportunidade.",
        icon: Compass,
        href: "/affiliate/shopee/garimpo",
        actionLabel: "Abrir prévia do Garimpo",
        availability: "preview"
      },
      {
        id: "campaigns",
        title: "Campanhas",
        description: "Organize ideias, links e atividades de divulgação em jornadas de campanha.",
        icon: Wallet,
        availability: "planned"
      },
      {
        id: "content",
        title: "Estúdio de conteúdo",
        description: "Organize o briefing e a estrutura de roteiros, imagens e vídeos antes da etapa de produção.",
        icon: Image,
        href: "/affiliate/studio",
        actionLabel: "Abrir prévia do Estúdio",
        availability: "preview"
      }
    ]
  }
};

function HubArtwork({ hub }: { hub: HubId }) {
  if (hub === "seller") {
    return (
      <div className="hub-overview-art hub-overview-art-seller" aria-hidden="true">
        <div className="hub-art-orbit hub-art-orbit-one" />
        <div className="hub-art-orbit hub-art-orbit-two" />
        <div className="hub-art-sheet hub-art-sheet-back" />
        <div className="hub-art-sheet hub-art-sheet-front">
          <div className="hub-art-sheet-heading">
            <span>ESTRUTURA DE PRODUTO</span>
            <span className="hub-art-sheet-mark">L.</span>
          </div>
          <div className="hub-art-product">
            <span className="hub-art-product-icon"><Package size={22} strokeWidth={1.5} /></span>
            <div>
              <strong>Produto central</strong>
              <span>Organização por workspace</span>
            </div>
          </div>
          <div className="hub-art-flowline"><span /><span /><span /></div>
          <div className="hub-art-flowlabels">
            <span>CATÁLOGO</span>
            <span>ANÚNCIOS</span>
            <span>CANAIS</span>
          </div>
          <div className="hub-art-sheet-footer">
            <span>Uma estrutura organizada</span>
            <Layers3 size={14} />
          </div>
        </div>
        <span className="hub-art-float-label hub-art-float-label-seller">Seller workspace</span>
      </div>
    );
  }

  return (
    <div className="hub-overview-art hub-overview-art-affiliate" aria-hidden="true">
      <div className="hub-affiliate-orbit hub-affiliate-orbit-one" />
      <div className="hub-affiliate-orbit hub-affiliate-orbit-two" />
      <div className="hub-affiliate-orbit hub-affiliate-orbit-three" />
      <div className="hub-affiliate-center">
        <span><Compass size={25} strokeWidth={1.5} /></span>
        <strong>AFILIADO</strong>
      </div>
      <div className="hub-affiliate-node hub-affiliate-node-top">
        <span className="hub-affiliate-node-icon"><Compass size={15} /></span>
        <span><small>01</small><strong>Garimpo</strong></span>
      </div>
      <div className="hub-affiliate-node hub-affiliate-node-left">
        <span className="hub-affiliate-node-icon"><Wallet size={15} /></span>
        <span><small>02</small><strong>Campanhas</strong></span>
      </div>
      <div className="hub-affiliate-node hub-affiliate-node-right">
        <span className="hub-affiliate-node-icon"><Image size={15} /></span>
        <span><small>03</small><strong>Conteúdo</strong></span>
      </div>
      <span className="hub-art-float-label hub-art-float-label-affiliate">Jornada de divulgação</span>
    </div>
  );
}

function AvailabilityLabel({ availability }: { availability: ModuleAvailability }) {
  const config = {
    available: { label: "Primeira versão", Icon: CheckCircle2, className: "hub-module-status-available" },
    preview: { label: "Prévia de interface", Icon: Sparkles, className: "hub-module-status-preview" },
    planned: { label: "Em desenvolvimento", Icon: Clock3, className: "hub-module-status-planned" }
  }[availability];
  const Icon = config.Icon;

  return (
    <span className={`hub-module-status ${config.className}`}>
      <Icon size={12} aria-hidden="true" />
      {config.label}
    </span>
  );
}

function ModuleCard({ module }: { module: HubModule }) {
  const Icon = module.icon;

  return (
    <article id={module.id} className="hub-module-card scroll-mt-24">
      <div className="flex items-start justify-between gap-3">
        <span className="hub-module-icon">
          <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
        </span>
        <AvailabilityLabel availability={module.availability} />
      </div>
      <h3 className="mt-5 text-base font-semibold tracking-tight text-neutral-950">{module.title}</h3>
      <p className="mt-2 min-h-[72px] text-sm leading-6 text-neutral-500">{module.description}</p>
      {module.href ? (
        <Link href={module.href} className="hub-module-action">
          {module.actionLabel ?? "Abrir módulo"}
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      ) : (
        <p className="hub-module-note">
          Este recurso será liberado após implementação e validação das operações necessárias.
        </p>
      )}
    </article>
  );
}

export function HubOverview({ hub }: { hub: HubId }) {
  const content = hubContent[hub];
  const marketplaces = getMarketplacesForHub(hub);
  const firstMarketplace = marketplaces.find((marketplace) => marketplace.id === "shopee" && marketplace[hub].launchAccess === "launch");
  const upcomingMarketplaces = marketplaces.filter((marketplace) => marketplace[hub].launchAccess === "coming_soon");
  const isAffiliate = hub === "affiliate";
  const primaryHref = isAffiliate ? "/affiliate/shopee/garimpo" : "/seller/products";

  return (
    <WorkspaceShell hub={hub}>
      <main className="mx-auto w-full max-w-[1440px] space-y-7 px-4 py-6 sm:px-6 sm:py-8 lg:px-9 lg:py-9">
        <section id="overview" className={`hub-overview-hero hub-overview-hero-${hub} scroll-mt-24`}>
          <div className="hub-overview-hero-copy">
            <div className="hub-overview-eyebrow">
              <span className="hub-overview-eyebrow-dot" aria-hidden="true" />
              {content.eyebrow}
            </div>
            <h1>{content.title}</h1>
            <p className="hub-overview-lead">{content.intro}</p>
            <p className="hub-overview-description">{content.description}</p>
            <div className="hub-overview-actions">
              <Link href="#marketplaces" className="hub-overview-primary-action">
                Ver primeiro marketplace
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link href="#modules" className="hub-overview-secondary-action">
                Ver ferramentas
              </Link>
            </div>
          </div>
          <HubArtwork hub={hub} />
          <div className="hub-overview-caption">
            <Sparkles size={12} aria-hidden="true" />
            Estrutura de trabalho em evolução
          </div>
        </section>

        <section className="hub-status-strip" aria-label="Estado do ambiente">
          <div className="hub-status-intro">
            <div>
              <p className="hub-section-kicker">ESTADO DO AMBIENTE</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <h2>Seu ambiente está sendo preparado</h2>
                <span className="hub-preview-pill">Prévia</span>
              </div>
              <p className="mt-2 text-sm leading-6 text-neutral-500">
                Nenhum conector foi apresentado como conectado. Dados comerciais e operações externas só aparecem após configuração e validação das fontes.
              </p>
            </div>
          </div>
          <div className="hub-status-items">
            <div>
              <span>Conexões</span>
              <strong>Aguardando configuração</strong>
            </div>
            <div>
              <span>Fontes de dados</span>
              <strong>Aguardando autorização</strong>
            </div>
            <div>
              <span>Módulos</span>
              <strong>Evolução em andamento</strong>
            </div>
          </div>
        </section>

        <section id="marketplaces" className="scroll-mt-24" aria-labelledby="marketplaces-title">
          <div className="hub-section-heading">
            <div>
              <p className="hub-section-kicker">CANAIS DE OPERAÇÃO</p>
              <h2 id="marketplaces-title">Escolha um marketplace</h2>
              <p>Começamos com um canal prioritário e expandimos conforme cada capacidade estiver pronta.</p>
            </div>
            <span className="hub-marketplace-rollout">Lançamento por etapas</span>
          </div>

          <div className="hub-marketplace-layout">
            {firstMarketplace ? (
              <article className="hub-primary-marketplace">
                <div className="hub-primary-marketplace-top">
                  <span className="hub-primary-marketplace-index">PRIMEIRO FOCO</span>
                  <span className="hub-marketplace-status">
                    <span aria-hidden="true" />
                    Integração não conectada
                  </span>
                </div>
                <div className="hub-primary-marketplace-main">
                  <span className="hub-marketplace-brand" style={{ backgroundColor: firstMarketplace.accent }} aria-hidden="true">S</span>
                  <div>
                    <h3>{firstMarketplace.name}</h3>
                    <p>{firstMarketplace[hub].label}</p>
                    <p>{content.marketplaceDescription}</p>
                  </div>
                </div>
                <Link href={primaryHref} className="hub-marketplace-action">
                  {isAffiliate ? "Conhecer o Garimpo" : "Abrir catálogo Seller"}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </article>
            ) : null}

            <div className="hub-upcoming-marketplaces">
              <div>
                <p className="hub-section-kicker">NA EXPANSÃO</p>
                <p className="mt-1 text-xs text-neutral-500">Outros canais previstos para etapas futuras.</p>
              </div>
              <div className="hub-upcoming-list">
                {upcomingMarketplaces.map((marketplace) => (
                  <div key={marketplace.id} className="hub-upcoming-item">
                    <span className="hub-upcoming-brand" style={{ backgroundColor: marketplace.accent, color: marketplace.id === "mercado-livre" || marketplace.id === "shein" ? "#171717" : "#ffffff" }} aria-hidden="true">
                      {marketplace.id === "shein" ? "SH" : marketplace.name.charAt(0)}
                    </span>
                    <span className="hub-upcoming-name">{marketplace.name}</span>
                    <span className="hub-upcoming-label">Em breve</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="modules" className="scroll-mt-24" aria-labelledby="modules-title">
          <div className="hub-section-heading">
            <div>
              <p className="hub-section-kicker">SEU ESPAÇO DE TRABALHO</p>
              <h2 id="modules-title">{content.modulesTitle}</h2>
              <p>{content.modulesDescription}</p>
            </div>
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
