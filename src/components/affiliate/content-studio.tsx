"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clapperboard, Copy, Download, FolderOpen, Image, MessageSquareText, ShieldCheck, Sparkles } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import styles from "./content-studio.module.css";

import { channels, formatLabels, makeContentBriefing, staticSteps, videoSteps, type ContentChannel, type ContentFormat } from "@/lib/affiliate/content-briefing";

const formatOptions: { id: ContentFormat; title: string; detail: string; icon: typeof Clapperboard }[] = [
  { id: "video", title: "Vídeo curto", detail: "Roteiro de 8s · 9:16", icon: Clapperboard },
  { id: "image", title: "Imagem", detail: "Peça estática", icon: Image },
  { id: "caption", title: "Legenda", detail: "Texto de divulgação", icon: MessageSquareText }
];

export function AffiliateContentStudio({ initialProductName = "" }: { initialProductName?: string }) {
  const [productName, setProductName] = useState(initialProductName);
  const [benefit, setBenefit] = useState("");
  const [format, setFormat] = useState<ContentFormat>("video");
  const [channel, setChannel] = useState<ContentChannel>("TikTok");
  const [briefingReady, setBriefingReady] = useState(false);
  const [briefingError, setBriefingError] = useState("");
  const draft = makeContentBriefing({productName, benefit, format, channel});

  function updateProductName(value: string) {
    setProductName(value);
    setBriefingReady(false);
    setBriefingError("");
  }

  function updateBenefit(value: string) {
    setBenefit(value);
    setBriefingReady(false);
    setBriefingError("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) {
      setBriefingError("Informe um nome de produto válido antes de organizar o briefing.");
      setBriefingReady(false);
      return;
    }
    setBriefingError("");
    setBriefingReady(true);
  }

  const formatLabel = formatLabels[format];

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
            <Link className={styles.libraryAction} href="/affiliate/studio/biblioteca"><FolderOpen size={16} aria-hidden="true" /> Minha biblioteca</Link>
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
                  
                  <h2>Defina o conteúdo</h2>
                </div>
                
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
                      onClick={() => { setFormat(id); setBriefingReady(false); setBriefingError(""); }}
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
                <select value={channel} onChange={(event) => { setChannel(event.target.value as ContentChannel); setBriefingReady(false); setBriefingError(""); }}>
                  {channels.map(option => <option key={option}>{option}</option>)}
                </select>
              </label>

              {briefingError && <p className={styles.briefingError} role="alert">{briefingError}</p>}
              <div className={styles.formFooter}>
                <span>Sem créditos. Você pode baixar o texto após organizar.</span>
                <button className={styles.submitButton} type="submit">
                  Organizar briefing <Sparkles size={15} aria-hidden="true" />
                </button>
              </div>
            </form>

            <aside className={styles.previewPanel} aria-labelledby="preview-title">
              <div className={styles.previewTop}>
                <div>
                  
                  <h2 id="preview-title">Estrutura do conteúdo</h2>
                </div>
                <span className={styles.previewState}>{briefingReady ? <><Check size={12} /> Organizado</> : "Aguardando briefing"}</span>
              </div>

              {briefingReady && draft ? (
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
                      {staticSteps(format, draft.benefit).map(step => (
                        <div key={step.title}><strong>{step.title}</strong><p>{step.description}</p></div>
                      ))}
                    </div>
                  )}
                  <BriefingExport key={draft.text} text={draft.text} />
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
                <span>Estrutura editorial, sem geração por IA nem arquivo de mídia final.</span>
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

function BriefingExport({text}: {text: string}) {
  const [message, setMessage] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Briefing copiado.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setMessage("Selecione e copie o texto manualmente.");
    }
  }
  return (
    <section className={styles.exportPanel} aria-label="Exportação do briefing">
      <label className={styles.exportLabel} htmlFor="briefing-text">Briefing completo</label>
      <textarea id="briefing-text" ref={field} readOnly value={text} rows={5} className={styles.exportText} />
      <div className={styles.exportActions}>
        <button type="button" onClick={copy} className={styles.exportButton}><Copy size={16} aria-hidden="true" /> Copiar briefing</button>
        <a download="luminar-briefing.txt" href={"data:text/plain;charset=utf-8," + encodeURIComponent(text.replace(/[\uD800-\uDFFF]/gu, "\uFFFD"))} className={styles.exportButton}><Download size={16} aria-hidden="true" /> Baixar texto</a>
      </div>
      <p role="status" className={styles.exportStatus}>{message}</p>
      <p className={styles.exportHint}>O arquivo contém apenas o planejamento textual. Não inclui mídia nem links gerados.</p>
    </section>
  );
}
