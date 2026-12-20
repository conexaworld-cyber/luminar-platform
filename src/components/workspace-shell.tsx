"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Home,
  Image,
  Layers3,
  Menu,
  Package,
  ShoppingCart,
  Store,
  UsersRound,
  Wallet
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { HubId } from "@/lib/marketplaces";
import { WorkspaceSelector } from "@/components/workspace-selector";
import { signOutAccount } from "@/app/actions/auth-session";
import { useWorkspaceShellAccount } from "@/components/workspace-session-provider";

type WorkspaceNavItem = {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
};

const navigation: Record<HubId, WorkspaceNavItem[]> = {
  seller: [
    { id: "overview", label: "Visão geral", href: "/seller#overview", icon: Home },
    { id: "marketplaces", label: "Marketplaces", href: "/seller#marketplaces", icon: Store },
    { id: "products", label: "Produtos", href: "/seller/products", icon: Package },
    { id: "orders", label: "Pedidos", href: "/seller#orders", icon: ShoppingCart },
    { id: "intelligence", label: "Inteligência", href: "/seller#intelligence", icon: BarChart3 },
    { id: "credits", label: "Créditos", href: "/seller/credits", icon: Wallet }
  ],
  affiliate: [
    { id: "overview", label: "Visão geral", href: "/affiliate#overview", icon: Home },
    { id: "marketplaces", label: "Marketplaces", href: "/affiliate#marketplaces", icon: Store },
    { id: "garimpo", label: "Garimpo Shopee", href: "/affiliate/shopee/garimpo", icon: Layers3 },
    { id: "campaigns", label: "Campanhas", href: "/affiliate#campaigns", icon: Wallet },
    { id: "content", label: "Estúdio de conteúdo", href: "/affiliate/studio", icon: Image },
    { id: "credits", label: "Créditos", href: "/affiliate/credits", icon: Wallet }
  ]
};

