import { listShopeeFavorites } from "@/app/actions/shopee-garimpo";
import { isAffiliateFavoritesLocalEnabled } from "@/lib/supabase/config";
import { ShopeeAccountFavorites } from "./shopee-account-favorites";
import { canPreviewGarimpo, canUseHostedShopeeOwnerPilot } from "@/lib/affiliate/garimpo-preview";
import Link from "next/link";
import { ArrowUpRight, BarChart3, CircleAlert, CircleDollarSign, ShieldCheck, UsersRound } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import styles from "./shopee-garimpo-page.module.css";
import { ShopeeGarimpoSearch } from "./shopee-garimpo-search";

const signals = [
  { title: "Vendas recentes", description: "Volume no período informado pela fonte, com data de atualização visível.", detail: "Período e volume ainda não disponíveis", icon: BarChart3 },
  { title: "Comissão", description: "Taxa percentual ou valor por venda, sempre com moeda e regra identificadas.", detail: "Comissão ainda não disponível", icon: CircleDollarSign },
  { title: "Concorrência", description: "Quantidade de afiliados divulgando o produto, conforme definição validada.", detail: "Concorrência ainda não disponível", icon: UsersRound }
];

export async function ShopeeGarimpoPage() {
  const preview = await canPreviewGarimpo();
  const pilot = await canUseHostedShopeeOwnerPilot();
  const live = pilot || preview || process.env.LUMINAR_AFFILIATE_SEARCH_RELEASED === "true";
  const accountFavorites = !preview && isAffiliateFavoritesLocalEnabled() ? await listShopeeFavorites() : null;
  return (
    <WorkspaceShell hub="affiliate" activeItem="garimpo" liveGarimpo={live}>
      <main className={styles.page}>
        <div className={styles.content}>
          <nav className="mb-6 flex items-center gap-2 text-xs text-neutral-400" aria-label="Navegação estrutural">
            <Link href="/affiliate" className="hover:text-violet-700">Afiliado</Link>
            <span aria-hidden="true">/</span><span>Shopee</span><span aria-hidden="true">/</span>
            <span className="font-semibold text-neutral-700">Garimpo</span>
          </nav>
          <section className={styles.hero} aria-labelledby="garimpo-title">
            <div className={styles.heroCopy}>
              <div className={styles.eyebrow}><span className={styles.marketplaceMark} aria-hidden="true" />LUMINAR AFILIADO <span aria-hidden="true">/</span> SHOPEE</div>
              <h1 id="garimpo-title">Garimpo de produtos</h1>
              <p>{live ? "Compare ofertas por preço, vendas e comissão. A Shopee não informa quantos afiliados divulgam cada produto." : "Encontre oportunidades cruzando vendas recentes, comissão e concorrência entre afiliados. Cada sinal precisa ter origem e período claros."}</p>
            </div>
            <div className={styles.statusBadge}><span className={styles.statusDot} aria-hidden="true" />{pilot ? "Piloto do titular" : preview ? "Prévia interna" : live ? "Busca oficial" : "Preparando integração"}</div>
          </section>
          {!live && <section className={styles.connectionPanel} aria-labelledby="connection-title">
            <div className={styles.connectionIcon}><CircleAlert size={20} aria-hidden="true" /></div>
            <div className={styles.connectionCopy}>
              <h2 id="connection-title">A conexão oficial ainda não está configurada</h2>
              <p>O Garimpo será habilitado quando a conexão autorizada da Shopee estiver pronta e os campos disponíveis forem validados. Nenhuma consulta ou métrica está sendo simulada nesta tela.</p>
            </div>
            <span className={styles.connectionState}>Aguardando configuração</span>
          </section>}
          <ShopeeGarimpoSearch released={live} preview={preview} pilot={pilot} accountFavorites={accountFavorites?.status === "success" ? accountFavorites : undefined} />
          <details className="mt-6 rounded-xl border border-neutral-200 bg-white px-4 py-3 sm:px-5">
            <summary className="cursor-pointer rounded-md text-sm font-semibold text-neutral-800 focus-visible:outline-2 focus-visible:outline-violet-600">
              Preparar conta de afiliado Shopee
            </summary>
            <div className="mt-3 space-y-3 text-sm leading-6 text-neutral-600">
              <p>Para gerar links com suas próprias comissões, sua conta precisa ter acesso à Open API da Shopee. A busca do Garimpo não concede esse acesso.</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Entre no portal oficial com sua conta de afiliado.</li>
                <li>Consulte seu ID de afiliado nas configurações da conta e a disponibilidade de Open API no portal.</li>
                <li>Quando a conexão individual estiver liberada na Luminar, valide a conta pelo fluxo seguro. Não envie senhas ou chaves da API por mensagens.</li>
              </ol>
              <a href="https://affiliate.shopee.com.br/open_api" target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-violet-200 px-3 font-semibold text-violet-700 hover:bg-violet-50 focus-visible:outline-2 focus-visible:outline-violet-600">
                Abrir Open API da Shopee <ArrowUpRight size={16} aria-hidden="true" />
              </a>
              <p className="text-xs text-neutral-600">Se o portal indicar que o acesso está indisponível, <a className="font-semibold text-violet-700 underline focus-visible:outline-2 focus-visible:outline-violet-600" href="https://help.shopee.com.br/portal/webform/bbce78695c364ba18c9cbceb74ec9091" target="_blank" rel="noopener noreferrer">solicite acesso à Shopee</a>.</p>
              <p className="text-xs text-neutral-600">{pilot ? "Neste piloto, somente o titular autorizado pode gerar links, sem créditos. Se a API não corresponder à conta validada, a geração será bloqueada." : "A conexão e a geração de links individuais ainda não estão disponíveis neste ambiente."}</p>
            </div>
          </details>
          {accountFavorites && <ShopeeAccountFavorites result={accountFavorites} />}
          {!live && <section className={styles.signalsSection} aria-labelledby="signals-title">
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.sectionEyebrow}>CRITÉRIOS DO GARIMPO</p>
                <h2 id="signals-title">O que vamos analisar</h2>
                <p className={styles.sectionDescription}>Os três sinais fundamentais para avaliar uma oportunidade de divulgação.</p>
              </div>
              <span className={styles.signalCount}>03 sinais</span>
            </div>
            <div className={styles.signalGrid}>
              {signals.map(({ title, description, detail, icon: Icon }, index) => (
                <article className={styles.signalCard} key={title}>
                  <div className={styles.signalCardTop}>
                    <span className={styles.signalIcon}><Icon size={19} aria-hidden="true" /></span>
                    <span className={styles.signalIndex}>0{index + 1}</span>
                  </div>
                  <h3>{title}</h3><p>{description}</p>
                  <div className={styles.signalFooter}><span className={styles.pendingDot} aria-hidden="true" />{detail}</div>
                </article>
              ))}
            </div>
          </section>}
          {!live && <section className={styles.principlesPanel} aria-labelledby="principles-title">
            <div className={styles.principlesIcon}><ShieldCheck size={19} aria-hidden="true" /></div>
            <div>
              <h2 id="principles-title">Transparência antes da recomendação</h2>
              <p>Não vamos transformar dado ausente em zero, nem criar uma pontuação sem explicar sua composição. Período, comissão, origem e atualização estarão visíveis quando a fonte autorizada fornecer essas informações.</p>
            </div>
            <Link href="/affiliate" className={styles.textLink}>Ver ambiente Afiliado <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </section>}
          <footer className={styles.footer}>
            <span>Luminar · Inteligência para decisões melhores.</span>
            <span>Shopee é uma marca de seu respectivo titular.</span>
          </footer>
        </div>
      </main>
    </WorkspaceShell>
  );
}
