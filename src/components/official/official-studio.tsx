"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { searchShopeeGarimpo } from "@/app/actions/shopee-garimpo";
import { studioProductName } from "@/lib/affiliate/garimpo-selection";
import { OfficialCreationHistory } from "./official-creation-history";
import type { CreationHistoryResult } from "@/lib/affiliate/media-creation-history";
import { makeContentBriefing } from "@/lib/affiliate/content-briefing";
import { catalogRequest, officialCatalogRows } from "./product-catalog";

const icon = (name: string) => <svg className="i" aria-hidden="true"><use href={"#i-" + name} /></svg>;
const models = [
  ["auto", "Automático", "wand", "A Luminar escolhe o melhor"],
  ["pov", "POV", "eye", "Pelos olhos de quem usa"],
  ["hands", "Hands-on", "hand", "Mãos mostrando detalhes"],
  ["selfie", "Selfie", "phone", "Gravado na câmera frontal"],
  ["fala", "Falando", "chat", "Apresentador explica"],
  ["prova", "Provador", "shirt", "Vestindo ou experimentando"],
  ["real", "Vida real", "home", "No dia a dia, em casa"],
  ["segredo", "Segredinho", "lock", "Tom de dica secreta"],
  ["promo", "Promoção", "tag", "Preço e urgência"],
  ["livre", "Livre", "pen", "Escreva seu prompt"],
] as const;
const styles = ["Oferta", "Lançamento", "Indicação", "Comparativo"] as const;
const ratios = [["1:1", "Feed", "1.75rem"], ["4:5", "Retrato", "1.4rem"], ["9:16", "Stories", "1rem"]] as const;
type Draft = { title: string; format: string; text: string };

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return <div className="blk" role="group" aria-label={title}><p className="step-h"><i>{n}</i>{title}</p>{children}</div>;
}

