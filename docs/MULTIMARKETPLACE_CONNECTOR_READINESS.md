# Matriz de prontidão — integrações multimarketplace

**Status:** arquitetura e dependências mapeadas; nenhuma conexão real ativa.  
**Data:** 19 de dezembro de 2026

A Luminar deve modelar capacidades por marketplace e por hub. “Conectar marketplace” não é uma autorização universal: credenciais, escopos, APIs e processos de aprovação diferem entre programas de afiliados e APIs de vendedor.

## Matriz por provedor

| Marketplace | Afiliado | Seller | Credenciais/dependências principais | Estado |
|---|---|---|---|---|
| Shopee | Affiliate Open API / Open API Explorer, com App ID e Secret para requisições assinadas; verificar o schema autenticado e campos liberados | Shopee Open Platform com aplicativo de parceiro, Partner ID/Key, redirect URI registrado, OAuth de seller e shop_id | As credenciais do programa de afiliados não substituem Partner ID/Key do Seller | Affiliate app credentials reportedly provisioned but values not confirmed; seller OAuth credentials absent |
| Mercado Livre | Programa e APIs de afiliado devem ser verificados separadamente; não presumir que OAuth de seller fornece métricas de afiliado | OAuth 2.0 Authorization Code server-side, troca de code por access/refresh token e escopos aprovados | App ID/Secret, redirect URI exato, conta de desenvolvedor e aprovação do aplicativo | Not connected |
| Amazon Brasil | Creators API para Associates; exige participação aprovada no programa e acesso/credenciais da API | Selling Partner API é integração separada, com app, roles e autorização de vendedor | Associates tag/Creators API credentials para afiliado; SP-API app/security profile para seller | Not connected |
| SHEIN | Não presumir uma API pública de afiliados equivalente; verificar programa e autorização específicos | SHEIN Open Platform é orientada a operações de sellers, com solicitação de conta, criação/revisão de app e autorização | App aprovado e escopos/capacidades aprovados pela SHEIN | Not connected |
| AliExpress | Open Platform / Affiliate APIs conforme programa, app e permissões aprovadas | Seller APIs dependem de aplicativo/conta e autorização específica | App Key/Secret, access token e permissões habilitadas por API | Not connected; confirm entitlement/permissions before implementation |

## Arquitetura que deve ser comum

1. **Registro de conexão:** workspace, marketplace, tipo de conta/hub, ator, escopos e estado. Nunca guardar segredo em `public.marketplace_connections`.
2. **OAuth state:** aleatório, curto, uso único, ligado no servidor ao usuário, workspace, marketplace, hub e redirect permitido. Não confiar em workspace/destino vindos livremente do callback.
3. **Callback:** validar state, domínio, redirect, código, identidade externa e escopos; trocar code por token no servidor.
4. **Vault:** salvar access/refresh token em Supabase Vault via RPC server-only. Nunca devolver credenciais ao browser ou registrar em logs.
5. **Refresh:** rotação concorrente e idempotente, validade, falhas, revogação e reautorização.
6. **Capability grants:** conceder apenas capabilities aprovadas pela plataforma e pelo usuário; conexão ativa não implica todos os escopos.
7. **Rate limiting:** cotas por marketplace, app, workspace e ação; retries com backoff e idempotência.
8. **Observabilidade:** registrar sucesso/falha e latência sem tokens, headers de autorização ou payloads sensíveis.
9. **Desconexão:** iniciar revogação remota quando suportada, eliminar credenciais do Vault e marcar o estado de conexão de forma auditável.

## Ordem técnica recomendada

### 1. Shopee Afiliados — primeiro conector de pesquisa
- Confirmar, no Open API Explorer autenticado da conta, o contrato GraphQL de cada operação disponível.
- Confirmar campos para produto, comissão, vendas, janela temporal, moeda, paginação e frescor.
- Não inferir concorrência de afiliados se a API não expuser esse dado.
- Implementar assinatura de requisição server-side com relógio sincronizado, timeout, retry e sanitização dos erros.
- Testar uma consulta controlada e de baixo volume antes de abrir o release gate do Garimpo.

