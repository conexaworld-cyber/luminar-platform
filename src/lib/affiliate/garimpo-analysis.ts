export type Criteria = {
  minimum: string; maximum: string; sales: string; commission: string;
  spend: string; conversions: string; target: string;
};

export const blankCriteria: Criteria = {
  minimum: "", maximum: "", sales: "", commission: "",
  spend: "", conversions: "", target: ""
};

export function parseCriteria(input: Criteria) {
  const values = {} as Record<keyof Criteria, number | null>;
  for (const key of Object.keys(input) as (keyof Criteria)[]) {
    const raw = input[key].trim();
    if (!raw) { values[key] = null; continue; }
    const integer = key === "sales" || key === "conversions";
    const pattern = integer ? /^\d{1,8}$/ : /^\d{1,9}([.,]\d{1,4})?$/;
    if (!pattern.test(raw)) return { error: integer
      ? "Use números inteiros positivos ou zero nos campos de vendas."
      : "Use valores positivos ou zero, sem separador de milhar e com até quatro casas decimais." } as const;
    values[key] = Number(raw.replace(",", "."));
  }
  const {minimum, maximum, spend, conversions, target} = values;
  if (minimum !== null && maximum !== null && maximum < minimum) {
    return {error:"O preço máximo precisa ser igual ou superior ao mínimo."} as const;
  }
  const scenario = spend !== null && conversions !== null
    ? {spend, conversions, target: target ?? 0} : null;
  const incomplete = !scenario && (spend !== null || conversions !== null || target !== null);
  return {values, scenario, incomplete} as const;
}

export function matchesOffer(price: number | null, sales: number | null, commission: number | null,
  filter: Pick<Record<keyof Criteria, number | null>, "minimum" | "maximum" | "sales" | "commission">) {
  return (filter.minimum === null || (price !== null && price >= filter.minimum)) &&
    (filter.maximum === null || (price !== null && price <= filter.maximum)) &&
    (filter.sales === null || (sales !== null && sales >= filter.sales)) &&
    (filter.commission === null || (commission !== null && commission >= filter.commission));
}

// Model one offer at a time. Never infer conversions from marketplace volume.
export function simulate(commission: number | null, scenario: {
  spend: number; conversions: number; target: number;
}) {
  if (commission === null || !Number.isFinite(commission) || commission < 0) return null;
  const {spend, conversions, target} = scenario;
  const revenue = Number((commission * conversions).toFixed(6));
  const net = Number((revenue - spend).toFixed(6));
  return {
    revenue, net,
    roi: spend > 0 ? net / spend * 100 : null,
    breakEven: spend === 0 ? 0 : commission > 0 ? Math.ceil(Number((spend / commission).toFixed(10))) : null,
    meetsGoal: net > 0 && net >= target
  };
}

// Presentation only: filters, sorting and simulation keep the unrounded API values.
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function formatGarimpoCurrency(raw: string | number): string {
  if (typeof raw === "string" && !/^-?\d+(\.\d+)?$/.test(raw)) return "Não informado";
  const value = Number(raw);
  return Number.isFinite(value) ? brl.format(value) : "Não informado";
}
