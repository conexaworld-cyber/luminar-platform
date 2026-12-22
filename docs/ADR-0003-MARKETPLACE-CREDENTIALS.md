# ADR-0003 — Proteção de credenciais de marketplaces

Revisão do contrato oficial Shopee · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `5733114c40b23ad2e99be56f5011906dba883071`. Documentação autenticada consultada em 20/12/2026: [API List](https://affiliate.shopee.com.br/open_api/list), [produto](https://affiliate.shopee.com.br/open_api/list?type=product_offer), [link](https://affiliate.shopee.com.br/open_api/list?type=short_link), [autenticação](https://affiliate.shopee.com.br/open_api/document?type=authentication) e [overview](https://affiliate.shopee.com.br/open_api/document?type=overview). A busca por keyword não deve combinar listType/matchId; corrigida query e diagnóstico. IDs Int64 preservados como strings; números imprecisos rejeitados. Taxa máxima decimal convertida para pontos percentuais (0,123 = 12,3%), preço/comissão em moeda local BRL; início/fim referem-se à oferta e não à janela de vendas (segue desconhecida). Índice experimental continua fechado. Documentação confirma assinatura e generateShortLink, limite geral de 8.000 chamadas/hora, mas não lista endpoint de identidade/titularidade nem prova de escopo/vínculo do ID afiliado. O portal da conta autenticada indica que Open API ainda não foi liberada; [formulário oficial de solicitação](https://help.shopee.com.br/portal/webform/bbce78695c364ba18c9cbceb74ec9091) incluído na seção de preparação. Não foi feita solicitação, geração real de link ou alteração em produção/banco hospedado. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027634) aprovado (293 unitários e 44 E2E), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027512) aprovado. [Preview READY](https://luminar-platform-kgdjvth7w-conexa-ia.vercel.app/affiliate/shopee/garimpo). Próximo: aprovação do acesso pela Shopee, confirmar com provedor procedimento oficial de vínculo de conta/capability, revisar revogação e quota, e testar com credenciais individuais em ambiente protegido; não presumir identidade a partir de query assinada. Créditos restritos à mídia Shopee Afiliado.

- Status: accepted; Supabase Vault selected as the no-additional-service-cost implementation.
- Date: 2026-12-19.
- Supersedes: the initial AWS KMS + Vercel OIDC proposal.
- Scope: OAuth access/refresh tokens and marketplace API credentials.

## Complemento: proposta de cadastro atômico Shopee (20/12/2026)

O arquivo `supabase/proposals/shopee_affiliate_enrollment.sql` é somente para teste transacional e não deve ser aplicado a banco hospedado. O backend trusted-only deve receber identidade da sessão verificada e identidade/escopo da conta da operação oficial (ainda não localizada na documentação pública); nunca de autodeclaração do cliente. O RPC verifica sessão em auth.sessions, usuário, workspace pessoal e entitlement, aceites, formato e frescor da evidência. Registra conexão, fingerprint do App ID, vínculo único de conta, Vault e capability de forma atômica; conflito não informa qual conta já existe. A natureza da prova e a confiança no servidor são pré-condições, não comprovadas pelo SQL. Não há endpoint público nem ativação hospedada. Rotação, revogação, exclusão, retenção e transferência precisam de protocolo aprovado; nenhum saldo ou preço é criado.

Fontes públicas: [ID de afiliado](https://help.shopee.com.br/portal/10/article/148030-O-que-%C3%A9-o-ID-de-Afiliado-e-onde-encontr%C3%A1-lo) e [Portal oficial](https://affiliate.shopee.com.br/dashboard). A documentação autenticada da Open API ainda é necessária para confirmar a operação de identidade e capacidade, assim como limites e formato de IDs. Busca aprovada não equivale a vínculo.

## Complemento: atribuição individual Shopee (20/12/2026)

- A credencial global de descoberta serve exclusivamente à busca; nenhum `offerLink` dessa conta pode chegar ao cliente. O link de produto é canônico e sem parâmetros de atribuição.
- Ações de geração não aceitam URL, usuário, connection ID, credenciais ou sub-IDs do cliente; recebem IDs de produto e workspace como seletor. Workspace pessoal, titularidade, delegação de capability, entitlement e identidade no Vault são revalidados no servidor. Apenas uma conexão elegível é permitida; sem fallback para a conta global.
- Quota por usuário/workspace, sem créditos. A mutação é única, não segue redirecionamento HTTP e valida o short link de retorno. A confirmação de titularidade/escopo pelo provedor e a configuração de quota ainda precisam ser implementadas e aprovadas. A chamada a um provedor não é transacional com Supabase; o gate permanece local até revisão de revogação/rotação, segurança e teste oficial.
- Nunca solicitar ou gravar credenciais reais no chat, código, testes ou logs. O contrato e a conta de teste devem ser validados no ambiente protegido antes de qualquer liberação.

## Context

A Luminar conecta contas externas de Seller e Afiliado. Esses tokens podem permitir leitura e alteração de dados em marketplaces e precisam sobreviver a reinícios, rotação e processamento assíncrono. Guardá-los em colunas normais junto dos metadados de conexão aumenta o impacto de vazamentos por consultas, logs, exports ou APIs. A arquitetura também precisa evitar criar uma cobrança de serviço KMS adicional nesta fase.

## Decision

1. public.marketplace_connections guarda somente metadados de conexão.
2. O conteúdo das credenciais fica em Supabase Vault, a extensão vault já instalada no projeto.
3. private.integration_credentials contém apenas a relação workspace/conexão/marketplace, o UUID do segredo Vault e a versão.
4. Vault mantém o payload em repouso com authenticated encryption. A view vault.decrypted_secrets não tem grants para anon ou authenticated.
5. A role service_role permanece a identidade confiável do servidor; somente código server-only pode usar essa identidade. As funções SECURITY DEFINER em public validam auth.jwt()->>'role' = 'service_role' e a associação exata de workspace, connection e marketplace.
6. Os módulos TypeScript que chamam essas RPCs são server-only. Segredos não podem chegar ao browser, logs, Sentry, PostHog, traces ou mensagens de erro.
7. OAuth usa state aleatório, curto prazo, uso único e PKCE quando suportado. A transação associa usuário, workspace, marketplace, hub e redirect permitido; não confiar em workspace ou destino enviados livremente no callback.
8. Atualizar credenciais preserva o mesmo segredo lógico e incrementa credential_version; desconectar remove o segredo depois de iniciar a revogação remota oficial quando disponível.

## Security boundary and trade-offs

Supabase Vault fornece cifragem autenticada em repouso integrada ao Postgres e protege segredos em backups/replication streams. Isso evita uma chave KMS externa e não exige um fornecedor/conta AWS adicional.

A fronteira de confiança, porém, permanece dentro do projeto Supabase. Um administrador/proprietário do banco ou a identidade service_role faz parte da fronteira de confiança e pode acessar recursos internos do Vault. Esta opção não oferece a separação operacional independente que AWS KMS ou outro HSM gerenciado poderia fornecer futuramente. A evolução para KMS externo será reavaliada quando o volume/risco justificar o custo adicional.

## Alternatives considered

- AWS KMS + Vercel OIDC: tecnicamente forte, mas cada chave customer-managed tem custo recorrente; adiado para quando a operação justificar o custo.
- Chave estática em variável de ambiente da Vercel: não escolhida; aumentaria o impacto de uma exposição do runtime e exigiria gerenciar rotação de chave da aplicação.
- Tokens em colunas de public.marketplace_connections: rejeitado por misturar metadados comuns e segredos acessíveis por caminhos de consulta.
- Um segredo por integração num serviço externo: rejeitado nesta etapa por adicionar outro serviço e custo.

## Required verification

- pgTAP valida RLS, ausência de grants diretos às roles de API e privilégios RPC server-only.
- Testes unitários validam o contrato TypeScript das operações store/get/delete.
- Testar OAuth real, refresh concorrente, revogação, token expirado e falhas do Vault antes de liberar cada conector.
