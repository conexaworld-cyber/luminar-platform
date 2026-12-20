"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clapperboard, Image, MessageSquareText, ShieldCheck, Sparkles } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import styles from "./content-studio.module.css";

type ContentFormat = "video" | "image" | "caption";

const formatOptions: { id: ContentFormat; title: string; detail: string; icon: typeof Clapperboard }[] = [
  { id: "video", title: "Vídeo curto", detail: "8s · vertical 9:16", icon: Clapperboard },
  { id: "image", title: "Imagem", detail: "Peça estática", icon: Image },
  { id: "caption", title: "Legenda", detail: "Texto de divulgação", icon: MessageSquareText }
];

const videoSteps = [
  { time: "0–2s", title: "Gancho", description: "Abra com uma necessidade, pergunta ou curiosidade que faça sentido para o produto." },
  { time: "2–6s", title: "Demonstração", description: "Mostre o produto em uso e destaque seu principal benefício." },
  { time: "6–8s", title: "Chamada para ação", description: "Convide a pessoa a conferir os detalhes pelo seu link de afiliado." }
];

export function AffiliateContentStudio({ initialProductName = "" }: { initialProductName?: string }) {
  const [productName, setProductName] = useState(initialProductName);
  const [benefit, setBenefit] = useState("");
  const [format, setFormat] = useState<ContentFormat>("video");
  const [channel, setChannel] = useState("TikTok");
  const [briefingReady, setBriefingReady] = useState(false);

  function updateProductName(value: string) {
    setProductName(value);
    setBriefingReady(false);
  }

  function updateBenefit(value: string) {
    setBenefit(value);
    setBriefingReady(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBriefingReady(true);
  }

  const formatLabel = format === "video"
    ? "Vídeo vertical · 8 segundos · 9:16"
    : format === "image"
      ? "Imagem estática"
      : "Legenda de divulgação";

  return (
    <WorkspaceShell hub="affiliate" activeItem="content">
      <main className={styles.page}>
        <div className={styles.content}>
          <nav className={styles.breadcrumb} aria-label="Navegação estrutural">
            <Link href="/affiliate"><ArrowLeft size={14} aria-hidden="true" /> Afiliado</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Estúdio de conteúdo</span>
          </nav>

          <header className={styles.header}>
            <div>
              <p className={styles.eyebrow}><span /> CRIAÇÃO E PLANEJAMENTO</p>
              <h1>Estúdio de conteúdo</h1>
              <p className={styles.lead}>
                Organize a ideia, defina o formato e prepare um briefing claro para cada divulgação.
              </p>
            </div>
            <div className={styles.previewBadge}><Sparkles size={14} aria-hidden="true" /> Prévia interativa</div>
          </header>

          <section className={styles.notice} aria-label="Estado da geração">
            <span className={styles.noticeIcon}><ShieldCheck size={18} aria-hidden="true" /></span>
            <div>
              <strong>Planejamento disponível · geração em preparação</strong>
              <p>Somente gerar imagens e vídeos para afiliados da Shopee usa créditos. Esta etapa organiza o briefing no navegador. Nenhuma imagem ou vídeo será gerado, nenhum conteúdo será publicado e nenhum crédito será consumido.</p>
            </div>
          </section>

          <div className={styles.workspace}>
            <form className={styles.formPanel} onSubmit={handleSubmit}>
              <div className={styles.panelHeading}>
                <div>
                  <p className={styles.stepLabel}>ETAPA 01</p>
                  <h2>Defina o conteúdo</h2>
                </div>
                <span className={styles.stepNumber}>01 / 02</span>
              </div>

              <label className={styles.field}>
                <span>Produto ou oferta <span className={styles.required}>*</span></span>
                <input
                  value={productName}
                  onChange={(event) => updateProductName(event.target.value)}
                  placeholder="Ex.: Organizador de cozinha"
                  maxLength={100}
                  required
                />
                {initialProductName && <small>Produto pré-preenchido. Revise o nome e informe o benefício antes de organizar o briefing.</small>}
              </label>

              <label className={styles.field}>
                <span>Benefício que merece destaque</span>
                <textarea
                  value={benefit}
                  onChange={(event) => updateBenefit(event.target.value)}
                  placeholder="O que torna este produto interessante para quem vai assistir?"
                  rows={3}
                  maxLength={240}
                />
              </label>

              <div className={styles.field}>
                <span id="format-label">Formato de conteúdo</span>
                <div className={styles.formatGrid} role="group" aria-labelledby="format-label">
                  {formatOptions.map(({ id, title, detail, icon: Icon }) => (
                    <button
                      className={format === id ? styles.formatOptionSelected : styles.formatOption}
                      key={id}
                      type="button"
                      aria-pressed={format === id}
                      onClick={() => { setFormat(id); setBriefingReady(false); }}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <strong>{title}</strong>
                      <small>{detail}</small>
                    </button>
                  ))}
                </div>
              </div>

              <label className={styles.field}>
                <span>Canal de divulgação</span>
                <select value={channel} onChange={(event) => { setChannel(event.target.value); setBriefingReady(false); }}>
                  <option>TikTok</option>
                  <option>Instagram Reels</option>
                  <option>Kwai</option>
                  <option>YouTube Shorts</option>
                </select>
              </label>

              <div className={styles.formFooter}>
                <span>O briefing fica apenas nesta sessão.</span>
                <button className={styles.submitButton} type="submit">
                  Organizar briefing <Sparkles size={15} aria-hidden="true" />
                </button>
              </div>
            </form>

            <aside className={styles.previewPanel} aria-labelledby="preview-title">
              <div className={styles.previewTop}>
                <div>
                  <p className={styles.stepLabel}>ETAPA 02</p>
                  <h2 id="preview-title">Estrutura do conteúdo</h2>
                </div>
                <span className={styles.previewState}>{briefingReady ? <><Check size={12} /> Organizado</> : "Aguardando briefing"}</span>
              </div>

              {briefingReady ? (
                <div className={styles.briefingResult} aria-live="polite">
                  <div className={styles.briefingMeta}>
                    <span>{channel}</span>
                    <span>{formatLabel}</span>
                  </div>
                  <h3>{productName.trim()}</h3>
                  <p className={styles.benefitText}>{benefit.trim() || "Benefício principal a definir durante a produção."}</p>
                  {format === "video" ? (
                    <div className={styles.timeline}>
                      {videoSteps.map((item, index) => (
                        <article className={styles.timelineItem} key={item.time}>
                          <span className={styles.timelineIndex}>0{index + 1}</span>
                          <div className={styles.timelineCopy}>
                            <div><strong>{item.title}</strong><span>{item.time}</span></div>
                            <p>{item.description}</p>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.staticOutline}>
                      <div><span>01</span><strong>{format === "image" ? "Produto em destaque" : "Abertura"}</strong><p>Apresente o produto com uma mensagem simples e direta.</p></div>
                      <div><span>02</span><strong>{format === "image" ? "Benefício principal" : "Argumento"}</strong><p>{benefit.trim() || "Explique por que este produto pode ser útil."}</p></div>
                      <div><span>03</span><strong>Chamada para ação</strong><p>Oriente a pessoa a conferir os detalhes pelo seu link.</p></div>
                    </div>
                  )}
                </div>
              ) : (
                <div className={styles.emptyPreview}>
                  <span className={styles.emptyIcon}><Clapperboard size={23} aria-hidden="true" /></span>
                  <strong>Seu briefing aparece aqui</strong>
                  <p>Informe o produto, escolha um formato e organize a estrutura antes de produzir.</p>
                </div>
              )}

              <div className={styles.outputFootnote}>
                <ShieldCheck size={14} aria-hidden="true" />
                <span>Estrutura editorial, não é uma geração por IA nem um arquivo final.</span>
              </div>
            </aside>
          </div>

          <footer className={styles.footer}>
            <span>Luminar Afiliado · Estúdio de conteúdo</span>
            <Link href="/affiliate/shopee/garimpo">Voltar ao Garimpo <span aria-hidden="true">↗</span></Link>
          </footer>
        </div>
      </main>
    </WorkspaceShell>
  );
}
