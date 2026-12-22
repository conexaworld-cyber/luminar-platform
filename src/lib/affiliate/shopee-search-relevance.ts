// The official relevance order is primary. Conservative text guards remove
// mismatches for common broad queries; they are not an AI classifier or a
// replacement for the provider's category taxonomy. Explicit niche queries
// (e.g. "motor ventilador", "livro teclado") are intentionally not excluded.
function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}

const stop = new Set(["a","o","as","os","de","do","da","dos","das","e","em","com","para"]);
function words(value: string): string[] { return normalize(value).split(" ").filter(word => word && !stop.has(word)); }
function equivalent(word: string, candidate: string): boolean {
  return word === candidate || (word.length > 3 && candidate === word + "s") ||
    (candidate.length > 3 && word === candidate + "s") ||
    (word.endsWith("or") && candidate === word + "es") ||
    (candidate.endsWith("or") && word === candidate + "es");
}

// Only reject accessory-led titles for broad product queries. Leading sales
// modifiers can hide the actual product (e.g. "Mini Soprador ... Teclado").
// Keep legitimate product-led kits and explicit accessory queries eligible.
const cleaningAccessoryTitle = /^(?:(?:kit(?: de)?|mini|micro|super|turbo|portatil|eletrico|eletrica|recarregavel|profissional|multiuso)\s+)*(?:escovas?|espanador(?:es)?|limpador(?:es)?|aspirador(?:es)?|soprador(?:es)?|limpeza)\b/;
const fanBlowerTitle = /^ventilador(?:es)?\s+soprador(?:es)?\b/;

export function isRelevantShopeeOffer(keyword: string, productName: string, shopName: string): boolean {
  const query = words(keyword);
  const name = normalize(productName);
  const shop = normalize(shopName);
  const tokens = words(productName);
  if (!query.length || !query.every(word => tokens.some(candidate => equivalent(word,candidate)))) return false;

  if (query.length === 1 && equivalent(query[0], "teclado")) {
    if (cleaningAccessoryTitle.test(name) || /\b(livros?|cordel|casamento|poesia|romance|contos?|chaveiros?|clicker|brinquedo)\b/.test(name) ||
        /^(?:\d+\s+)?(?:tablet|notebook|laptop|computador)\b/.test(name) ||
        /^(?:kit\s+(?:de\s+)?)?(?:adaptador(?:es)?|hub|cabo|suporte|capa|pelicula)\b/.test(name) ||
        /\b(livros?|livraria|sebo)\b/.test(shop)) return false;
  }
  if (query.length === 1 && equivalent(query[0], "ventilador")) {
    if (cleaningAccessoryTitle.test(name) || fanBlowerTitle.test(name) || /\b(motor|radiador|automotivo|automotiva|veiculo|veiculos|carro|caminhao|caminhoes|van|resistencia|helice|chicote|rele|compressor|cilios|lash|lashes)\b/.test(name) ||
        /\b(auto pecas|autopecas|acessorios automotivos)\b/.test(shop)) return false;
  }
  if (query.length === 2 && query[0] === "caixa" && query[1] === "som") {
    if (/^(adaptador|receptor|transmissor|cabo|suporte|capa|case|placa)\b/.test(name)) return false;
    if (/\b(cabo|suporte|capa|case|reparo|peca|placa)\b/.test(name) && !/\b(bluetooth|portatil|amplificada|ativa)\b/.test(name)) return false;
  }
  return true;
}