export function OfficialStudio({ released, initialProductName = "", loadHistory }: { released: boolean; initialProductName?: string; loadHistory?: () => Promise<CreationHistoryResult> }) {
  const [product, setProduct] = useState(studioProductName(initialProductName));
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const searchVersion = useRef(0);
  const searchField = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const [searchNote, setSearchNote] = useState("");
  const [kind, setKind] = useState<"image" | "video">("video");
  const [model, setModel] = useState<string>("auto");
  const [voice, setVoice] = useState("Feminina");
  const [ratio, setRatio] = useState<string>("1:1");
  const [style, setStyle] = useState<string>("Oferta");
  const [benefit, setBenefit] = useState("");
  const [prompt, setPrompt] = useState("");
  const [note, setNote] = useState("");
  const [current, setCurrent] = useState<Draft | null>(null);
  const [history, setHistory] = useState<Draft[]>([]);
  const [copyText, setCopyText] = useState("");
  const video = kind === "video";
  const modelLabel = models.find(row => row[0] === model)?.[1] ?? "Automático";
  const format = video ? "Vídeo · 8s · 9:16 · " + voice : "Imagem · " + ratio;

  function change(update: () => void) { update(); setCurrent(null); setCopyText(""); setNote(""); }
  function pick(name: string) {
    change(() => setProduct(name)); setQuery(""); setOpen(false); setResults([]); setSearchNote("");
    searchVersion.current++;
  }
  async function search() {
    if (!released) { setSearchNote("Busca oficial indisponível neste ambiente. Nenhum produto fictício será exibido."); return; }
    if (inFlight.current) return;
    const term = query.trim();
    if (!term) { setSearchNote("Digite o nome do produto para pesquisar."); return; }
    const version = ++searchVersion.current;
    inFlight.current = true; setBusy(true); setOpen(true); setResults([]); setSearchNote("Consultando a Shopee…");
    try {
      const result = await searchShopeeGarimpo(catalogRequest(term, 1));
      if (version !== searchVersion.current) return;
      if (result.status !== "success" || result.page !== 1) { setSearchNote(result.status === "error" ? result.message : "Não foi possível confirmar a página de resultados."); return; }
      const names = [...new Set(officialCatalogRows(result.products, "com").map(row => studioProductName(row.normalizedOffer.product.title)).filter(Boolean))];
      setResults(names); setSearchNote(names.length ? "Escolha um produto." : "Nenhum produto encontrado.");
    } catch { if (version === searchVersion.current) setSearchNote("Não foi possível consultar as ofertas. Tente novamente."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product) { setNote("Escolha um produto antes de organizar o briefing."); return; }
    if (video && model === "livre" && !prompt.trim()) { setNote("Escreva seu prompt para organizar o roteiro."); return; }
    const draft = makeContentBriefing({ productName: product, benefit, format: kind, channel: video ? "Instagram Reels" : ratio === "9:16" ? "Instagram Reels" : "Instagram Feed" });
    if (!draft) { setNote("Revise os dados do produto e o destaque."); return; }
    const text = draft.text + "\n\nPREFERÊNCIAS EDITORIAIS (não são configurações de um provedor)\n" +
      (video ? "Modelo: " + modelLabel + "\nNarração: " + voice + "\nDuração: 8s · 9:16" + (model === "livre" ? "\nPrompt proposto: " + prompt.trim() : "") : "Formato: " + ratio + "\nEstilo: " + style);
    const entry = { title: product, format, text };
    setCurrent(entry); setHistory(old => [entry, ...old].slice(0, 10)); setCopyText("");
    setNote("Briefing organizado. A geração de mídia não está disponível; nenhum crédito foi consumido.");
  }
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setCopyText(""); setNote("Texto copiado."); }
    catch { setCopyText(text); setNote("Não foi possível copiar automaticamente. Selecione o texto abaixo."); }
  }
  function download(text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "luminar-briefing.txt"; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <>
    <div className="page-head stu-head"><div><h1>Estúdio</h1><p className="sub">Escolha um produto e crie o conteúdo para divulgar.</p></div>
      <div className="seg" role="group" aria-label="Tipo de conteúdo">{([["image", "Imagem", "image"], ["video", "Vídeo", "wand"]] as const).map(([id, label, glyph]) =>
        <button type="button" key={id} aria-pressed={kind === id} onClick={() => change(() => setKind(id))}>{icon(glyph)}{label}</button>)}</div></div>
    <section className="stu">
      <form className="panel" onSubmit={submit}>
        <Step n={1} title="Produto">
          <div className="combo">{icon("search")}<input ref={searchField} type="search" aria-label="Pesquisar produto" aria-controls="es-res" placeholder="Pesquisar produto" value={query} maxLength={100}
            onChange={event => { setQuery(event.target.value); searchVersion.current++; setResults([]); setOpen(false); setSearchNote(""); }}
            onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void search(); } else if (event.key === "ArrowDown" && open && results.length) { event.preventDefault(); resultsRef.current?.querySelector("button")?.focus(); } else if (event.key === "Escape") { searchVersion.current++; setOpen(false); setSearchNote(""); } }} />
            <div ref={resultsRef} className="results" id="es-res" hidden={!open} aria-label="Produtos encontrados" onKeyDown={event => { if (event.key === "Escape") { setOpen(false); searchField.current?.focus(); } }}>{results.map(name => <button key={name} type="button" onClick={() => { pick(name); searchField.current?.focus(); }}><span className="two"><b>{name}</b><span>Shopee</span></span></button>)}</div></div>
          <button className="btn btn-ln btn-sm" type="button" disabled={busy} onClick={() => void search()}>Pesquisar</button>
          <p className="sub" role="status">{searchNote}</p>
          {product && <div className="picked"><span className="two"><b>{product}</b><span>Shopee · revise antes de divulgar</span></span></div>}
        </Step>
        {video ? <>
          <Step n={2} title="Modelo do vídeo"><div className="models">{models.map(([id, label, glyph, detail]) =>
            <button className="opt" type="button" key={id} aria-pressed={model === id} onClick={() => change(() => setModel(id))}><span className="mic">{icon(glyph)}</span><b>{label}</b><small>{detail}</small></button>)}</div>
            {model === "livre" ? <><label className="l" htmlFor="es-livre">Seu prompt</label><textarea id="es-livre" maxLength={500} placeholder="Descreva a cena, quem aparece e o que deve ser dito" value={prompt} onChange={event => change(() => setPrompt(event.target.value))}/></> :
              <><label className="l" htmlFor="es-obs">Destaque (opcional)</label><textarea id="es-obs" maxLength={140} placeholder="Ex.: frete grátis hoje" value={benefit} onChange={event => change(() => setBenefit(event.target.value))}/></>}
          </Step>
          <div className="blk"><div className="duo">
            <Step n={3} title="Narração"><div className="opts">{["Feminina","Masculina"].map(v => <button className="opt" type="button" key={v} aria-pressed={voice === v} onClick={() => change(() => setVoice(v))}><b>{v}</b><small>{v === "Feminina" ? "Narradora" : "Narrador"}</small></button>)}</div></Step>
            <Step n={4} title="Duração"><div className="opts"><button className="opt dur" type="button" aria-pressed="true" onClick={() => setNote("O formato aprovado é de 8 segundos.")}><b className="num">8s</b><small>Menos créditos</small></button><button className="opt dur" type="button" aria-pressed="false" onClick={() => setNote("10 segundos não está disponível. O roteiro permanece com 8 segundos.")}><b className="num">10s</b><small>Mais créditos</small></button></div></Step>
          </div><p className="credit">{icon("clock")}<span>Duração aprovada: 8 segundos. Nenhum crédito será consumido nesta etapa.</span></p></div>
        </> : <>
          <Step n={2} title="Formato"><div className="opts">{ratios.map(([id,label,width]) => <button className="opt" type="button" key={id} aria-pressed={ratio === id} onClick={() => change(() => setRatio(id))}><span className="shape" style={{width}}/><b>{label}</b><small>{id}</small></button>)}</div></Step>
          <Step n={3} title="Estilo"><div className="opts">{styles.map(s => <button className="opt" type="button" key={s} aria-pressed={style === s} onClick={() => change(() => setStyle(s))}><b>{s}</b></button>)}</div><label className="l" htmlFor="es-obs">Destaque (opcional)</label><textarea id="es-obs" maxLength={140} placeholder="Ex.: frete grátis hoje" value={benefit} onChange={event => change(() => setBenefit(event.target.value))}/></Step>
        </>}
        <p className="sub">Planejamento textual gratuito. O botão organiza o briefing; não gera mídia. Canal sugerido: {video || ratio === "9:16" ? "Instagram Reels" : "Instagram Feed"}.</p>
        <button className="btn btn-or go" type="submit">{icon("wand")} {video ? "Gerar vídeo" : "Gerar imagem"}</button>
        <p role="status" className="sub">{note}</p>
      </form>
      <div className="stage"><div className="stage-h"><h2>Prévia</h2><span className="num">{format}</span></div>
        <div className="stage-body"><div className="art" data-f={video ? "9:16" : ratio}><span className="tag">{video ? modelLabel : style}</span><div className="art-ic">{video ? <span className="play" aria-hidden="true"/> : icon("image")}</div><div className="cap"><b>{product || "Nenhum produto selecionado"}</b><span>Prévia de composição · sem mídia gerada</span></div></div></div>
        {current && <div className="copybox"><h3>{video ? "Roteiro" : "Legenda"}</h3><p style={{whiteSpace: "pre-wrap", overflowWrap: "anywhere"}}>{current.text}</p><button className="btn btn-dk btn-sm" type="button" onClick={() => void copy(current.text)}>{icon("copy")} Copiar texto</button><button className="btn btn-ln btn-sm" type="button" onClick={() => download(current.text)}>Baixar texto</button></div>}
      </div>
    </section>
    {copyText && <section className="card card-pad"><label htmlFor="studio-copy">Copiar texto manualmente</label><textarea id="studio-copy" className="link-copy-output" readOnly value={copyText} onFocus={event => event.currentTarget.select()} /></section>}
    <section className="card card-pad"><div className="card-h"><div><h2 className="h2">Suas criações</h2><p className="sub">Briefings locais desta abertura do Estúdio e histórico privado de mídia quando disponível.</p></div><Link className="btn btn-ln btn-sm" href="/affiliate/studio/biblioteca">Minha biblioteca</Link></div>
      {loadHistory && <OfficialCreationHistory load={loadHistory} />}
      {history.length ? <div className="hist">{history.map((entry,i) => <div key={i}><span className="two"><b>{entry.title}</b><span>{entry.format}</span></span><button className="icon-btn" type="button" aria-label={"Copiar texto de " + entry.title} onClick={() => void copy(entry.text)}>{icon("copy")}</button></div>)}</div> : <div className="empty"><span className="empty-ic">{icon("wand")}</span><h3>{loadHistory ? "Nenhum briefing nesta abertura" : "Nada criado ainda"}</h3><p>{loadHistory ? "O briefing local aparece aqui após organizar." : "Sua primeira criação aparece aqui."}</p></div>}
    </section>
  </>;
}
