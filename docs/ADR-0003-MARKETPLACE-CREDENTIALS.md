# ADR-0003 — Proteção de credenciais de marketplaces

- Status: accepted; application code and migration prepared; AWS account federation and hosted migration remain pending.
- Date: 2026-12-18.
- Scope: OAuth access/refresh tokens and marketplace API credentials.

## Context

A Luminar conecta contas externas de Seller e Afiliado. Esses tokens podem permitir leitura e alteração de dados em marketplaces e precisam sobreviver a reinícios, rotação e processamento assíncrono. Guardá-los em colunas normais junto dos metadados de conexão aumenta o impacto de vazamentos por consultas, logs, exports ou APIs.

## Decision

1. public.marketplace_connections guarda somente metadados de conexão.
2. Segredos ficam em private.integration_credentials, fora do Data API; são cifrados pela aplicação antes de persistir.
3. Usar AWS KMS Customer Managed Key (CMK) + Vercel OIDC:
   - Gerar uma DEK AES-256 por conexão e gravação de credencial via GenerateDataKey.
   - Cifrar o payload OAuth com AES-256-GCM, nonce de 96 bits e authentication tag de 128 bits.
   - Persistir ciphertext, nonce, tag e wrapped DEK.
   - Usar encryption context e AAD associados a workspace_id, connection_id, marketplace_key e envelope_version.
   - A CMK não sai do AWS KMS; o serviço recebe somente a DEK em memória.
   - AWS_ROLE_ARN e AWS_REGION são configuração server-only, nunca NEXT_PUBLIC_*. O runtime recebe role temporária por OIDC; nenhuma access key longa é criada.
4. O role AWS deve confiar somente no sub exato da equipe/projeto/ambiente Vercel autorizado e ter ações KMS apenas na CMK da Luminar.
5. Somente código server-only e o role confiável podem descriptografar tokens. Rotas de UI e queries de usuário não recebem ciphertext nem payload.
6. Rotação de chave usa re-encryption/rewrap da DEK sem expor o segredo em logs. Revogação chama o provedor quando possível e remove material local em seguida.
7. OAuth usa state aleatório, curto prazo, uso único e PKCE quando suportado. A transação associa usuário, workspace, marketplace, hub e redirect permitido; não confiar em workspace ou destino enviados livremente no callback.
8. Logs, Sentry, PostHog, traces e mensagens de erro nunca incluem token, authorization header, client secret, code ou payload OAuth.

## Consequences

- O banco guarda ciphertext e metadados de rotação, não segredo utilizável em texto claro.
- O provisionamento AWS é feito por infra/aws/luminar-kms-oidc.yml; docs/KMS_AWS_OIDC_SETUP.md descreve as etapas e os três parâmetros Vercel necessários.
- A role de produção não deve ser reutilizada em Preview ou Development. Ambientes separados exigem roles e trust policies próprias.
- Workers terão privilégios específicos para descriptografar; credenciais de runtime não serão compartilhadas com browser.
- Desconectar uma conta precisa diferenciar desconexão lógica, revogação remota pendente e exclusão do ciphertext.
- Acesso de suporte a credenciais não será oferecido no dashboard.

## Alternatives considered

- Colunas de token em public.marketplace_connections: rejeitado por misturar metadados comuns e segredos acessíveis por caminhos de consulta.
- Supabase Vault como único mecanismo: não escolhido para tokens de produção porque o produto está publicado como Public Alpha; permanece candidato somente para avaliação futura de segredos internos do banco.
- Criptografia somente com variável de ambiente estática: rejeitada como destino final por dificultar rotação, separação por ambiente e gerenciamento de chave.
- AWS Secrets Manager com um secret por conexão: não adotado inicialmente porque cada credencial de marketplace já é armazenada no PostgreSQL; envelope encryption evita duplicar o payload em um segundo serviço e permite guardar somente a DEK envelopada no banco.

## Required verification

- Testes garantem que metadados e endpoints nunca retornam ciphertext ou material de chave a membros comuns.
- Credenciais não aparecem em logs, erros, traces, telemetria ou snapshots.
- Testar rotação, token expirado, refresh concorrente, revogação, falha de KMS e recuperação após indisponibilidade.
- Revisar acesso de workers e KMS antes de abrir qualquer conector.
