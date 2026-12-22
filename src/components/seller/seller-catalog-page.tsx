"use client";

import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Boxes, CircleAlert, Download, FileSpreadsheet, Package, Plus, Search, SlidersHorizontal, Upload, X } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import {
  createSellerProduct,
  getSellerCatalogCsvImportEnabled,
  importSellerProducts,
  listSellerProducts,
  listSellerWorkspaces,
  updateSellerProduct
} from "@/app/actions/seller-catalog";
import { parseSellerCatalogImportCsv, type SellerCatalogImportPreview } from "@/lib/seller-catalog-import";
import {
  filterSellerCatalogItems,
  type SellerCatalogItem,
  type SellerCatalogStatusFilter
} from "@/lib/seller-catalog";

type ProductRow = {
  id: string;
  title: string;
  description: string | null;
  sku: string | null;
  brand: string | null;
  category_name: string | null;
  gtin: string | null;
  weight_grams: number | null;
  length_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  item_condition: "new" | "used" | "refurbished";
  status: "draft" | "active" | "archived";
};

type ProductForm = {
  title: string;
  sku: string;
  brand: string;
  categoryName: string;
  gtin: string;
  weightGrams: string;
  lengthMm: string;
  widthMm: string;
  heightMm: string;
  description: string;
  itemCondition: "new" | "used" | "refurbished";
  status: "draft" | "active" | "archived";
};

const EMPTY_FORM: ProductForm = {
  title: "",
  sku: "",
  brand: "",
  categoryName: "",
  gtin: "",
  weightGrams: "",
  lengthMm: "",
  widthMm: "",
  heightMm: "",
  description: "",
  itemCondition: "new",
  status: "draft"
};

function parseOptionalNonNegativeInteger(value: string): number | null | undefined {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 2_147_483_647
    ? parsed
    : undefined;
}

function toProductRows(value: unknown[]): ProductRow[] {
  return value.filter((item): item is ProductRow => {
    if (!item || typeof item !== "object") return false;
    const row = item as Partial<ProductRow>;
    return typeof row.id === "string" && typeof row.title === "string" &&
      (row.status === "draft" || row.status === "active" || row.status === "archived");
  }).map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description ?? null,
    sku: row.sku ?? null,
    brand: row.brand ?? null,
    category_name: row.category_name ?? null,
    gtin: row.gtin ?? null,
    weight_grams: row.weight_grams ?? null,
    length_mm: row.length_mm ?? null,
    width_mm: row.width_mm ?? null,
    height_mm: row.height_mm ?? null,
    item_condition: row.item_condition ?? "new",
    status: row.status
  }));
}

