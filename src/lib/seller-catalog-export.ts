import { z } from "zod";

export const sellerCatalogExportRowSchema = z.object({
  title: z.string(),
  description: z.string().nullable(),
  sku: z.string().nullable(),
  brand: z.string().nullable(),
  gtin: z.string().nullable(),
  category_name: z.string().nullable(),
  item_condition: z.enum(["new", "used", "refurbished"]),
  status: z.enum(["draft", "active", "archived"]),
  weight_grams: z.number().nullable(),
  length_mm: z.number().nullable(),
  width_mm: z.number().nullable(),
  height_mm: z.number().nullable(),
  created_at: z.string(),
  updated_at: z.string()
}).strict();

export type SellerCatalogExportRow = z.infer<typeof sellerCatalogExportRowSchema>;

const HEADERS = [
  "Título",
  "Descrição",
  "SKU",
  "Marca",
  "GTIN",
  "Categoria",
  "Condição",
  "Status",
  "Peso (g)",
  "Comprimento (mm)",
  "Largura (mm)",
  "Altura (mm)",
  "Criado em",
  "Atualizado em"
] as const;

function safeTextCell(value: string): string {
  // Spreadsheet programs may evaluate cells beginning with these characters.
  // Prefix an apostrophe so imported user text is preserved as inert text.
  return /^[\s]*[=+@-]/.test(value) ? `'${value}` : value;
}

function encodeCell(value: string | number | null): string {
  if (value === null) return "";
  const normalized = typeof value === "string" ? safeTextCell(value) : String(value);
  const escaped = normalized.replace(/"/g, '""');
  return /[;"\r\n]/.test(normalized) ? `"${escaped}"` : escaped;
}

export function serializeSellerCatalogCsv(rows: SellerCatalogExportRow[]): string {
  const header = HEADERS.map(encodeCell).join(";");
  const body = rows.map((row) => [
    row.title,
    row.description,
    row.sku,
    row.brand,
    row.gtin,
    row.category_name,
    row.item_condition,
    row.status,
    row.weight_grams,
    row.length_mm,
    row.width_mm,
    row.height_mm,
    row.created_at,
    row.updated_at
  ].map(encodeCell).join(";"));
  return `\uFEFF${[header, ...body].join("\r\n")}\r\n`;
}
