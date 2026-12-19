# AWS KMS + Vercel OIDC — credenciais de marketplaces

## Decisão

A Luminar adotará AWS KMS Customer Managed Key (CMK) + Vercel OIDC, usando envelope encryption. O KMS protege as chaves de dados; o payload OAuth é cifrado no servidor com AES-256-GCM. O banco guarda somente ciphertext, nonce, tag, DEK envelopada e metadados.

Não serão usados access keys AWS estáticos, variáveis NEXT_PUBLIC ou segredos AWS no banco/repositório. O Supabase Vault não será o cofre definitivo nesta etapa porque sua disponibilidade publicada está em Public Alpha.

## Arquitetura implementada no código

- src/lib/security/aws-kms.ts: troca o token OIDC do request Vercel por credenciais STS temporárias (15 minutos) e assina as chamadas KMS com AWS Signature Version 4. As credenciais STS ficam apenas em memória de processo e não são gravadas.
- src/lib/security/credential-envelope.ts: AES-256-GCM com nonce de 96 bits, tag de 128 bits e AAD derivada de workspace, connection, marketplace e versão do envelope.
- src/lib/integrations/credential-vault.ts: gera DEK via KMS, persiste o envelope cifrado por RPC server-role-only e descriptografa somente em ambiente server-only.
- private.integration_credentials: armazenamento fora do Data API, RLS habilitado sem políticas de browser e acesso apenas pelo backend confiável.
- As funções públicas de store/get/delete são wrappers server-role-only; não retornam a credencial em texto claro.
- O envelope atual usa versão 1; cada regravação incrementa credential_version e substitui ciphertext/DEK de forma atômica.

## Provisionamento AWS pendente

O repositório contém infra/aws/luminar-kms-oidc.yml, um template CloudFormation para criar:
1. O provedor OIDC da equipe Vercel.
2. Uma CMK simétrica com rotação automática habilitada.
3. Um IAM role que confia exclusivamente no projeto luminar-platform-app no ambiente production.
4. Permissões KMS limitadas à chave e aos nomes de encryption-context da Luminar.

Antes do deploy, substitua cada ocorrência de REPLACE_WITH_VERCEL_TEAM_SLUG pelo slug exato da equipe mostrado na URL da Vercel. O parâmetro VercelTeamSlug do template deve receber o mesmo valor. A trust policy usa correspondência exata para aud e sub; Preview e Development não recebem acesso ao role de produção.

Implante o template na região sa-east-1 (São Paulo) da conta AWS que será proprietária da chave. Após o stack ser criado, configure no projeto Vercel, somente no target Production:
- AWS_ROLE_ARN = output KmsRoleArn
- AWS_REGION = output KmsRegion (deve permanecer fixo)
- AWS_KMS_KEY_ID = output KmsKeyArn

Não configure access keys. A documentação Vercel informa que o token OIDC chega ao runtime via header x-vercel-oidc-token; a trust policy deve restringir equipe, projeto e ambiente. A região AWS precisa ser pinada porque AWS_REGION pode refletir a região da função e variar com failover.

## Execução operacional e testes

- tests/unit/credential-envelope.test.ts cobre round-trip, AAD entre tenants/conexões/marketplaces, dimensões do nonce/tag e tamanho do payload.
- tests/unit/aws-kms.test.ts garante falha fechada quando role/região não estão configuradas.
- supabase/migrations/20261219020000_create_private_integration_credentials.sql e o pgTAP correspondente permanecem versionados para validação no CI.
- Nenhuma migration foi aplicada ao Supabase hospedado; nenhuma role/key AWS foi criada; nenhuma variável Vercel foi alterada nesta entrega.
- O fluxo OAuth da Shopee Seller ainda exige os identificadores e segredos específicos do Open Platform e confirmação do contrato oficial atual. As credenciais Affiliate existentes não são intercambiáveis com credenciais Partner/Seller.

## Rotação e incidentes

A CMK tem rotação automática habilitada. Para migração de uma CMK para outra, re-envolver a DEK com ReEncrypt mantendo exatamente o mesmo encryption context; só então atualizar kms_key_arn e wrapped_dek. Revogação remota da Shopee deve preceder a exclusão local quando o contrato do provedor oferecer endpoint oficial. Falhas de KMS devem falhar fechadas, sem devolver payload parcial.
