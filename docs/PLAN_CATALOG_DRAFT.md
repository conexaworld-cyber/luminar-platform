# Catálogo preliminar de planos — Luminar Afiliado

**Status: proposta de capacidade; não publicado, não vendável e não associado a saldos reais.**  
**Data:** 19 de dezembro de 2026

## Decisão de produto registrada

O hub Afiliado terá três níveis: **Criador**, **Estúdio** e **Max**. O plano Essencial foi removido do catálogo anterior. A assinatura Afiliado é independente da assinatura Seller, e cada hub deve possuir entitlement e carteira separados.

## Matriz preliminar de capacidade

Os volumes abaixo são metas de capacidade do produto, derivados do escopo já discutido. Não são oferta comercial ou promessa de resultado:

| Plano | Imagens/mês incluídas (proposta) | Vídeos de 8 s/mês (meta) | Perfil |
|---|---:|---:|---|
| Criador | 100 | 18 | Operação individual e início de produção |
| Estúdio | A definir na precificação | Até 300 | Produção recorrente em volume |
| Max | A definir na precificação | Até 300 | Maior capacidade e uso avançado |

Padrões técnicos de geração considerados no cálculo futuro:
- vídeo sempre com duração exata de 8 segundos e proporção 9:16;
- Grok Lite como modelo padrão econômico, sujeito à confirmação de custo/API;
- MiniMax como alternativa, com consumo de créditos maior conforme custo real;
- modelos mais caros somente por escolha explícita do usuário;
- imagem e vídeo devem ser precificados separadamente no backend.

## O que falta antes de calcular créditos e valores

Ainda não há tabela de catálogo de planos, custos de provedores confirmados, preços em BRL, tributos, taxas de pagamento ou margem aprovada. Portanto, não atribuir agora uma quantidade final de créditos nem um preço mensal.

Para transformar capacidade em créditos, medir/validar:
1. custo líquido por imagem de cada provedor habilitado;
2. custo líquido por vídeo de 8 segundos em Grok Lite;
3. custo líquido por vídeo de 8 segundos em MiniMax;
4. retries, falhas, armazenamento, egress, fila e processamento;
5. margem alvo, impostos, câmbio e taxas de pagamento;
6. custo por ação Seller e limites próprios do hub Seller.

A regra deve ser definida centralmente no servidor e versionada. O navegador nunca informa preço, custo ou saldo.

## Regras operacionais

- Um usuário pode contratar Seller e Afiliado simultaneamente, com assinaturas e créditos separados.
- Ausência de entitlement significa acesso comercial inativo.
- Créditos devem ser reservados antes de uma ação cobrável, capturados após sucesso e liberados em falhas recuperáveis; tudo idempotente e auditável.
- Não permitir saldo negativo nem escrita direta pelo navegador.
- Não conceder créditos gratuitos ou promocionais sem política aprovada e ledger de concessão.
- Não anunciar disponibilidade, limites ou resultados de modelos sem integração e custos validados.

## Estado técnico verificado

- Existem tabelas de entitlement por hub, carteira, reserva e ledger append-only.
- Existe tabela de preços de ações por hub, mas não há preços ativos cadastrados.
- Não existe workspace de produção ao qual um saldo possa ser atribuído.
- A função de reserva exige entitlement ativo e versões legais correntes aceitas.
- Não há assinatura, cobrança nem conexão de marketplace criada para o usuário.

## Decisão nesta etapa

Manter este catálogo como proposta interna. Não ativar preços de ações, não conceder saldo de produção e não criar entitlement real enquanto não houver custo medido, política comercial aprovada, aceite legal e workspace provisionado por fluxo de cadastro válido. Os saldos de teste devem existir apenas em transações de teste revertidas.


## Conversão técnica preliminar de créditos (não comercial)

Para tornar a simulação reproduzível, o incremento de catálogo usa temporariamente:
- imagem: 1 crédito;
- vídeo de 8 segundos em Grok Lite: 10 créditos;
- vídeo de 8 segundos em MiniMax: 20 créditos.

A partir desses custos provisórios:
- Criador: 100 imagens + 18 vídeos padrão = 280 créditos/mês;
- Estúdio: 100 imagens + até 300 vídeos padrão = 3.100 créditos/mês;
- Max: 300 imagens + até 300 vídeos padrão = 3.300 créditos/mês.

Os preços técnicos estão cadastrados com `is_active=false`, os planos permanecem `draft` e nenhum valor em BRL foi definido. A proporção 1:10:20 é uma hipótese de produto para simulação; substituir após medir custos, retries, infraestrutura, câmbio, tributos e margem. Esses números não concedem saldo a nenhum workspace.


## Alteração de padrão — 19 de dezembro de 2026

O novo padrão do produto é **exatamente 8 segundos**, em proporção 9:16, para todas as gerações de vídeo do hub Afiliado. O padrão anterior de 10 segundos foi substituído.

A redução para 8 segundos busca diminuir custo de inferência e processamento. Os custos técnicos provisórios por vídeo permanecem em 10 créditos para Grok Lite e 20 para MiniMax até que o faturamento real por segundo/execução dos provedores seja medido; não presumir que o preço do provedor seja linear com a duração. Cada requisição de geração deverá enviar/validar 8 segundos no adaptador do modelo. A camada de geração de vídeo ainda precisa ser implementada e testada com cada provedor antes de qualquer geração real.

A proporção padrão continua 9:16. Modelos alternativos não podem substituir silenciosamente a duração por 10 segundos ou outro valor.
