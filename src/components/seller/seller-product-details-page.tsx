"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Boxes,
  CircleAlert,
  ExternalLink,
  Package,
  RefreshCw
} from "lucide-react";
import { getSellerProductDetails } from "@/app/actions/seller-catalog";
import { WorkspaceShell } from "@/components/workspace-shell";
import { getMarketplace } from "@/lib/marketplaces";

type DetailsResult = Awaited<ReturnType<typeof getSellerProductDetails>>;
type ProductDetails = Extract<DetailsResult, { status: "success" }>["data"];

const productStatusLabels: Record<ProductDetails["product"]["status"], string> = {
  draft: "Rascunho",
  active: "Ativo",
  archived: "Arquivado"
};

const conditionLabels: Record<ProductDetails["product"]["item_condition"], string> = {
  new: "Novo",
  used: "Usado",
  refurbished: "Recondicionado"
};

const listingStatusLabels: Record<
  ProductDetails["listings"][number]["listing_status"],
  string
> = {
  draft: "Rascunho",
  pending: "Pendente",
  published: "Publicado",
  paused: "Pausado",
  rejected: "Rejeitado",
  ended: "Encerrado",
  error: "Com erro"
};

const connectionStatusLabels: Record<string, string> = {
  pending_authorization: "Aguardando autorização",
  active: "Conectada",
  expired: "Expirada",
  needs_reauth: "Precisa reconectar",
  revocation_pending: "Desconexão pendente",
  disconnected: "Desconectada",
  error: "Com erro"
};

function formatDate(value: string | null) {
  if (!value) return "Ainda não sincronizado";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Data indisponível"
    : date.toLocaleString("pt-BR", { dateStyle: "medium", timeStyle: "short" });
}

function formatPrice(amount: number | string | null, currency: string | null) {
  if (amount === null || !currency) return "Não informado";
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return "Não informado";
  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency
    }).format(numeric);
  } catch {
    return `${currency} ${numeric.toFixed(2)}`;
  }
}

function DetailField({ label, value }: { label: string; value: string | number | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-neutral-400">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-neutral-800">
        {value === null || value === "" ? "Não informado" : value}
      </dd>
    </div>
  );
}

