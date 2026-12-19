"use server";

import { createHash } from "node:crypto";
import { z } from "zod";
import { cookies } from "next/headers";
import { getSellerCatalogAccess, getSellerCatalogWorkspaceOptions, SELLER_WORKSPACE_COOKIE } from "@/lib/seller-catalog-access";
import { isSellerCatalogCsvImportEnabled } from "@/lib/supabase/config";
import {
  sellerProductInputSchema,
  sellerProductUpdateInputSchema
} from "@/lib/seller-catalog-contracts";

const productIdSchema = z.string().uuid();
const workspaceIdSchema = z.string().uuid();

export async function listSellerWorkspaces() {
  return getSellerCatalogWorkspaceOptions();
}

export async function selectSellerWorkspace(input: unknown): Promise<SellerCatalogActionResult<{ workspaceId: string }>> {
  const parsed = z.object({ workspaceId: workspaceIdSchema }).strict().safeParse(input);
  if (!parsed.success) return { status: "error", message: "Workspace inválido." };
  const access = await getSellerCatalogAccess(parsed.data.workspaceId);
  if (access.status !== "ready") return denied(access.status);
  const cookieStore = await cookies();
  cookieStore.set(SELLER_WORKSPACE_COOKIE, access.workspaceId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30
  });
  return { status: "success", data: { workspaceId: access.workspaceId } };
}

export type SellerCatalogActionResult<T> =
  | { status: "success"; data: T }
  | { status: "error"; message: string };

const denied = (status: string): SellerCatalogActionResult<never> => ({
  status: "error",
  message: status === "disabled" ? "As operações do catálogo ainda não estão habilitadas."
    : status === "legal_required" ? "A publicação e o aceite dos documentos legais vigentes são necessários."
    : status === "entitlement_required" ? "Este workspace não possui acesso ativo ao hub Seller."
    : status === "unauthenticated" ? "Entre com uma conta confirmada para continuar."
    : status === "forbidden" ? "Você não tem acesso ativo a este workspace."
    : status === "workspace_required" ? "Selecione um workspace para continuar."
    : "O serviço do catálogo está indisponível. Nenhuma alteração foi realizada."
});

export async function listSellerProducts(): Promise<SellerCatalogActionResult<unknown[]>> {
  const access = await getSellerCatalogAccess();
  if (access.status !== "ready") return denied(access.status);
  // Read through the authenticated session so PostgreSQL RLS remains the
  // final authorization boundary; do not bypass it with service_role.
  const { data, error } = await access.client
    .from("seller_products")
    .select("id, title, description, sku, brand, gtin, category_name, item_condition, status, weight_grams, length_mm, width_mm, height_mm, created_at, updated_at")
    .eq("workspace_id", access.workspaceId)
    .order("updated_at", { ascending: false })
    .limit(500);

  if (error) return { status: "error", message: "Não foi possível consultar o catálogo agora." };
  return { status: "success", data: data ?? [] };
}

export async function createSellerProduct(input: unknown): Promise<SellerCatalogActionResult<{ id: string }>> {
  const parsed = sellerProductInputSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Revise os dados do produto antes de salvar." };
  const access = await getSellerCatalogAccess();
  if (access.status !== "ready") return denied(access.status);
  if (access.role === "analyst") return { status: "error", message: "Seu perfil tem permissão somente para leitura." };

  const value = parsed.data;
  const { data, error } = await access.client.rpc("create_seller_product", {
    p_workspace_id: access.workspaceId,
    p_product: {
      title: value.title,
      description: value.description ?? null,
      sku: value.sku ?? null,
      brand: value.brand ?? null,
      gtin: value.gtin ?? null,
      categoryName: value.categoryName ?? null,
      itemCondition: value.itemCondition,
      status: value.status,
      weightGrams: value.weightGrams ?? null,
      lengthMm: value.lengthMm ?? null,
      widthMm: value.widthMm ?? null,
      heightMm: value.heightMm ?? null
    }
  });

  if (error || typeof data !== "string") return { status: "error", message: error?.code === "23505"
    ? "Já existe um produto com este SKU neste workspace."
    : "Não foi possível criar o produto. Nenhuma alteração foi confirmada." };
  return { status: "success", data: { id: data } };
}

