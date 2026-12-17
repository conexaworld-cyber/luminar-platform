"use server";

import { z } from "zod";
import { cookies } from "next/headers";
import { getSellerCatalogAccess, getSellerCatalogWorkspaceOptions, SELLER_WORKSPACE_COOKIE } from "@/lib/seller-catalog-access";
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