export function SellerProductDetailsPage({ productId }: { productId: string }) {
  const [result, setResult] = useState<DetailsResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void getSellerProductDetails({ productId })
      .then((response) => {
        if (active) setResult(response);
      })
      .catch(() => {
        if (active) {
          setResult({
            status: "error",
            message: "Não foi possível carregar os detalhes do produto."
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);

  const product = result?.status === "success" ? result.data.product : null;
  const listings = result?.status === "success" ? result.data.listings : [];

  return (
    <WorkspaceShell hub="seller" activeItem="products">
      <main className="mx-auto w-full max-w-[1440px] space-y-7 px-4 py-7 sm:px-6 sm:py-9 lg:px-9 lg:py-10">
        <nav className="flex items-center gap-2 text-xs text-neutral-400" aria-label="Navegação estrutural">
          <Link href="/seller" className="hover:text-violet-700">Seller</Link>
          <span aria-hidden="true">/</span>
          <Link href="/seller/products" className="hover:text-violet-700">Produtos</Link>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-neutral-700">Detalhes</span>
        </nav>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link
              href="/seller/products"
              className="mb-4 inline-flex min-h-8 items-center gap-1.5 text-sm font-semibold text-neutral-500 transition-colors hover:text-violet-800"
            >
              <ArrowLeft size={15} aria-hidden="true" />
              Voltar ao catálogo
            </Link>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-700">
              <Package size={14} aria-hidden="true" />
              Operação do Seller
            </div>
            <h1 className="break-words text-3xl font-semibold tracking-[-0.045em] text-neutral-950 sm:text-4xl">
              {product?.title ?? "Detalhes do produto"}
            </h1>
            {product ? (
              <p className="mt-2 text-sm text-neutral-500">
                {product.sku ? `SKU ${product.sku}` : "SKU não informado"}
                {product.brand ? ` · ${product.brand}` : ""}
              </p>
            ) : (
              <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-500">
                Consulte os dados do produto e os anúncios associados em cada canal.
              </p>
            )}
          </div>
          {product ? (
            <span className="rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-600">
              {productStatusLabels[product.status]}
            </span>
          ) : null}
        </div>

        {loading ? (
          <div className="flex min-h-[220px] items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-white text-sm text-neutral-500" role="status">
            <RefreshCw size={16} className="animate-spin" aria-hidden="true" />
            Carregando detalhes do produto...
          </div>
        ) : null}

        {!loading && result?.status === "error" ? (
          <section className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 sm:flex-row sm:items-start" role="status">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 ring-1 ring-amber-200">
              <CircleAlert size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-neutral-900">Detalhes indisponíveis</h2>
              <p className="mt-1 text-sm leading-6 text-neutral-600">{result.message}</p>
            </div>
            <Link href="/seller/products" className="min-h-9 self-start text-sm font-semibold text-violet-700 hover:text-violet-900">
              Voltar ao catálogo
            </Link>
          </section>
        ) : null}

        {!loading && product ? (
          <>
            <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6" aria-labelledby="product-data-title">
              <div className="mb-5">
                <h2 id="product-data-title" className="text-base font-semibold text-neutral-950">Dados do produto</h2>
                <p className="mt-1 text-sm text-neutral-500">Informações canônicas mantidas no catálogo deste workspace.</p>
              </div>
              {product.description ? (
                <p className="mb-5 max-w-4xl whitespace-pre-wrap text-sm leading-6 text-neutral-600">{product.description}</p>
              ) : null}
              <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
                <DetailField label="Marca" value={product.brand} />
                <DetailField label="Categoria" value={product.category_name} />
                <DetailField label="GTIN" value={product.gtin} />
                <DetailField label="Condição" value={conditionLabels[product.item_condition]} />
                <DetailField label="Peso" value={product.weight_grams === null ? null : `${product.weight_grams} g`} />
                <DetailField label="Comprimento" value={product.length_mm === null ? null : `${product.length_mm} mm`} />
                <DetailField label="Largura" value={product.width_mm === null ? null : `${product.width_mm} mm`} />
                <DetailField label="Altura" value={product.height_mm === null ? null : `${product.height_mm} mm`} />
                <DetailField label="Criado em" value={formatDate(product.created_at)} />
                <DetailField label="Última atualização" value={formatDate(product.updated_at)} />
              </dl>
            </section>

            <section className="space-y-3" aria-labelledby="product-listings-title">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="product-listings-title" className="text-base font-semibold text-neutral-950">Anúncios por marketplace</h2>
                  <p className="mt-1 text-sm text-neutral-500">Preço, estoque e publicação são específicos de cada conexão.</p>
                </div>
                <span className="text-xs text-neutral-400">{listings.length} anúncios</span>
              </div>

              {listings.length > 0 ? (
                <div className="grid gap-3">
                  {listings.map((listing) => {
                    const marketplace = listing.connection
                      ? getMarketplace(listing.connection.marketplace_key)
                      : undefined;
                    return (
                      <article key={listing.id} className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold text-neutral-900">
                                {marketplace?.name ?? "Marketplace"}
                              </h3>
                              <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-medium text-neutral-600">
                                {listingStatusLabels[listing.listing_status]}
                              </span>
                            </div>
                            <p className="mt-1 text-sm text-neutral-600">
                              {listing.listing_title_override || product.title}
                            </p>
                            <p className="mt-1 text-xs text-neutral-400">
                              {listing.connection?.display_label || "Conta sem rótulo"}
                              {" · "}
                              {listing.connection
                                ? connectionStatusLabels[listing.connection.status] ?? "Estado não identificado"
                                : "Conexão não disponível"}
                            </p>
                          </div>
                          <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:min-w-[250px]">
                            <DetailField label="Preço" value={formatPrice(listing.price_amount, listing.currency_code)} />
                            <DetailField label="Quantidade" value={listing.available_quantity} />
                            <DetailField label="Última sincronização" value={formatDate(listing.last_synced_at)} />
                            <DetailField
                              label="Sincronização"
                              value={listing.last_sync_status === "succeeded" ? "Concluída"
                                : listing.last_sync_status === "queued" ? "Na fila"
                                : listing.last_sync_status === "failed" ? "Falhou"
                                : "Ainda não executada"}
                            />
                          </div>
                        </div>
                        {listing.external_listing_id ? (
                          <p className="mt-4 flex items-center gap-1.5 border-t border-neutral-100 pt-3 text-xs text-neutral-400">
                            <ExternalLink size={12} aria-hidden="true" />
                            ID do anúncio: {listing.external_listing_id}
                          </p>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="flex min-h-[190px] flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white px-5 py-8 text-center">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-neutral-50 text-neutral-400 ring-1 ring-neutral-200">
                    <Boxes size={20} aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-neutral-900">Nenhum anúncio vinculado</h3>
                  <p className="mt-1 max-w-md text-sm leading-6 text-neutral-500">
                    Os anúncios aparecerão aqui quando uma conexão oficial importar ou associar este produto a um marketplace.
                  </p>
                </div>
              )}
            </section>
          </>
        ) : null}
      </main>
    </WorkspaceShell>
  );
}