export async function updateSellerProduct(input: unknown): Promise<SellerCatalogActionResult<{ id: string }>> {
  const parsed = z.object({
    productId: productIdSchema,
    changes: sellerProductUpdateInputSchema
  }).strict().safeParse(input);
  if (!parsed.success) return { status: "error", message: "Revise os campos que deseja atualizar." };
  const access = await getSellerCatalogAccess();
  if (access.status !== "ready") return denied(access.status);
  if (access.role === "analyst") return { status: "error", message: "Seu perfil tem permissão somente para leitura." };

  const changes = parsed.data.changes;
  const columnMap = {
    title: "title", description: "description", sku: "sku", brand: "brand", gtin: "gtin",
    categoryName: "categoryName", itemCondition: "itemCondition", status: "status",
    weightGrams: "weightGrams", lengthMm: "lengthMm", widthMm: "widthMm", heightMm: "heightMm"
  } as const;
  const patch: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(columnMap)) {
    if (Object.prototype.hasOwnProperty.call(changes, key)) {
      patch[field] = changes[key as keyof typeof changes];
    }
  }

  const { data, error } = await access.client.rpc("update_seller_product", {
    p_workspace_id: access.workspaceId,
    p_product_id: parsed.data.productId,
    p_changes: patch
  });

  if (error) return { status: "error", message: error.code === "23505"
    ? "Já existe um produto com este SKU neste workspace."
    : error.code === "P0002" ? "Produto não encontrado neste workspace."
    : "Não foi possível atualizar o produto." };
  if (typeof data !== "string") return { status: "error", message: "Produto não encontrado neste workspace." };
  return { status: "success", data: { id: data } };
}


const sellerProductDetailsInputSchema = z.object({
  productId: productIdSchema
}).strict();

export async function getSellerProductDetails(
  input: unknown
): Promise<SellerCatalogActionResult<{
  product: {
    id: string;
    title: string;
    description: string | null;
    sku: string | null;
    brand: string | null;
    gtin: string | null;
    category_name: string | null;
    item_condition: "new" | "used" | "refurbished";
    status: "draft" | "active" | "archived";
    weight_grams: number | null;
    length_mm: number | null;
    width_mm: number | null;
    height_mm: number | null;
    created_at: string;
    updated_at: string;
  };
  listings: Array<{
    id: string;
    connection_id: string;
    external_product_id: string | null;
    external_listing_id: string | null;
    listing_title_override: string | null;
    listing_description_override: string | null;
    listing_status: "draft" | "pending" | "published" | "paused" | "rejected" | "ended" | "error";
    price_amount: number | string | null;
    currency_code: string | null;
    available_quantity: number | null;
    last_synced_at: string | null;
    last_sync_status: "not_synced" | "queued" | "succeeded" | "failed";
    last_sync_error_code: string | null;
    updated_at: string;
    connection: {
      marketplace_key: string;
      display_label: string | null;
      status: string;
    } | null;
  }>;
}>> {
  const parsed = sellerProductDetailsInputSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Identificador do produto inválido." };
  }

  const access = await getSellerCatalogAccess();
  if (access.status !== "ready") return denied(access.status);

  try {
    const { data: product, error: productError } = await access.client
      .from("seller_products")
      .select("id, title, description, sku, brand, gtin, category_name, item_condition, status, weight_grams, length_mm, width_mm, height_mm, created_at, updated_at")
      .eq("workspace_id", access.workspaceId)
      .eq("id", parsed.data.productId)
      .maybeSingle();

    if (productError) {
      return { status: "error", message: "Não foi possível consultar os detalhes do produto." };
    }
    if (!product) {
      return { status: "error", message: "Produto não encontrado neste workspace." };
    }

    const { data: listings, error: listingsError } = await access.client
      .from("seller_marketplace_listings")
      .select("id, connection_id, external_product_id, external_listing_id, listing_title_override, listing_description_override, listing_status, price_amount, currency_code, available_quantity, last_synced_at, last_sync_status, last_sync_error_code, updated_at")
      .eq("workspace_id", access.workspaceId)
      .eq("seller_product_id", parsed.data.productId)
      .order("updated_at", { ascending: false })
      .limit(100);

    if (listingsError || !listings) {
      return { status: "error", message: "Não foi possível consultar os anúncios deste produto." };
    }

    const connectionIds = [...new Set(listings.map((listing) => listing.connection_id))];
    let connections: Array<{
      id: string;
      marketplace_key: string;
      display_label: string | null;
      status: string;
    }> = [];

    if (connectionIds.length > 0) {
      const { data, error } = await access.client
        .from("marketplace_connections")
        .select("id, marketplace_key, display_label, status")
        .eq("workspace_id", access.workspaceId)
        .in("id", connectionIds);

      if (error || !data) {
        return { status: "error", message: "Não foi possível consultar os canais deste produto." };
      }
      connections = data;
    }

    const connectionsById = new Map(connections.map((connection) => [connection.id, connection]));

    return {
      status: "success",
      data: {
        product,
        listings: listings.map((listing) => ({
          ...listing,
          connection: connectionsById.get(listing.connection_id) ?? null
        }))
      }
    };
  } catch {
    return { status: "error", message: "Não foi possível consultar os detalhes do produto." };
  }
}


const sellerCatalogImportInputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  products: z.array(sellerProductInputSchema).min(1).max(250)
}).strict();

const sellerCatalogImportResultSchema = z.object({
  batchId: z.string().uuid(),
  importedCount: z.number().int().min(0).max(250),
  skippedCount: z.number().int().min(0).max(250),
  replayed: z.boolean()
}).strict();

export async function getSellerCatalogCsvImportEnabled(): Promise<boolean> {
  return isSellerCatalogCsvImportEnabled();
}

export async function importSellerProducts(
  input: unknown
): Promise<SellerCatalogActionResult<{
  batchId: string;
  importedCount: number;
  skippedCount: number;
  replayed: boolean;
}>> {
  const parsed = sellerCatalogImportInputSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Revise as linhas da planilha antes de importar." };
  }

  if (!isSellerCatalogCsvImportEnabled()) {
    return { status: "error", message: "A importação CSV ainda não está habilitada neste ambiente." };
  }

  const access = await getSellerCatalogAccess();
  if (access.status !== "ready") return denied(access.status);
  if (access.role === "analyst") {
    return { status: "error", message: "Seu perfil tem permissão somente para leitura." };
  }

  const normalizedPayload = JSON.stringify(parsed.data.products);
  const sourceSha256 = createHash("sha256")
    .update("luminar-seller-csv-import:v1:")
    .update(normalizedPayload)
    .digest("hex");

  try {
    const { data, error } = await access.client.rpc("import_seller_products", {
      p_workspace_id: access.workspaceId,
      p_idempotency_key: parsed.data.idempotencyKey,
      p_source_sha256: sourceSha256,
      p_products: parsed.data.products
    });

    if (error) {
      return {
        status: "error",
        message: error.code === "23505"
          ? "Este arquivo já foi importado ou existe uma importação em conflito."
          : "Não foi possível importar a planilha. Nenhum lote parcial foi confirmado."
      };
    }

    const result = sellerCatalogImportResultSchema.safeParse(data);
    if (!result.success) {
      return { status: "error", message: "O resultado da importação não retornou no formato esperado." };
    }

    return { status: "success", data: result.data };
  } catch {
    return { status: "error", message: "Não foi possível importar a planilha. Nenhum lote parcial foi confirmado." };
  }
}