### 2. Shopee Seller — trilha separada
- Requer aplicativo Shopee Open Platform e credenciais de parceiro próprias.
- Cadastrar o domínio de callback exato na aplicação da Shopee.
- Implementar autorização do seller, callback, troca de tokens e refresh conforme documentação habilitada.
- Não reutilizar o App ID/Secret do Affiliate Open API como Partner ID/Key.

### 3. Mercado Livre Seller
- Implementar OAuth Authorization Code server-side e refresh token rotativo.
- Restringir redirect URI e escopos aos recursos necessários.
- Validar separadamente os programas/capacidades de afiliados antes de prometer recursos no hub Afiliado.

### 4. Amazon
- Para Afiliado, seguir onboarding oficial Amazon Associates/Creators API e confirmar elegibilidade da conta Amazon Brasil.
- Para Seller, tratar Selling Partner API como produto técnico distinto, com seu próprio app e autorização.
- Não misturar Associate tag, Creators API credentials e credenciais SP-API.

### 5. SHEIN e AliExpress
- Implementar apenas depois da aprovação dos aplicativos e scopes correspondentes.
- Manter matriz de capacidades dinâmica e estados “não disponível”, “aguardando aprovação” e “conectado”.
- Não usar scraping, credenciais compartilhadas ou APIs não autorizadas.

## Dependências bloqueadoras atuais

- Não há registros de conexão no banco; não existem tokens no Vault.
- Os valores das variáveis sensíveis Shopee não podem ser inspecionados em texto; é necessário confirmar na Vercel que estão preenchidos sem copiar segredos para o chat.
- Não foi verificada no projeto a configuração de Partner ID/Key de Shopee Seller.
- Ainda não há credenciais/app aprovados de Mercado Livre, Amazon, SHEIN ou AliExpress.
- Os documentos legais continuam draft; Auth e os release gates permanecem fechados.
- Antes de uma integração real, cada marketplace precisa de documentação autenticada, revisão de termos/escopos e teste em ambiente apropriado.

## Fontes primárias e pontos a validar

- Shopee Open Platform Developer Guide: https://open.shopee.com/developer-guide/20
- Shopee Affiliate Open API: https://open-api.affiliate.shopee.com.br/
- Mercado Livre — autenticação e autorização: https://developers.mercadolivre.com.br/pt_br/autenticacao-e-autorizacao
- Amazon Brasil — Creators API onboarding: https://associados.amazon.com.br/creatorsapi/docs/en-us/onboarding/register-for-creators-api
- Amazon — Creators API introduction: https://associados.amazon.com.br/creatorsapi/docs/en-us/introduction
- SHEIN Open Platform: https://openapi-portal.sheincorp.com/
- AliExpress Open Platform: https://open.aliexpress.com/

A documentação autenticada e os termos de cada programa prevalecem sobre resumos públicos. Uma capability só deve aparecer como liberada depois de um teste real e da confirmação dos escopos.


## Contrato normalizado de ofertas — desenvolvimento

- Branch `feat/affiliate-normalized-offer-contract` parte da PR #18 e introduz `NormalizedAffiliateOffer`, compartilhável entre adapters por marketplace.
- Primeira implementação: adapter `normalizeShopeeAffiliateOffer` para a operação Affiliate `productOfferV2`.
- O contrato preserva valores brutos, valor numérico interpretável, campo de origem e horário de coleta.
- Preço e comissão não recebem código monetário presumido; escala de avaliação permanece desconhecida quando a fonte não a declara.
- A janela de vendas mantém os valores brutos do provedor e só normaliza timestamps quando o formato é reconhecível. Isso não declara a janela como mensal.
- Contagem de afiliados concorrentes fica `null` com status `not_in_current_offer_query`; não se inventa métrica concorrencial.
- Ainda não há adapters funcionais para Mercado Livre, Amazon, SHEIN ou AliExpress; a camada comum os prepara, mas cada fluxo depende de acesso e contrato oficial separados.


See [MULTIMARKETPLACE_AFFILIATE_AVAILABILITY.md](./MULTIMARKETPLACE_AFFILIATE_AVAILABILITY.md) for the Brazil-specific evidence reviewed on 2026-12-19. The findings change the implementation order: Amazon Creators API is conditional on account qualification; the Mercado Livre affiliate API is not currently available per its developer documentation; SHEIN requires its new affiliate platform; and the legacy AliExpress Affiliate API documentation is marked deprecated.
