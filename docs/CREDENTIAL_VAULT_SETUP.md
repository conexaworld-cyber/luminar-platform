# Credenciais de marketplaces — Supabase Vault

## Decisão sem serviço adicional de KMS

A Luminar usa a extensão Supabase Vault já instalada no projeto (vault 0.3.2). Não será criada uma conta AWS, uma chave KMS, uma role OIDC ou uma variável AWS na Vercel.

O Supabase Vault armazena os segredos com criptografia autenticada em disco; o segredo em texto claro só aparece na view vault.decrypted_secrets. A view e as tabelas Vault foram retiradas dos grants de anon, authenticated e service_role. A aplicação só acessa o conteúdo por funções SECURITY DEFINER em public, que verificam explicitamente a claim role=service_role.

## Arquitetura

- public.marketplace_connections: mantém apenas metadados da conexão.
- private.integration_credentials: mantém workspace, conexão, marketplace, ID do segredo Vault e versão. O schema private não é acessível pelas roles da API.
- vault.secrets: mantém o conteúdo criptografado e autenticado em repouso.
- public.store_marketplace_credential: cria ou atualiza o segredo apenas para conexões correspondentes e não desconectadas.
- public.get_marketplace_credential: abre a view descriptografada somente dentro do contexto confiável do servidor e retorna o payload para a aplicação server-side.
- public.delete_marketplace_credential: remove o segredo do Vault e o vínculo privado.
- src/lib/integrations/credential-vault.ts: client server-only que chama somente as três RPCs acima.

Não há chave mestre adicional, variável de ambiente ou serviço de terceiros a provisionar. O uso permanece dentro do projeto Supabase existente e sujeito aos limites de armazenamento/uso do plano atual.

## Limite de segurança

Esta opção elimina a cobrança de uma chave KMS externa e mantém cifragem em repouso gerenciada pelo Supabase. Ela não cria uma fronteira independente entre o banco e um KMS externo: um administrador com privilégios de proprietário do banco ainda integra a fronteira de confiança e pode acessar recursos internos do Vault. Por isso:
- não conceder acesso de banco proprietário a usuários da aplicação;
- não expor o schema vault na API;
- não conceder leitura da view vault.decrypted_secrets às roles de API;
- não registrar tokens, códigos OAuth, payloads ou respostas de credenciais em logs;
- retornar segredos somente a workers/rotas server-only após autorização de workspace.

## Ciclo de vida

1. OAuth callback valida state, usuário, workspace, marketplace e redirect permitido no servidor.
2. A conexão é associada ao workspace e recebe os tokens por store_marketplace_credential.
3. Atualização de token usa a mesma RPC e incrementa credential_version.
4. Workers recuperam tokens com get_marketplace_credential, executam a operação oficial do marketplace e nunca enviam credenciais ao browser.
5. Desconexão chama primeiro a revogação oficial quando disponível e depois delete_marketplace_credential.

Não inserir manualmente credenciais de produção no Vault antes de existir um fluxo OAuth oficial e testado para aquele marketplace.
