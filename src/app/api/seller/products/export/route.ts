import { getSellerCatalogAccess } from "@/lib/seller-catalog-access";
import { serializeSellerCatalogCsv, sellerCatalogExportRowSchema, type SellerCatalogExportRow } from "@/lib/seller-catalog-export";

const PAGE_SIZE = 500;
const MAX_EXPORT_ROWS = 5_000;
const MAX_QUERY_LENGTH = 100;
const PRODUCT_COLUMNS = [
  "title",
  "description",
  "sku",
  "brand",
  "gtin",
  "category_name",
  "item_condition",
  "status",
  "weight_grams",
  "length_mm",
  "width_mm",
  "height_mm",
  "created_at",
  "updated_at"
].join(", ");

type ExportStatusFilter = "all" | "active" | "inactive";

function plainResponse(message: string, status: number) {
  return new Response(message, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

function deniedResponse(status: string) {
  const httpStatus = status === "unauthenticated" ? 401
    : status === "workspace_required" ? 409
    : status === "unavailable" ? 503
    : 403;
  const message = status === "workspace_required"
    ? "Selecione um workspace para exportar o catálogo."
    : status === "unavailable"
      ? "O serviço do catálogo está indisponível."
      : "A exportação do catálogo não está autorizada.";
  return plainResponse(message, httpStatus);
}

function parseExportFilters(request: Request):
  | { success: true; query: string; status: ExportStatusFilter }
  | { success: false; message: string } {
  const params = new URL(request.url).searchParams;
  const rawQuery = (params.get("q") ?? "").trim();
  const rawStatus = params.get("status") ?? "all";

  if (rawQuery.length > MAX_QUERY_LENGTH) {
    return { success: false, message: "A busca da exportação deve ter até 100 caracteres." };
  }
  if (rawStatus !== "all" && rawStatus !== "active" && rawStatus !== "inactive") {
    return { success: false, message: "Filtro de status inválido." };
  }

  // Keep PostgREST's .or() grammar safe: remove filter syntax characters before
  // interpolating the user term. Accents and letters from any language remain.
  const query = rawQuery.normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (rawQuery.length > 0 && query.length === 0) {
    return { success: false, message: "Informe letras ou números para pesquisar." };
  }

  return { success: true, query, status: rawStatus };
}

export async function GET(request: Request) {
  const access = await getSellerCatalogAccess();
  if (access.status !== "ready") return deniedResponse(access.status);

  const filters = parseExportFilters(request);
  if (!filters.success) return plainResponse(filters.message, 400);

  try {
    const products: SellerCatalogExportRow[] = [];
    for (let offset = 0; offset <= MAX_EXPORT_ROWS; offset += PAGE_SIZE) {
      let query = access.client
        .from("seller_products")
        .select(PRODUCT_COLUMNS)
        .eq("workspace_id", access.workspaceId)
        .order("id", { ascending: true });

      if (filters.status === "active") {
        query = query.eq("status", "active");
      } else if (filters.status === "inactive") {
        query = query.in("status", ["draft", "archived"]);
      }
      if (filters.query) {
        query = query.or(`title.ilike.%${filters.query}%,sku.ilike.%${filters.query}%`);
      }

      const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);

      if (error || !data) {
        return plainResponse("Não foi possível exportar o catálogo agora.", 503);
      }

      const parsedPage = sellerCatalogExportRowSchema.array().safeParse(data as unknown);
      if (!parsedPage.success) {
        return plainResponse("Os dados do catálogo não estão no formato esperado para exportação.", 503);
      }
      products.push(...parsedPage.data);
      if (products.length > MAX_EXPORT_ROWS) {
        return plainResponse("O catálogo excede o limite de 5.000 produtos por exportação. Aplique filtros e tente novamente.", 413);
      }
      if (data.length < PAGE_SIZE) break;
    }

    const csv = serializeSellerCatalogCsv(products);
    return new Response(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"luminar-catalogo.csv\"; filename*=UTF-8''luminar-catalogo.csv",
        "cache-control": "private, no-store, max-age=0",
        "x-content-type-options": "nosniff"
      }
    });
  } catch {
    return plainResponse("Não foi possível exportar o catálogo agora.", 503);
  }
}
