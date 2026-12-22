import Link from "next/link";
import { ArrowLeft, ArrowRight, Clapperboard, Download, FolderOpen, Image, LockKeyhole } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import styles from "@/components/affiliate/content-studio.module.css";
import { resolveMediaLibrary } from "@/lib/affiliate/media-library-access";
import { libraryHref, libraryPage, parseLibraryQuery, LIBRARY_PAGE_SIZE, type LibraryFilter, type LibraryItem } from "@/lib/affiliate/media-library-page";

export const dynamic = "force-dynamic";
const filters: { id: LibraryFilter; label: string }[] = [
  { id: "todos", label: "Todos" }, { id: "imagens", label: "Imagens" }, { id: "videos", label: "Vídeos" }
];
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "America/Sao_Paulo" });
const formatSize = (value: number) => value < 1024 ? value + " B" : value < 1048576
  ? new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value / 1024) + " KB"
  : new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value / 1048576) + " MB";

export default async function LibraryRoute({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = parseLibraryQuery(await searchParams);
  const access = await resolveMediaLibrary();
  let rows: LibraryItem[] = [];
  let status: "closed" | "denied" | "unavailable" | "ready" = access.status;
  if (access.status === "ready" && query) {
    try { rows = await access.library.list(access.workspaceId, query.cursor, LIBRARY_PAGE_SIZE + 1); }
    catch { status = "unavailable"; }
  }
  const kind = query?.filter ?? "todos";
  const page = libraryPage(rows, kind);
  const ready = status === "ready" && !!query;
  const message = !query ? ["Página inválida", "Volte ao início da biblioteca para continuar."] :
    status === "closed" ? ["Biblioteca em preparação", "Seus arquivos ficarão disponíveis aqui após a liberação da geração e a validação de segurança."] :
    status === "denied" ? ["Acesso indisponível", "Confirme sua conta e selecione um workspace autorizado."] :
    status === "unavailable" ? ["Não foi possível carregar a biblioteca", "Tente novamente em instantes."] :
    ["Nenhum arquivo disponível nesta página", "A biblioteca mostra apenas arquivos concluídos e autorizados para sua conta."];
  return <WorkspaceShell hub="affiliate" activeItem="content">
    <main className={styles.page}>
      <div className={styles.content}>
        <nav className={styles.breadcrumb} aria-label="Navegação estrutural">
          <Link href="/affiliate/studio"><ArrowLeft size={14} aria-hidden="true" /> Estúdio de conteúdo</Link>
          <span aria-hidden="true">/</span><span aria-current="page">Biblioteca</span>
        </nav>
        <header className={styles.header}>
          <div><h1>Minha biblioteca</h1><p className={styles.lead}>Imagens e vídeos concluídos da sua conta, reunidos em um só lugar.</p></div>
          <Link className={styles.libraryAction} href="/affiliate/studio"><ArrowLeft size={16} aria-hidden="true" /> Voltar ao Estúdio</Link>
        </header>
        <section className={styles.libraryPanel} aria-label="Arquivos da biblioteca">
          {ready && <div className={styles.libraryToolbar}>
            <nav aria-label="Filtrar esta página" className={styles.libraryFilters}>
              {filters.map(item => <Link key={item.id} aria-current={kind === item.id ? "page" : undefined} href={libraryHref(item.id, query.cursor)} prefetch={false}>{item.label}</Link>)}
            </nav>
            <span>Filtro desta página</span>
          </div>}
          {!ready || page.items.length === 0 ? <div className={styles.libraryEmpty}>
            <span className={styles.libraryEmptyIcon}>{ready ? <FolderOpen size={26} aria-hidden="true" /> : <LockKeyhole size={26} aria-hidden="true" />}</span>
            <h2>{message[0]}</h2><p>{message[1]}</p>
            {!query && <Link className={styles.libraryAction} href={libraryHref("todos")}>Ir ao início</Link>}
            {status === "unavailable" && query && <Link className={styles.libraryAction} href={libraryHref(kind, query.cursor)} prefetch={false}>Tentar novamente</Link>}
          </div> : <ul className={styles.libraryList}>
            {page.items.map(item => {
              const video = item.mime === "video/mp4";
              const Icon = video ? Clapperboard : Image;
              return <li key={item.assetId} className={styles.libraryRow}>
                <span className={styles.libraryTypeIcon}><Icon size={22} aria-hidden="true" /></span>
                <div className={styles.libraryFile}><strong>{item.productName}</strong><span>{video ? "MP4" : item.mime === "image/png" ? "PNG" : "JPEG"} · {formatSize(item.byteLength)} · <time dateTime={item.registeredAt}>{date.format(new Date(item.registeredAt))}</time></span></div>
                <a className={styles.libraryAction} href={"/api/affiliate/studio/library/" + item.assetId} aria-label={"Baixar " + item.productName}><Download size={16} aria-hidden="true" /> Baixar</a>
              </li>;
            })}
          </ul>}
          {ready && (query.cursor || page.next) && <nav aria-label="Paginação da biblioteca" className={styles.libraryPagination}>
            {query.cursor && <Link className={styles.libraryAction} href={libraryHref(kind)} prefetch={false}>Primeira página</Link>}
            {page.next && <Link className={styles.libraryAction} href={libraryHref(kind, page.next)} prefetch={false}>Próxima página <ArrowRight size={15} aria-hidden="true" /></Link>}
          </nav>}
        </section>
        <p className={styles.libraryPrivacy}><LockKeyhole size={14} aria-hidden="true" /> Seus arquivos são privados. Consultar e baixar não consome créditos.</p>
      </div>
    </main>
  </WorkspaceShell>;
}
