"use server";

import { z } from "zod";
import { getSellerCatalogAccess } from "@/lib/seller-catalog-access";
import {
  sellerProductInputSchema,
  sellerProductUpdateInputSchema
} from "@/lib/seller-catalog-contracts";

const workspaceIdSchema = z.string().uuid();
const productIdSchema = z.string().uuid();

export type SellerCatalogActionResult<T> =
  | { status: "success"; data: T }
  | { status: "error"; message: string };

const denied = (status: string): SellerCatalogActionResult<never> => ({
  status: "error",
  message: status === "disabled" ? "As operações do catálogo ainda não estão habilitadas."
    : status === "legal_required" ? "A publicação e o aceite dos documentos legais vigentes são necessários."
    : status === "unauthenticated" ? "Entre com uma conta confirmada para continuar."
    : status === "forbidden" ? "Você não tem acesso ativo a este workspace."
    : "O serviço do catálogo está indisponível. Nenhuma alteração foi realizada."
});

export async function listSellerProducts(input: unknown): Promise<SellerCatalogActionResult<unknown[]>> {
  const parsed = z.object({ workspaceId: workspaceIdSchema }).strict().safeParse(input);
  if (!parsed.success) return { status: "error", message: "Workspace inválido." };
  const access = await getSellerCatalogAccess(parsed.data.workspaceId);
  if (access.status !== "ready") return denied(access.status);

  const { data, error } = await access.admin
    .from("seller_products")
    .select("id, title, description, sku, brand, gtin, category_name, item_condition, status, weight_grams, length_mm, width_mm, height_mm, created_at, updated_at")
    .eq("workspace_id", parsed.data.workspaceId)
    .order("updated_at", { ascending: false })
    .limit(500);

  if (error) return { status: "error", message: "Não foi possível consultar o catálogo agora." };
  return { status: "success", data: data ?? [] };
}

export async function createSellerProduct(input: unknown): Promise<SellerCatalogActionResult<{ id: string }>> {
  const parsed = z.object({ workspaceId: workspaceIdSchema, product: sellerProductInputSchema }).strict().safeParse(input);
  if (!parsed.success) return { status: "error", message: "Revise os dados do produto antes de salvar." };
  const access = await getSellerCatalogAccess(parsed.data.workspaceId);
  if (access.status !== "ready") return denied(access.status);
  if (access.role === "analyst") return { status: "error", message: "Seu perfil tem permissão somente para leitura." };

  const value = parsed.data.product;
  const { data, error } = await access.admin.from("seller_products").insert({
    workspace_id: parsed.data.workspaceId,
    title: value.title,
    description: value.description ?? null,
    sku: value.sku ?? null,
    brand: value.brand ?? null,
    gtin: value.gtin ?? null,
    category_name: value.categoryName ?? null,
    item_condition: value.itemCondition,
    status: value.status,
    weight_grams: value.weightGrams ?? null,
    length_mm: value.lengthMm ?? null,
    width_mm: value.widthMm ?? null,
    height_mm: value.heightMm ?? null,
    created_by_user_id: access.userId
  }).select("id").single();

  if (error || !data?.id) return { status: "error", message: error?.code === "23505"
    ? "Já existe um produto com este SKU neste workspace."
    : "Não foi possível criar o produto. Nenhuma alteração parcial foi confirmada." };
  return { status: "success", data: { id: data.id } };
}

export async function updateSellerProduct(input: unknown): Promise<SellerCatalogActionResult<{ id: string }>> {
  const parsed = z.object({
    workspaceId: workspaceIdSchema,
    productId: productIdSchema,
    changes: sellerProductUpdateInputSchema
  }).strict().safeParse(input);
  if (!parsed.success) return { status: "error", message: "Revise os campos que deseja atualizar." };
  const access = await getSellerCatalogAccess(parsed.data.workspaceId);
  if (access.status !== "ready") return denied(access.status);
  if (access.role === "analyst") return { status: "error", message: "Seu perfil tem permissão somente para leitura." };

  const changes = parsed.data.changes;
  const columnMap = {
    title: "title", description: "description", sku: "sku", brand: "brand", gtin: "gtin",
    categoryName: "category_name", itemCondition: "item_condition", status: "status",
    weightGrams: "weight_grams", lengthMm: "length_mm", widthMm: "width_mm", heightMm: "height_mm"
  } as const;
  const update: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(columnMap)) {
    if (Object.prototype.hasOwnProperty.call(changes, key)) {
      update[column] = changes[key as keyof typeof changes];
    }
  }

  const { data, error } = await access.admin
    .from("seller_products")
    .update(update)
    .eq("workspace_id", parsed.data.workspaceId)
    .eq("id", parsed.data.productId)
    .select("id")
    .maybeSingle();

  if (error) return { status: "error", message: error.code === "23505"
    ? "Já existe um produto com este SKU neste workspace."
    : "Não foi possível atualizar o produto." };
  if (!data?.id) return { status: "error", message: "Produto não encontrado neste workspace." };
  return { status: "success", data: { id: data.id } };
}
