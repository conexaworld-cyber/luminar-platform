# ADR-0003 — Proteção de credenciais de marketplaces

- Status: proposed; awaiting product and security review. Implementation remains blocked until the encryption/KMS provider is selected.
- Date: 2026-12-16.
- Scope: OAuth access/refresh tokens and marketplace API credentials.

## Context

A Luminar conecta contas externas de Seller e Afiliado. Esses tokens podem permitir leitura e alteração de dados em marketplaces e precisam sobreviver a reinícios, rotação e processamento assíncrono. Guardá-los em colunas normais junto dos metadados de conexão aumenta o impacto de vazamentos por consultas, logs, exports ou APIs.

## Decision

1. A tabela public.marketplace_connections guarda apenas metadados de conexão.
2. Segredos ficam em private.integration_credentials, em schema fora do Data API, e são cifrados pela aplicação antes de persistir.
3. Adotar envelope encryption:
   - Gerar uma data-encryption key (DEK) aleatória por conexão/versão de credencial.
   - Cifrar o payload OAuth com AES-256-GCM.
   - Persistir ciphertext, nonce de 96 bits, authentication tag, wrapped DEK e key_version.
   - Associar additional authenticated data ao connection_id, marketplace_key e key_version, para evitar troca de ciphertext entre conexões.
   - Envolver a DEK através de um KMS/secret manager externo; o identificador do KEK e a versão ficam registrados para rotação.
4. KMS/KEK nunca fica no banco, no repositório ou em variável NEXT_PUBLIC_.
5. Somente worker/serviço de integração server-side pode descriptografar tokens. Rotas de UI e queries de usuário não recebem o payload.
6. Rotação deve suportar rewrap da DEK sem expor o segredo em logs. Revogação deve chamar o provedor quando possível e remover material local em seguida.
7. OAuth usa state aleatório, curto prazo, uso único e PKCE quando suportado. A transação associa usuário, workspace, marketplace, hub e redirect permitido; não confiar em workspace ou destino enviados livremente no callback.
8. Logs, Sentry, PostHog, traces e mensagens de erro nunca incluem token, authorization header, client secret, code ou payload OAuth.

## Consequences

- O banco guarda ciphertext e metadados de rotação, não segredo utilizável em texto claro.
- Será necessário selecionar e configurar um KMS/secret manager antes da primeira conexão real.
- Workers terão privilégios específicos para descriptografar; credenciais de runtime não serão compartilhadas com browser.
- Desconectar uma conta precisa diferenciar desconexão lógica, revogação remota pendente e exclusão do ciphertext.
- Acesso de suporte a credenciais não será oferecido no dashboard.

## Alternatives considered

- Colunas de token em marketplace_connections: rejeitado por misturar metadados comuns e segredos acessíveis por caminhos de consulta.
- Supabase Vault como único mecanismo: não escolhido como proteção final para tokens por usuário, pois o serviço de integração ainda precisa de controle externo de chave, separação de papéis, rotação e política de descriptografia. Pode ser avaliado para segredos operacionais de banco, mas não substitui este desenho.
- Criptografia somente com variável de ambiente estática: rejeitada como destino final por dificultar rotação, separação por ambiente e gerenciamento de chave.

## Required verification

- Testes garantem que metadados e endpoints nunca retornam ciphertext ou material de chave a membros comuns.
- Credenciais não aparecem em logs, erros, traces, telemetria ou snapshots.
- Testar rotação, token expirado, refresh concorrente, revogação, falha de KMS e recuperação após indisponibilidade.
- Revisar acesso de workers e KMS antes de abrir qualquer conector.
