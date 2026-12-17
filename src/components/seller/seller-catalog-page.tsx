"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Boxes, CircleAlert, Package, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { createSellerProduct, listSellerProducts, listSellerWorkspaces, selectSellerWorkspace, updateSellerProduct } from "@/app/actions/seller-catalog";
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
  item_condition: "new" | "used" | "refurbished";
  status: "draft" | "active" | "archived";
};

type ProductForm = {
  title: string;
  sku: string;
  brand: string;
  categoryName: string;
  description: string;
  itemCondition: "new" | "used" | "refurbished";
  status: "draft" | "active" | "archived";
};

const EMPTY_FORM: ProductForm = {
  title: "",
  sku: "",
  brand: "",
  categoryName: "",
  description: "",
  itemCondition: "new",
  status: "draft"
};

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
    item_condition: row.item_condition ?? "new",
    status: row.status
  }));
}

export function SellerCatalogPage() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<SellerCatalogStatusFilter>("all");
  const [products, setProducts] = useState<ProductRow[]>([]);\n  const [workspaces, setWorkspaces] = useState<{ id: string; name: string; role: string }[]>([]);\n  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState("");\n  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);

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
        const options = await listSellerWorkspaces();
        if (!active) return;
        if (options.status !== "success") {
          setLoadError(options.message);
          return;
        }
        setWorkspaces(options.workspaces);
        const selected = options.selectedWorkspaceId;
        if (!selected) {
          setLoadError("Selecione um workspace para consultar seu catálogo.");
          return;
        }
        const selection = await selectSellerWorkspace({ workspaceId: selected });
        if (!active) return;
        if (selection.status !== "success") {
          setLoadError(selection.message);
          return;
        }
        setSelectedWorkspaceId(selected);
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
          setWorkspaceLoading(false);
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

  function clearFilters() {
    setQuery("");
    setStatus("all");
  }

  async function changeWorkspace(workspaceId: string) {
    setLoading(true);
    setLoadError("");
    setSelectedWorkspaceId("");
    try {
      const selection = await selectSellerWorkspace({ workspaceId });
      if (selection.status !== "success") {
        setLoadError(selection.message);
        return;
      }
      setSelectedWorkspaceId(workspaceId);
      const result = await listSellerProducts();
      if (result.status === "success") {
        setProducts(toProductRows(result.data));
      } else {
        setProducts([]);
        setLoadError(result.message);
      }
    } catch {
      setProducts([]);
      setLoadError("Não foi possível trocar de workspace.");
    } finally {
      setLoading(false);
    }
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
      description: product.description ?? "",
      itemCondition: product.item_condition,
      status: product.status
    });
    setFeedback("");
    setEditorOpen(true);
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback("");
    const payload = {
      title: form.title,
      sku: form.sku || null,
      brand: form.brand || null,
      categoryName: form.categoryName || null,
      description: form.description || null,
      itemCondition: form.itemCondition,
      status: form.status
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

        {workspaces.length > 0 ? (
          <section className="flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Workspace selecionado">
            <div>
              <p className="text-xs font-semibold text-neutral-500">Workspace</p>
              <p className="text-sm text-neutral-800">{workspaces.find((workspace) => workspace.id === selectedWorkspaceId)?.name ?? "Selecione um workspace"}</p>
            </div>
            {workspaces.length > 1 ? (
              <label className="flex items-center gap-2">
                <span className="text-xs font-medium text-neutral-500">Trocar</span>
                <select aria-label="Selecionar workspace" value={selectedWorkspaceId} disabled={workspaceLoading || loading} onChange={(event) => void changeWorkspace(event.target.value)} className="min-h-10 min-w-[190px] rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100">
                  {!selectedWorkspaceId ? <option value="">Selecione</option> : null}
                  {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
                </select>
              </label>
            ) : null}
          </section>
        ) : null}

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
                Cadastre e organize seus produtos em um catálogo central. A publicação nos marketplaces será habilitada após a conexão oficial de cada canal.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 sm:self-auto"
            >
              <Plus size={16} aria-hidden="true" />
              Novo produto
            </button>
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
                        <button type="button" onClick={() => product && openEditForm(product)} className="min-h-9 rounded-lg border border-neutral-200 px-3 text-xs font-semibold text-neutral-700 hover:border-violet-200 hover:text-violet-800">Editar</button>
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
