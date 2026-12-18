import { sellerProductInputSchema, type SellerProductInput } from "@/lib/seller-catalog-contracts";

const MAX_FILE_CHARACTERS = 1_000_000;
const MAX_IMPORT_ROWS = 250;

const HEADER_ALIASES: Record<string, keyof SellerProductInput> = {
  titulo: "title",
  title: "title",
  descricao: "description",
  description: "description",
  sku: "sku",
  marca: "brand",
  brand: "brand",
  gtin: "gtin",
  ean: "gtin",
  categoria: "categoryName",
  category: "categoryName",
  categoryname: "categoryName",
  condicao: "itemCondition",
  condition: "itemCondition",
  itemcondition: "itemCondition",
  status: "status",
  pesog: "weightGrams",
  peso: "weightGrams",
  weightg: "weightGrams",
  weightgrams: "weightGrams",
  comprimentomm: "lengthMm",
  lengthmm: "lengthMm",
  larguramm: "widthMm",
  widthmm: "widthMm",
  alturamm: "heightMm",
  heightmm: "heightMm"
};

const FIELD_LABELS: Record<keyof SellerProductInput, string> = {
  title: "Título",
  description: "Descrição",
  sku: "SKU",
  brand: "Marca",
  gtin: "GTIN",
  categoryName: "Categoria",
  itemCondition: "Condição",
  status: "Status",
  weightGrams: "Peso (g)",
  lengthMm: "Comprimento (mm)",
  widthMm: "Largura (mm)",
  heightMm: "Altura (mm)"
};

export type SellerCatalogImportIssue = {
  rowNumber: number;
  field: string;
  message: string;
};

export type SellerCatalogImportPreview = {
  products: SellerProductInput[];
  rowCount: number;
  issues: SellerCatalogImportIssue[];
  warnings: SellerCatalogImportIssue[];
};

type CsvReadResult =
  | { success: true; rows: string[][] }
  | { success: false; message: string };

function readSemicolonCsv(input: string): CsvReadResult {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let quoteClosed = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (quoteClosed && character !== ";" && character !== "\n" && character !== "\r") {
      return { success: false, message: "Há conteúdo após o fechamento de aspas. Revise o formato CSV." };
    }

    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (quoted) {
        quoted = false;
        quoteClosed = true;
      } else if (field.length === 0) {
        quoted = true;
      } else {
        return { success: false, message: "Aspas fora de posição. Revise o formato CSV." };
      }
      continue;
    }

    if (quoted) {
      field += character;
      continue;
    }

    if (character === ";") {
      row.push(field);
      field = "";
      quoteClosed = false;
      continue;
    }

    if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      quoteClosed = false;
      continue;
    }

    field += character;
  }

  if (quoted) return { success: false, message: "O CSV contém uma célula com aspas não fechadas." };
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return { success: true, rows };
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function parseText(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length === 0 ? null : trimmed;
}

function parseNumber(value: string | undefined): number | null | undefined {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return undefined;
  if (!/^[0-9]+$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

function normalizeCondition(value: string | undefined): string | undefined {
  const normalized = value?.trim().toLocaleLowerCase("pt-BR");
  if (!normalized) return undefined;
  if (normalized === "novo") return "new";
  if (normalized === "usado") return "used";
  if (normalized === "recondicionado") return "refurbished";
  return normalized;
}

function normalizeStatus(value: string | undefined): string | undefined {
  const normalized = value?.trim().toLocaleLowerCase("pt-BR");
  if (!normalized) return undefined;
  if (normalized === "rascunho") return "draft";
  if (normalized === "ativo") return "active";
  if (normalized === "arquivado") return "archived";
  return normalized;
}

function getFieldValue(row: string[], indexes: Map<keyof SellerProductInput, number>, key: keyof SellerProductInput) {
  const index = indexes.get(key);
  return index === undefined ? undefined : row[index] ?? "";
}

export type SellerCatalogImportParseResult = SellerCatalogImportPreview | { error: string };

export function parseSellerCatalogImportCsv(input: string): SellerCatalogImportParseResult {
  if (input.length > MAX_FILE_CHARACTERS) {
    return { error: "O arquivo ultrapassa o limite de 1 MB." };
  }

  const parsed = readSemicolonCsv(input);
  if (!parsed.success) return { error: parsed.message };

  const nonEmptyRows = parsed.rows.filter((row) => row.some((value) => value.trim().length > 0));
  if (nonEmptyRows.length < 2) {
    return { error: "O CSV precisa ter cabeçalho e pelo menos um produto." };
  }

  const headerCells = nonEmptyRows[0];
  const indexes = new Map<keyof SellerProductInput, number>();
  for (const [index, header] of headerCells.entries()) {
    const field = HEADER_ALIASES[normalizeHeader(header)];
    if (!field) continue;
    if (indexes.has(field)) {
      return { error: `A coluna ${FIELD_LABELS[field]} aparece mais de uma vez.` };
    }
    indexes.set(field, index);
  }

  if (!indexes.has("title")) {
    return { error: "Coluna obrigatória ausente: Título." };
  }

  const dataRows = nonEmptyRows.slice(1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    return { error: "Cada importação aceita até 250 produtos por lote." };
  }

  const products: SellerProductInput[] = [];
  const issues: SellerCatalogImportIssue[] = [];
  const warnings: SellerCatalogImportIssue[] = [];
  const seenSkus = new Set<string>();

  for (const [index, row] of dataRows.entries()) {
    const rowNumber = index + 2;
    if (row.length > headerCells.length) {
      issues.push({
        rowNumber,
        field: "CSV",
        message: "A linha contém mais colunas que o cabeçalho."
      });
      continue;
    }

    const candidate = {
      title: parseText(getFieldValue(row, indexes, "title")) ?? "",
      description: parseText(getFieldValue(row, indexes, "description")),
      sku: parseText(getFieldValue(row, indexes, "sku")),
      brand: parseText(getFieldValue(row, indexes, "brand")),
      gtin: parseText(getFieldValue(row, indexes, "gtin")),
      categoryName: parseText(getFieldValue(row, indexes, "categoryName")),
      itemCondition: normalizeCondition(getFieldValue(row, indexes, "itemCondition")),
      status: normalizeStatus(getFieldValue(row, indexes, "status")),
      weightGrams: parseNumber(getFieldValue(row, indexes, "weightGrams")),
      lengthMm: parseNumber(getFieldValue(row, indexes, "lengthMm")),
      widthMm: parseNumber(getFieldValue(row, indexes, "widthMm")),
      heightMm: parseNumber(getFieldValue(row, indexes, "heightMm"))
    };

    const result = sellerProductInputSchema.safeParse(candidate);
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        const key = typeof field === "string" && field in FIELD_LABELS
          ? field as keyof SellerProductInput
          : "title";
        issues.push({
          rowNumber,
          field: FIELD_LABELS[key],
          message: issue.message
        });
      }
      continue;
    }

    // Match the database's unique SKU constraint exactly (case-sensitive). 
    const normalizedSku = result.data.sku;
    if (normalizedSku && seenSkus.has(normalizedSku)) {
      warnings.push({
        rowNumber,
        field: "SKU",
        message: "SKU repetido no arquivo; somente a primeira ocorrência será importada."
      });
    }
    if (normalizedSku) seenSkus.add(normalizedSku);
    products.push(result.data);
  }

  return {
    products,
    rowCount: dataRows.length,
    issues,
    warnings
  };
}
