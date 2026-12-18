import { describe, expect, it } from "vitest";
import { serializeSellerCatalogCsv, type SellerCatalogExportRow } from "@/lib/seller-catalog-export";

const product: SellerCatalogExportRow = {
  title: "Camiseta; \"Premium\"",
  description: "Algodão\r\n100%",
  sku: "=2+2",
  brand: "@marca",
  gtin: "7891234567895",
  category_name: "- categoria",
  item_condition: "new",
  status: "draft",
  weight_grams: 250,
  length_mm: 300,
  width_mm: 250,
  height_mm: 20,
  created_at: "2026-12-18T10:00:00.000Z",
  updated_at: "2026-12-18T11:00:00.000Z"
};

describe("serializeSellerCatalogCsv", () => {
  it("writes a UTF-8 BOM, pt-BR headers, semicolon delimiter and CRLF rows", () => {
    const csv = serializeSellerCatalogCsv([product]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Título;Descrição;SKU;Marca;GTIN;Categoria");
    expect(csv).toContain('"Camiseta; ""Premium"""');
    expect(csv).toContain('"Algodão\r\n100%"');
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("neutralizes spreadsheet formula prefixes in user-controlled text", () => {
    const csv = serializeSellerCatalogCsv([product]);

    expect(csv).toContain(";'=2+2;'@marca;7891234567895;'- categoria;");
  });

  it("exports an empty catalog with its header and no fabricated product rows", () => {
    const csv = serializeSellerCatalogCsv([]);

    expect(csv.startsWith("\uFEFFTítulo;")).toBe(true);
    expect(csv.split("\r\n")).toHaveLength(2);
  });
});
