export type ContentFormat = "video" | "image" | "caption";

export const formatLabels: Record<ContentFormat, string> = {
  video: "Vídeo vertical · roteiro sugerido de 8 segundos · 9:16",
  image: "Imagem estática",
  caption: "Legenda de divulgação"
};

export const channels = ["TikTok", "Instagram Reels", "Kwai", "YouTube Shorts", "Instagram Feed", "WhatsApp"] as const;
export type ContentChannel = typeof channels[number];

export const videoSteps = [
  { time: "0–2s", title: "Gancho", description: "Abra com uma necessidade, pergunta ou curiosidade que faça sentido para o produto." },
  { time: "2–6s", title: "Demonstração", description: "Mostre o produto em uso e destaque seu principal benefício." },
  { time: "6–8s", title: "Chamada para ação", description: "Convide a pessoa a conferir os detalhes pelo seu link de afiliado." }
];

export function staticSteps(format: "image" | "caption", benefit: string) {
  return [
    { title: format === "image" ? "Produto em destaque" : "Abertura", description: "Apresente o produto com uma mensagem simples e direta." },
    { title: format === "image" ? "Benefício principal" : "Argumento", description: benefit || "Explique por que este produto pode ser útil." },
    { title: "Chamada para ação", description: "Oriente a pessoa a conferir os detalhes pelo seu link." }
  ];
}

// Editorial directions only: no provider call, generated asset or verified product claim.
const productionDirections: Record<ContentFormat, readonly string[]> = {
  video: [
    "Produza um vídeo vertical 9:16 com exatamente 8 segundos.",
    "Use enquadramento que mantenha o produto reconhecível e iluminação que preserve sua aparência.",
    "Distribua o gancho, a demonstração e a chamada para ação pelos intervalos da estrutura acima."
  ],
  image: [
    "Produza uma imagem estática com o produto como foco, composição limpa e espaço para uma mensagem curta.",
    "Preserve a aparência do produto; confira o recorte no canal escolhido antes de publicar."
  ],
  caption: [
    "Escreva uma legenda curta, natural e adequada ao canal escolhido.",
    "Abra com o produto, destaque somente o benefício confirmado e termine com uma chamada para ação.",
    "Identifique a divulgação como afiliado, sem criar ou simular links."
  ]
};

export function makeContentBriefing(input: { productName: string; benefit: string; format: ContentFormat; channel: ContentChannel }) {
  const productName = input.productName.trim();
  const benefit = input.benefit.trim();
  if (!productName || productName.length > 100 || benefit.length > 240 ||
      !Object.hasOwn(formatLabels, input.format) || !channels.includes(input.channel)) return null;

  const steps = input.format === "video" ? videoSteps.map(step => step.time + " · " + step.title + ": " + step.description) :
    staticSteps(input.format, benefit).map((step, index) => String(index + 1) + ". " + step.title + ": " + step.description);
  const text = [
    "LUMINAR AFILIADO — BRIEFING EDITORIAL",
    "Produto: " + productName,
    "Canal: " + input.channel,
    "Formato: " + formatLabels[input.format],
    "Benefício: " + (benefit || "A definir antes da produção."),
    "",
    "ESTRUTURA SUGERIDA",
    ...steps,
    "",
    "INSTRUÇÃO DE PRODUÇÃO",
    ...productionDirections[input.format],
    benefit ? "Use o benefício informado somente se estiver confirmado." : "Não invente benefícios; confirme o diferencial antes de produzir.",
    "Use apenas informações verificadas. Não invente preços, descontos, avaliações, vendas, resultados ou características.",
    "Use materiais autorizados; não invente links de afiliado nem compartilhe atribuição.",
    "",
    "ANTES DE PUBLICAR",
    "- Confira as informações do produto e use somente materiais que você tem autorização para divulgar.",
    "- Identifique a divulgação como afiliado e acrescente somente seu próprio link validado.",
    "",
    "Planejamento manual: nenhum arquivo de mídia foi gerado ou publicado."
  ].join("\n");
  return { productName, benefit, text };
}
