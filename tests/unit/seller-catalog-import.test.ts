import { describe, expect, it } from "vitest";
import { parseSellerCatalogImportCsv } from "@/lib/seller-catalog-import";

describe("parseSellerCatalogImportCsv", () => {
  it("reads the Luminar semicolon CSV with BOM, localized headers and values", () => {
    const csv = [
      "\uFEFFTítulo;Descrição;SKU;Marca;GTIN;Categoria;Condição;Status;Peso (g);Comprimento (mm);Largura (mm);Altura (mm)",
      "Camiseta básica;Algodão;CAM-001;Luminar;7891234567895;Vestuário;Novo;Ativo;220;300;250;20"
    ].join("\r\n");

    const result = parseSellerCatalogImportCsv(csv);

    expect("error" in result).toBe(false);
    if ("error" in result) return;
    expect(result.rowCount).toBe(1);
    expect(result.issues).toEqual([]);
    expect(result.products).toEqual([{
      title: "Camiseta básica",
      description: "Algodão",
      sku: "CAM-001",
      brand: "Luminar",
      gtin: "7891234567895",
      categoryName: "Vestuário",
      itemCondition: "new",
      status: "active",
      weightGrams: 220,
      lengthMm: 300,
      widthMm: 250,
      heightMm: 20
    }]);
  });

  it("preserves semicolons, escaped quotes and line breaks inside quoted cells", () => {
    const csv = [
      "Título;Descrição;SKU",
      '"Kit; premium";"Algodão ""especial""\r\ncom duas linhas";KIT-001'
    ].join("\r\n");

    const result = parseSellerCatalogImportCsv(csv);

    expect("error" in result).toBe(false);
    if ("error" in result) return;
    expect(result.products[0]).toMatchObject({
      title: "Kit; premium",
      description: 'Algodão "especial"\r\ncom duas linhas',
      sku: "KIT-001"
    });
    expect(result.issues).toEqual([]);
  });

  it("maps English aliases and accepts canonical enum values", () => {
    const csv = [
      "title;description;sku;brand;condition;status;weight_g;length_mm;width_mm;height_mm",
      "Desk Lamp;Metal;LAMP-01;Luminar;refurbished;archived;1000;100;200;300"
    ].join("\n");

    const result = parseSellerCatalogImportCsv(csv);

    expect("error" in result).toBe(false);
    if ("error" in result) return;
    expect(result.products[0]).toMatchObject({
      title: "Desk Lamp",
      itemCondition: "refurbished",
      status: "archived",
      weightGrams: 1000,
      lengthMm: 100,
      widthMm: 200,
      heightMm: 300
    });
  });

  it("returns row-level validation issues and keeps valid rows in the preview", () => {
    const csv = [
      "Título;SKU;GTIN;Peso (g)",
      "Produto válido;VALID-01;7891234567895;100",
      "x;INVALID-01;123;1",
      "Outro produto válido;VALID-02;;"
    ].join("\n");

    const result = parseSellerCatalogImportCsv(csv);

    expect("error" in result).toBe(false);
    if ("error" in result) return;
    expect(result.rowCount).toBe(3);
    expect(result.products).toHaveLength(2);
    expect(result.products.map((product) => product.sku)).toEqual(["VALID-01", "VALID-02"]);
    expect(result.issues.length).toBeGreaterThanOrEqual(2);
    expect(result.issues.some((issue) => issue.rowNumber === 3 && issue.field === "Título")).toBe(true);
    expect(result.issues.some((issue) => issue.rowNumber === 3 && issue.field === "GTIN")).toBe(true);
  });

  it("warns about repeated SKUs in the file and leaves final deduplication to the database", () => {
    const csv = [
      "Título;SKU",
      "Primeiro produto;DUP-001",
      "Segundo produto;DUP-001",
      "Terceiro produto;UNIQUE-003"
    ].join("\n");

    const result = parseSellerCatalogImportCsv(csv);

    expect("error" in result).toBe(false);
    if ("error" in result) return;
    expect(result.products).toHaveLength(3);
    expect(result.warnings).toEqual([{
      rowNumber: 3,
      field: "SKU",
      message: "SKU repetido no arquivo; somente a primeira ocorrência será importada."
    }]);
  });

  it("rejects a missing title column and duplicated mapped columns", () => {
    expect(parseSellerCatalogImportCsv("SKU;Marca\nA-1;Luminar")).toEqual({
      error: "Coluna obrigatória ausente: Título."
    });

    expect(parseSellerCatalogImportCsv("Título;Title;SKU\nProduto;Product;A-1")).toEqual({
      error: "A coluna Título aparece mais de uma vez."
    });
  });

  it("rejects malformed quoting and rows containing more values than the header", () => {
    expect(parseSellerCatalogImportCsv('Título;SKU\n"Produto sem fechamento;A-1')).toEqual({
      error: "O CSV contém uma célula com aspas não fechadas."
    });

    const extraColumn = parseSellerCatalogImportCsv("Título;SKU\nProduto;A-1;coluna extra");
    expect("error" in extraColumn).toBe(false);
    if ("error" in extraColumn) return;
    expect(extraColumn.issues).toEqual([{
      rowNumber: 2,
      field: "CSV",
      message: "A linha contém mais colunas que o cabeçalho."
    }]);
    expect(extraColumn.products).toEqual([]);
  });

  it("rejects content placed after a quoted CSV cell closes", () => {
    expect(parseSellerCatalogImportCsv('Título;SKU\n"Produto"extra;SKU-001')).toEqual({
      error: "Há conteúdo após o fechamento de aspas. Revise o formato CSV."
    });
  });

  it("rejects empty files, files over 1 MB and batches above 250 rows", () => {
    expect(parseSellerCatalogImportCsv("")).toEqual({
      error: "O CSV precisa ter cabeçalho e pelo menos um produto."
    });
    expect(parseSellerCatalogImportCsv("Título\n" + "a".repeat(1_000_001))).toEqual({
      error: "O arquivo ultrapassa o limite de 1 MB."
    });

    const rows = Array.from({ length: 251 }, (_, index) => `Produto ${index + 1};SKU-${index + 1}`);
    const tooMany = parseSellerCatalogImportCsv(["Título;SKU", ...rows].join("\n"));
    expect(tooMany).toEqual({
      error: "Cada importação aceita até 250 produtos por lote."
    });
  });
});
