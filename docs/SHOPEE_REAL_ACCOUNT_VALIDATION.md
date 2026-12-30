# Validação de duas contas Shopee — roteiro de homologação

Data: 28/12/2026. PR #34. **Não é autorização para ativar as flags, instalar propostas em ambiente hospedado, contatar o provedor com credenciais ou realizar operações pagas.**

## Evidência já existente e novo ensaio

- A auditoria integrada anterior passou Quality e Database Tests no SHA anterior.
- `supabase/ci/shopee-enrollment-session.mjs` instala as três propostas de enrollment/histórico/gerenciamento exclusivamente no Supabase descartável após pgTAP, usando os gates existentes de CI. O script usa os clientes SSR/Auth, admin REST, Vault, quotas e actions reais da aplicação. A camada de cookies de Next e a prova/transportes externos são simulados apenas no harness.
- Duas contas Auth novas e confirmadas, cookies separados, workspaces pessoais e credenciais sintéticas distintas: negar ausência de consentimento/entitlement, negar workspace alheio, negar verifier ausente, validar cadastro individual, links individuais concorrentes, quota individual e batch separados, histórico privado, mudança de favorito/etiqueta e negação de exclusão cruzada, negação REST de leitura do Vault e histórico, suspensão de plano. Exatamente três mutações **sintéticas**; bloqueio de todo tráfego não-local fora do stub Shopee.
- O modo `--compile-only` não toca rede/banco; a execução completa requer CI, projeto `luminar-platform-ci`, Docker, CLI e loopback. Nenhuma sessão, token, secret ou App ID real é solicitado. O teste não comprova que a Shopee autoriza a conta ou que uma comissão real será atribuída.

## Gate externo: o que falta

Portal oficial: https://affiliate.shopee.com.br/open_api. Em 28/12, o acesso público via ferramenta de pesquisa só entregou shell JavaScript; o Explorer não respondeu por essa ferramenta. A consulta anterior pelo navegador encontrou login obrigatório no portal de Open API. O Explorer consultado em 27/12 documentou a mutation em lote, mas não a prova de conta/escopo. Não deduzir titularidade de uma assinatura válida, catálogo ou short link.

Solicitar ao titular somente material documental oficial, sem segredos ou IDs pessoais: contrato de operação válida para comprovar identidade do afiliado associada ao App ID e capacidade de gerar links, ou método alternativo oficialmente autorizado (incluindo revogação/rotação). Se não existir, não oferecer conexão autodeclarada; manter bloqueio. A autorização explícita já concedida para cache público de ofertas por 24h não aprova retenção de links privados ou credenciais de outras contas. Separar política de retenção/expurgo, remoção da conexão e tratamento de histórico, sem ampliar a retenção comercial por padrão.

## Sequência para homologação futura

1. Evidência do método oficial aprovada, verificador real implementado e validado em testes negativos; confirmação do titular A e B em seus próprios portais. Não compartilhar credenciais pelo chat, logs, tickets ou capturas.
2. Confirmar ambiente dedicado de homologação e aprovação explícita de instalação das propostas, política de quota e custo/uso. Não aplicar em produção. Manter flag de produção e integração de terceiros fechadas. Estabelecer rollback que desabilita primeiro novas gerações e depois revoga vínculos e expurga dados conforme política aprovada.
3. Cada titular entra na sua própria conta Luminar e autoriza individualmente; comprovar vínculo e escopo via mecanismo aprovado, sem credencial global/piloto. Testar recusa/expiração de prova, conexão concorrente e revogação.
4. Após autorização de chamadas reais e disponibilidade de cota, escolher um produto comum e realizar uma geração por conta; verificar oficialmente atribuição a cada titular (ou evidência oficial equivalente). Não presumir atribuição por formato de URL. Testar geração em lote separadamente e falhas sem replay.
5. Verificar histórico, filtros/favoritos/remoção, ausência de acesso cruzado, desligamento da conexão, expurgo e quota independente. UI de histórico não consta nos anexos oficiais; não inventar layout.
6. Registrar evidência sem tokens, URLs pessoais, credenciais ou dados de terceiros; aprovar somente os passos realmente observados. Release, merge e habilitação hospedada dependem de aprovação expressa.

**Status:** ensaio CI preparado; execução real com Shopee, política de histórico real e aprovação de instalação hospedada pendentes.