function HubSwitcher({ hub }: { hub: HubId }) {
  return (
    <div className="grid gap-1" aria-label="Alternar ambiente">
      <Link
        href="/seller"
        aria-current={hub === "seller" ? "page" : undefined}
        className={hub === "seller"
          ? "flex min-h-12 items-center gap-3 rounded-xl bg-violet-50 px-3 py-2 text-violet-900 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
          : "flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-violet-700 shadow-sm ring-1 ring-neutral-200/80">
          <Store size={16} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Luminar Seller</span>
          <span className="block text-xs text-neutral-500">Vendas e operação</span>
        </span>
      </Link>
      <Link
        href="/affiliate"
        aria-current={hub === "affiliate" ? "page" : undefined}
        className={hub === "affiliate"
          ? "flex min-h-12 items-center gap-3 rounded-xl bg-violet-50 px-3 py-2 text-violet-900 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
          : "flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-violet-700 shadow-sm ring-1 ring-neutral-200/80">
          <UsersRound size={16} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Luminar Afiliado</span>
          <span className="block text-xs text-neutral-500">Produtos e divulgação</span>
        </span>
      </Link>
    </div>
  );
}

function WorkspaceNavigation({
  hub,
  activeItem
}: {
  hub: HubId;
  activeItem: string;
}) {
  return (
    <nav aria-label="Navegação do ambiente" className="grid gap-1">
      {navigation[hub].map(({ id, label, href, icon: Icon }) => {
        const isActive = id === activeItem;
        return (
          <Link
            key={id}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={isActive
              ? "flex min-h-10 items-center gap-3 rounded-lg bg-neutral-100 px-3 text-sm font-semibold text-neutral-950 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
              : "flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"}
          >
            <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function MobileNavigation({
  hub,
  activeItem
}: {
  hub: HubId;
  activeItem: string;
}) {
  return (
    <details className="relative lg:hidden">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-700 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 [&::-webkit-details-marker]:hidden">
        <Menu size={17} aria-hidden="true" />
        Menu
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-[min(88vw,320px)] rounded-2xl border border-neutral-200 bg-white p-4 shadow-xl">
        <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">Seu ambiente</p>
        <HubSwitcher hub={hub} />
        <div className="my-3 border-t border-neutral-100" />
        <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">Navegação</p>
        <WorkspaceNavigation hub={hub} activeItem={activeItem} />
        <div className="my-3 border-t border-neutral-100" />
        <Link href="/privacy" className="flex min-h-10 items-center justify-between rounded-lg px-3 text-sm font-medium text-neutral-600 hover:bg-neutral-50">
          Privacidade
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </details>
  );
}

export function WorkspaceShell({
  hub,
  activeItem = "overview",
  liveGarimpo = false,
  children
}: {
  hub: HubId;
  activeItem?: string;
  liveGarimpo?: boolean;
  children: ReactNode;
}) {
  const hubLabel = hub === "seller" ? "Luminar Seller" : "Luminar Afiliado";
  const account = useWorkspaceShellAccount();

  return (
    <div className="min-h-screen bg-[#f8f8fb] text-neutral-950">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-neutral-200/80 bg-white px-4 py-5 lg:flex">
        <Link href="/" aria-label="Luminar, página inicial" className="mb-8 inline-flex items-center px-2 text-[26px] font-semibold tracking-[-0.075em] text-neutral-950">
          luminar<span className="text-violet-600">.</span>
        </Link>

        <div className="mb-3 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
          Seu ambiente
        </div>
        <HubSwitcher hub={hub} />

        <div className="mb-3 mt-8 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
          Navegação
        </div>
        <WorkspaceNavigation hub={hub} activeItem={activeItem} />

        <div className="mt-auto">
          <div className="rounded-xl border border-violet-100 bg-violet-50/70 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-900">
              <span className="size-1.5 rounded-full bg-violet-500" aria-hidden="true" />
              {liveGarimpo ? "Garimpo Shopee" : "Ambiente em preparação"}
            </div>
            <p className="mt-1.5 text-xs leading-5 text-violet-800/80">
              {liveGarimpo ? "Ofertas da API oficial. Os resultados podem mudar entre consultas." : "Os dados reais serão exibidos após a conexão autorizada das fontes."}
            </p>
          </div>
          <Link href="/privacy" className="mt-3 flex min-h-10 items-center justify-between rounded-lg px-3 text-sm font-medium text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-900">
            Central de privacidade
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </aside>

      <div className="min-w-0 lg:pl-[264px]">
        <header className="sticky top-0 z-20 border-b border-neutral-200/80 bg-white/95 backdrop-blur">
          <div className="flex h-[68px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-9">
            <div className="flex min-w-0 items-center gap-4">
              <Link href="/" aria-label="Luminar, página inicial" className="text-[23px] font-semibold tracking-[-0.075em] lg:hidden">
                luminar<span className="text-violet-600">.</span>
              </Link>
              <MobileNavigation hub={hub} activeItem={activeItem} />
              <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
                <span className="text-neutral-400">Workspace</span>
                <span className="text-neutral-300" aria-hidden="true">/</span>
                <span className="truncate font-medium text-neutral-800">{hubLabel}</span>
              </div>
            </div>

            <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
              <WorkspaceSelector />
              <span className="hidden rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-medium text-neutral-500 sm:inline-flex">
                Modo de prévia
              </span>
{account ? (
                <>
                  <span
                    className="hidden max-w-[180px] truncate rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-medium text-neutral-600 sm:inline-flex"
                    title={account.displayName}
                  >
                    {account.displayName}
                  </span>
                  <form action={signOutAccount}>
                    <button
                      type="submit"
                      aria-label="Sair da conta"
                      className="inline-flex min-h-9 items-center rounded-lg border border-neutral-200 bg-white px-3 text-sm font-semibold text-neutral-700 transition-colors hover:border-violet-200 hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                    >
                      Sair
                    </button>
                  </form>
                </>
              ) : (
                <Link
                  href="/login"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-sm font-semibold text-neutral-700 transition-colors hover:border-violet-200 hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                >
                  Entrar
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}
