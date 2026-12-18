export type SellerCatalogExportRow = {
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