export function SellerCatalogPage() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<SellerCatalogStatusFilter>("all");
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [csvImportEnabled, setCsvImportEnabled] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importSaving, setImportSaving] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [importPreview, setImportPreview] = useState<SellerCatalogImportPreview | null>(null);
  const [importError, setImportError] = useState("");
  const [importFeedback, setImportFeedback] = useState("");
  const [importIdempotencyKey, setImportIdempotencyKey] = useState("");

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listSellerProducts();
      if (result.status === "success") {
        setProducts(toProductRows(result.data));
        setLoadError("");
      } else {
        setProducts([]);
        setLoadError(result.message);
      }
    } catch {
      setProducts([]);
      setLoadError("O serviço do catálogo está indisponível. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initializeCatalog() {
      try {
        const [options, importEnabled] = await Promise.all([
          listSellerWorkspaces(),
          getSellerCatalogCsvImportEnabled()
        ]);
        if (!active) return;
        setCsvImportEnabled(importEnabled);
        if (options.status !== "success") {
          setLoadError(options.message);
          return;
        }
        const selected = options.selectedWorkspaceId;
        if (!selected) {
          setLoadError("Selecione um workspace para consultar seu catálogo.");
          return;
        }
        const result = await listSellerProducts();
        if (!active) return;
        if (result.status === "success") {
          setProducts(toProductRows(result.data));
          setLoadError("");
        } else {
          setLoadError(result.message);
        }
      } catch {
        if (active) setLoadError("O serviço do catálogo está indisponível. Tente novamente.");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void initializeCatalog();
    return () => { active = false; };
  }, []);

  const catalogItems = useMemo<SellerCatalogItem[]>(() => products.map((product) => ({
    id: product.id,
    title: product.title,
    sku: product.sku ?? "",
    marketplaceId: "catalog",
    status: product.status === "active" ? "active" : "inactive"
  })), [products]);

  const filteredItems = useMemo(() => filterSellerCatalogItems(catalogItems, {
    query,
    marketplaceId: "all",
    status
  }), [catalogItems, query, status]);
  const hasActiveFilters = query.trim().length > 0 || status !== "all";
  const exportHref = useMemo(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (status !== "all") params.set("status", status);
    const search = params.toString();
    return `/api/seller/products/export${search ? `?${search}` : ""}`;
  }, [query, status]);

  function clearFilters() {
    setQuery("");
    setStatus("all");
  }


  function openCreateForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFeedback("");
    setEditorOpen(true);
  }

  function openEditForm(product: ProductRow) {
    setEditingId(product.id);
    setForm({
      title: product.title,
      sku: product.sku ?? "",
      brand: product.brand ?? "",
      categoryName: product.category_name ?? "",
      gtin: product.gtin ?? "",
      weightGrams: product.weight_grams?.toString() ?? "",
      lengthMm: product.length_mm?.toString() ?? "",
      widthMm: product.width_mm?.toString() ?? "",
      heightMm: product.height_mm?.toString() ?? "",
      description: product.description ?? "",
      itemCondition: product.item_condition,
      status: product.status
    });
    setFeedback("");
    setEditorOpen(true);
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    setImportLoading(true);
    setImportError("");
    setImportFeedback("");
    setImportPreview(null);
    setImportFileName(file.name);
    setImportIdempotencyKey("");

    try {
      if (!file.name.toLocaleLowerCase("pt-BR").endsWith(".csv")) {
        setImportError("Selecione um arquivo com extensão .csv.");
        return;
      }
      if (file.size > 1_000_000) {
        setImportError("O arquivo ultrapassa o limite de 1 MB.");
        return;
      }

      const parsed = parseSellerCatalogImportCsv(await file.text());
      if ("error" in parsed) {
        setImportError(parsed.error);
        return;
      }

      setImportPreview(parsed);
      if (parsed.products.length > 0 && parsed.issues.length === 0) {
        setImportIdempotencyKey(window.crypto.randomUUID());
      }
    } catch {
      setImportError("Não foi possível ler este arquivo. Verifique se ele é um CSV válido.");
    } finally {
      setImportLoading(false);
    }
  }

  async function confirmCsvImport() {
    if (!importPreview || importPreview.issues.length > 0 ||
        importPreview.products.length === 0 || !importIdempotencyKey || importSaving) {
      return;
    }

    setImportSaving(true);
    setImportFeedback("");
    try {
      const result = await importSellerProducts({
        idempotencyKey: importIdempotencyKey,
        products: importPreview.products
      });

      if (result.status === "error") {
        setImportFeedback(result.message);
        return;
      }

      const summary = result.data.replayed
        ? `Este arquivo já havia sido processado. ${result.data.importedCount} produtos importados e ${result.data.skippedCount} ignorados.`
        : `Importação concluída: ${result.data.importedCount} produtos importados e ${result.data.skippedCount} ignorados por SKU existente.`;
      setImportFeedback(summary);
      setFeedback(summary);
      setImportOpen(false);
      setImportPreview(null);
      setImportFileName("");
      setImportIdempotencyKey("");
      await loadProducts();
    } catch {
      // Keep the idempotency key so a retry after a network interruption
      // can retrieve the original receipt rather than duplicate the batch.
      setImportFeedback("Não foi possível confirmar a importação. Você pode tentar novamente com segurança.");
    } finally {
      setImportSaving(false);
    }
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");

    const weightGrams = parseOptionalNonNegativeInteger(form.weightGrams);
    const lengthMm = parseOptionalNonNegativeInteger(form.lengthMm);
    const widthMm = parseOptionalNonNegativeInteger(form.widthMm);
    const heightMm = parseOptionalNonNegativeInteger(form.heightMm);
    if ([weightGrams, lengthMm, widthMm, heightMm].some((value) => value === undefined)) {
      setFeedback("Peso e dimensões devem ser números inteiros entre 0 e 2.147.483.647.");
      return;
    }

    setSaving(true);
    const payload = {
      title: form.title,
      sku: form.sku || null,
      brand: form.brand || null,
      categoryName: form.categoryName || null,
      gtin: form.gtin.trim() || null,
      description: form.description || null,
      itemCondition: form.itemCondition,
      status: form.status,
      weightGrams,
      lengthMm,
      widthMm,
      heightMm
    };
    try {
      const result = editingId
        ? await updateSellerProduct({ productId: editingId, changes: payload })
        : await createSellerProduct(payload);
      if (result.status === "success") {
        setEditorOpen(false);
        setFeedback(editingId ? "Produto atualizado." : "Produto cadastrado.");
        await loadProducts();
      } else {
        setFeedback(result.message);
      }
    } catch {
      setFeedback("Não foi possível concluir a operação. Verifique sua conexão e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <WorkspaceShell hub="seller" activeItem="products">
      <main className="mx-auto w-full max-w-[1440px] space-y-7 px-4 py-7 sm:px-6 sm:py-9 lg:px-9 lg:py-10">
        <nav className="flex items-center gap-2 text-xs text-neutral-400" aria-label="Navegação estrutural">
          <Link href="/seller" className="hover:text-violet-700">Seller</Link>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-neutral-700">Produtos</span>
        </nav>



        <section aria-labelledby="catalog-title">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-700">
                <Package size={14} aria-hidden="true" />
                Operação do Seller
              </div>
              <h1 id="catalog-title" className="text-3xl font-semibold tracking-[-0.045em] text-neutral-950 sm:text-4xl">
                Catálogo de produtos
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-500">
                Cadastre e organize os produtos da sua operação Shopee. A publicação, o estoque e os pedidos serão habilitados depois da conexão oficial da API Seller; os outros marketplaces permanecem bloqueados e aparecem como Em breve.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {!loading && !loadError && csvImportEnabled ? (
                <button
                  type="button"
                  onClick={() => {
                    if (importOpen) {
                      setImportOpen(false);
                      setImportPreview(null);
                      setImportFileName("");
                      setImportError("");
                      setImportFeedback("");
                      setImportIdempotencyKey("");
                    } else {
                      setImportOpen(true);
                      setImportFeedback("");
                    }
                  }}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 text-sm font-semibold text-neutral-700 transition-colors hover:border-violet-200 hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
                >
                  <FileSpreadsheet size={15} aria-hidden="true" />
                  Importar CSV
                </button>
              ) : null}
              {!loading && !loadError ? (
                <Link
                  href={exportHref}
                  prefetch={false}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 text-sm font-semibold text-neutral-700 transition-colors hover:border-violet-200 hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
                >
                  <Download size={15} aria-hidden="true" />
                  Exportar CSV
                </Link>
              ) : null}
              <button
                type="button"
                onClick={openCreateForm}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
              >
                <Plus size={16} aria-hidden="true" />
                Novo produto
              </button>
            </div>
          </div>
        </section>

        {loadError ? (
          <section className="flex flex-col gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 sm:flex-row sm:items-start sm:p-5" aria-live="polite">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 ring-1 ring-amber-200/80">
              <CircleAlert size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-neutral-900">Catálogo indisponível neste ambiente</h2>
              <p className="mt-1 text-sm leading-6 text-neutral-600">{loadError}</p>
              <p className="mt-1 text-xs leading-5 text-neutral-500">A interface está conectada às operações seguras do servidor. A autenticação e a liberação do catálogo permanecem protegidas até a conclusão da configuração.</p>
            </div>
            <button type="button" onClick={() => void loadProducts()} className="min-h-9 self-start text-sm font-semibold text-violet-700 hover:text-violet-900">
              Tentar novamente
            </button>
          </section>
        ) : null}

        {importOpen && csvImportEnabled && !loadError ? (
          <section className="space-y-4 rounded-2xl border border-violet-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="csv-import-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="csv-import-title" className="text-base font-semibold text-neutral-950">Importar produtos por CSV</h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-neutral-500">
                  Use um arquivo CSV separado por ponto e vírgula, como o exportado pela Luminar. A prévia valida as linhas antes de gravar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImportOpen(false);
                  setImportPreview(null);
                  setImportFileName("");
                  setImportError("");
                  setImportFeedback("");
                  setImportIdempotencyKey("");
                }}
                aria-label="Fechar importação CSV"
                className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-5 text-center transition hover:border-violet-300 hover:bg-violet-50/40">
              <Upload size={19} className="text-violet-700" aria-hidden="true" />
              <span className="text-sm font-semibold text-neutral-800">Selecionar arquivo CSV</span>
              <span className="text-xs text-neutral-500">Até 1 MB e 250 produtos por lote</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => void handleImportFile(event)}
                disabled={importLoading || importSaving}
                className="sr-only"
                aria-label="Selecionar arquivo CSV para importar"
              />
            </label>

            {importFileName ? (
              <p className="text-xs text-neutral-500" aria-live="polite">
                Arquivo selecionado: <span className="font-semibold text-neutral-700">{importFileName}</span>
              </p>
            ) : null}
            {importLoading ? (
              <p className="text-sm text-neutral-500" role="status">Lendo e validando a planilha...</p>
            ) : null}
            {importError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{importError}</p>
            ) : null}

            {importPreview ? (
              <div className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-xs text-neutral-500">Linhas lidas</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-neutral-900">{importPreview.rowCount}</p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-xs text-neutral-500">Linhas válidas</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-neutral-900">{importPreview.products.length}</p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-xs text-neutral-500">Erros / avisos</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-neutral-900">{importPreview.issues.length} / {importPreview.warnings.length}</p>
                  </div>
                </div>

                {importPreview.products.length > 0 ? (
                  <div className="overflow-hidden rounded-xl border border-neutral-200">
                    <div className="border-b border-neutral-100 bg-neutral-50 px-3 py-2">
                      <h3 className="text-xs font-semibold text-neutral-700">Prévia dos produtos que serão enviados</h3>
                    </div>
                    <ul className="divide-y divide-neutral-100">
                      {importPreview.products.slice(0, 8).map((product, index) => (
                        <li key={`preview-${index}-${product.sku ?? product.title}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-neutral-800">{product.title}</p>
                            <p className="mt-0.5 text-xs text-neutral-500">
                              SKU: {product.sku || "Não informado"} · {product.brand || "Sem marca"}
                            </p>
                          </div>
                          <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-medium text-neutral-600">
                            {product.status === "active" ? "Ativo" : product.status === "archived" ? "Arquivado" : "Rascunho"}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {importPreview.products.length > 8 ? (
                      <p className="border-t border-neutral-100 px-3 py-2 text-xs text-neutral-500">
                        Mais {importPreview.products.length - 8} produtos válidos serão incluídos no lote.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {importPreview.issues.length > 0 ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                    <h3 className="text-sm font-semibold text-rose-800">Corrija os erros antes de importar</h3>
                    <ul className="mt-2 grid gap-1.5 text-xs leading-5 text-rose-700">
                      {importPreview.issues.slice(0, 8).map((issue, index) => (
                        <li key={`issue-${issue.rowNumber}-${issue.field}-${index}`}>
                          Linha {issue.rowNumber} · {issue.field}: {issue.message}
                        </li>
                      ))}
                    </ul>
                    {importPreview.issues.length > 8 ? (
                      <p className="mt-2 text-xs text-rose-700">E mais {importPreview.issues.length - 8} erros.</p>
                    ) : null}
                  </div>
                ) : null}

                {importPreview.warnings.length > 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                    <h3 className="text-sm font-semibold text-amber-800">Avisos de SKU repetido</h3>
                    <ul className="mt-2 grid gap-1.5 text-xs leading-5 text-amber-800">
                      {importPreview.warnings.slice(0, 8).map((warning, index) => (
                        <li key={`warning-${warning.rowNumber}-${index}`}>
                          Linha {warning.rowNumber}: {warning.message}
                        </li>
                      ))}
                    </ul>
                    {importPreview.warnings.length > 8 ? (
                      <p className="mt-2 text-xs text-amber-800">E mais {importPreview.warnings.length - 8} avisos.</p>
                    ) : null}
                    <p className="mt-2 text-xs text-amber-800">O banco manterá o primeiro produto com cada SKU e ignorará duplicatas existentes.</p>
                  </div>
                ) : null}

                {importPreview.issues.length === 0 && importPreview.products.length > 0 ? (
                  <p className="text-xs leading-5 text-emerald-700">Prévia válida. Nenhum dado será gravado até você confirmar a importação.</p>
                ) : null}
              </div>
            ) : null}

            {importFeedback ? (
              <p className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-700" role="status">{importFeedback}</p>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setImportPreview(null);
                  setImportFileName("");
                  setImportError("");
                  setImportIdempotencyKey("");
                  setImportFeedback("");
                }}
                disabled={importSaving || importLoading}
                className="min-h-10 rounded-lg border border-neutral-200 px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
              >
                Limpar arquivo
              </button>
              <button
                type="button"
                onClick={() => void confirmCsvImport()}
                disabled={!importPreview || importPreview.issues.length > 0 || importPreview.products.length === 0 || !importIdempotencyKey || importSaving || importLoading}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {importSaving ? "Importando..." : "Confirmar importação"}
              </button>
            </div>
          </section>
        ) : null}

        {!loadError && products.length === 0 && !loading ? (
          <section className="flex flex-col gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 sm:flex-row sm:items-start sm:p-5" aria-label="Estado das integrações">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 ring-1 ring-amber-200/80">
              <CircleAlert size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-neutral-900">Nenhum marketplace está conectado</h2>
              <p className="mt-1 text-sm leading-6 text-neutral-600">
                Você pode cadastrar produtos no catálogo central. A importação e publicação dependem da conexão oficial e da autorização de cada marketplace.
              </p>
            </div>
            <Link href="/seller#marketplaces" className="inline-flex min-h-9 shrink-0 items-center gap-1.5 self-start text-sm font-semibold text-violet-700 hover:text-violet-900">
              Ver marketplaces <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </section>
        ) : null}

        {editorOpen ? (
          <section className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby="product-editor-title">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 id="product-editor-title" className="text-lg font-semibold text-neutral-950">{editingId ? "Editar produto" : "Cadastrar produto"}</h2>
                <p className="mt-1 text-sm text-neutral-500">Os dados serão salvos no workspace autorizado pela sua sessão.</p>
              </div>
              <button type="button" onClick={() => setEditorOpen(false)} aria-label="Fechar formulário" className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submitProduct} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-semibold text-neutral-700">Nome do produto *</span>
                  <input required minLength={2} maxLength={200} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="min-h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" placeholder="Ex.: Camiseta básica algodão" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-700">SKU</span>
                  <input maxLength={100} value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} className="min-h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" placeholder="Código interno" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-700">Marca</span>
                  <input maxLength={120} value={form.brand} onChange={(event) => setForm({ ...form, brand: event.target.value })} className="min-h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" placeholder="Marca do produto" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-700">Categoria</span>
                  <input maxLength={120} value={form.categoryName} onChange={(event) => setForm({ ...form, categoryName: event.target.value })} className="min-h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" placeholder="Categoria" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-700">GTIN (código de barras)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={14}
                    pattern="([0-9]{8}|[0-9]{12,14})"
                    title="Informe 8, 12, 13 ou 14 dígitos."
                    value={form.gtin}
                    onChange={(event) => setForm({ ...form, gtin: event.target.value.replace(/[^0-9]/g, "") })}
                    className="min-h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                    placeholder="EAN / GTIN"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-700">Condição</span>
                  <select value={form.itemCondition} onChange={(event) => setForm({ ...form, itemCondition: event.target.value as ProductForm["itemCondition"] })} className="min-h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100">
                    <option value="new">Novo</option><option value="used">Usado</option><option value="refurbished">Recondicionado</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-700">Status</span>
                  <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as ProductForm["status"] })} className="min-h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100">
                    <option value="draft">Rascunho</option><option value="active">Ativo</option><option value="archived">Arquivado</option>
                  </select>
                </label>
                <details className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3 sm:col-span-2">
                  <summary className="cursor-pointer text-xs font-semibold text-neutral-700 outline-none marker:text-violet-600 focus-visible:ring-2 focus-visible:ring-violet-500">
                    Dimensões e peso (opcional)
                  </summary>
                  <p className="mt-2 text-xs leading-5 text-neutral-500">
                    Informe medidas em milímetros e peso em gramas. Esses dados podem ser usados na preparação dos anúncios.
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {([
                      ["weightGrams", "Peso (g)", "Ex.: 350"],
                      ["lengthMm", "Comprimento (mm)", "Ex.: 250"],
                      ["widthMm", "Largura (mm)", "Ex.: 180"],
                      ["heightMm", "Altura (mm)", "Ex.: 40"]
                    ] as const).map(([field, label, placeholder]) => (
                      <label key={field} className="space-y-1.5">
                        <span className="text-xs font-semibold text-neutral-700">{label}</span>
                        <input
                          type="number"
                          min={0}
                          max={2_147_483_647}
                          step={1}
                          inputMode="numeric"
                          value={form[field]}
                          onChange={(event) => setForm({ ...form, [field]: event.target.value })}
                          className="min-h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                          placeholder={placeholder}
                        />
                      </label>
                    ))}
                  </div>
                </details>
                <label className="space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-semibold text-neutral-700">Descrição</span>
                  <textarea maxLength={10000} rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" placeholder="Detalhes do produto (opcional)" />
                </label>
              </div>
              {feedback ? <p role="alert" className="text-sm text-rose-700">{feedback}</p> : null}
              <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-100 pt-4">
                <button type="button" onClick={() => setEditorOpen(false)} className="min-h-10 rounded-lg border border-neutral-200 px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-50">Cancelar</button>
                <button type="submit" disabled={saving} className="min-h-10 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60">{saving ? "Salvando..." : editingId ? "Salvar alterações" : "Cadastrar produto"}</button>
              </div>
            </form>
          </section>
        ) : null}

        {feedback && !editorOpen ? <p role="status" className="text-sm font-medium text-emerald-700">{feedback}</p> : null}

        <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5" aria-label="Buscar e filtrar catálogo">
          <div className="grid gap-3">
            <label className="relative block">
              <span className="sr-only">Buscar produtos</span>
              <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nome ou SKU" className="min-h-11 w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-4 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100" />
            </label>
          </div>
          <div className="mt-4 flex flex-col gap-3 border-t border-neutral-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por status">
              <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500"><SlidersHorizontal size={14} aria-hidden="true" />Status</span>
              {([{ id: "all", label: "Todos" }, { id: "active", label: "Ativos" }, { id: "inactive", label: "Inativos" }] as const).map((option) => (
                <button key={option.id} type="button" aria-pressed={status === option.id} onClick={() => setStatus(option.id)} className={status === option.id ? "min-h-8 rounded-lg bg-violet-50 px-3 text-xs font-semibold text-violet-800 ring-1 ring-violet-200" : "min-h-8 rounded-lg px-3 text-xs font-medium text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-900"}>{option.label}</button>
              ))}
            </div>
            {hasActiveFilters ? (
              <button type="button" onClick={clearFilters} className="inline-flex min-h-8 items-center gap-1.5 self-start text-xs font-semibold text-neutral-500 hover:text-violet-800 sm:self-auto"><X size={13} aria-hidden="true" />Limpar filtros</button>
            ) : <span className="text-xs text-neutral-400">Busca e filtros do catálogo central</span>}
          </div>
        </section>

        <section aria-labelledby="results-title" aria-live="polite">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="results-title" className="text-base font-semibold text-neutral-900">Produtos</h2>
            <span className="text-xs text-neutral-400">{loading ? "Carregando..." : `${filteredItems.length} resultados`}</span>
          </div>
          {loading ? (
            <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-neutral-200 bg-white text-sm text-neutral-500" role="status">Carregando catálogo...</div>
          ) : filteredItems.length > 0 ? (
            <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
              <ul className="divide-y divide-neutral-100">
                {filteredItems.map((item) => {
                  const product = products.find((candidate) => candidate.id === item.id);
                  return (
                    <li key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-900">{item.title}</p>
                        <p className="mt-1 text-xs text-neutral-500">SKU: {item.sku || "Não informado"} · {product?.brand || "Sem marca"} · {product?.category_name || "Sem categoria"}</p>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-600">{product?.status === "active" ? "Ativo" : product?.status === "archived" ? "Arquivado" : "Rascunho"}</span>
                        <div className="flex items-center gap-2">
                          <Link href={`/seller/products/${item.id}`} className="inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50">Detalhes</Link>
                          <button type="button" onClick={() => product && openEditForm(product)} className="min-h-9 rounded-lg border border-neutral-200 px-3 text-xs font-semibold text-neutral-700 hover:border-violet-200 hover:text-violet-800">Editar</button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white px-5 py-10 text-center sm:min-h-[340px]">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-neutral-50 text-neutral-400 ring-1 ring-neutral-200">{hasActiveFilters ? <Search size={21} aria-hidden="true" /> : <Boxes size={21} aria-hidden="true" />}</span>
              <h3 className="mt-5 text-base font-semibold text-neutral-900">{hasActiveFilters ? "Nenhum produto corresponde aos filtros atuais" : "Seu catálogo ainda está vazio"}</h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-neutral-500">{hasActiveFilters ? "Não há produtos para esta busca. Limpe os filtros ou cadastre um novo produto." : "Cadastre seu primeiro produto no catálogo central. Você poderá associá-lo a canais após conectar as integrações oficiais."}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {hasActiveFilters ? <button type="button" onClick={clearFilters} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-neutral-200 px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-50">Limpar filtros</button> : null}
                <button type="button" onClick={openCreateForm} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white hover:bg-violet-800"><Plus size={15} />Cadastrar produto</button>
              </div>
            </div>
          )}
        </section>

        <footer className="border-t border-neutral-200 py-5 text-xs leading-5 text-neutral-400">
          Os produtos exibidos vêm do catálogo central do workspace autorizado. Nenhum dado de marketplace é presumido ou simulado.
        </footer>
      </main>
    </WorkspaceShell>
  );
}
