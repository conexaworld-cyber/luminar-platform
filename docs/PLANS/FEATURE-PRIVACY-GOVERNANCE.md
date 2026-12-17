# ECC Plan — Governança, solicitações de privacidade e retenção

Status: Privacy Center, exportação self-service inicial, prévia de impacto da exclusão e fila administrativa com trilha de auditoria implementados. Auth global permanece desligado; exclusão real segue desativada.
Data: 17/12/2026.

## 1. Descoberta
O projeto possui identidade/workspaces e um ledger versionado de aceite legal. A relação `user_legal_acceptances.user_id` ainda referencia `auth.users` com `ON DELETE CASCADE`, portanto apagar a conta também apagaria essa evidência. Não há decisão jurídica aprovada sobre preservação ou prazo.

## 2. Escopo implementado
- Catálogo interno de dez categorias; todas continuam `pending_legal_review`, sem prazo aprovado e sem disposição automática.
- Solicitações LGPD com metadados mínimos, histórico próprio sob RLS e deduplicação de pedidos ativos.
- Exportação JSON self-service com escopo por titular, login recente e sem armazenamento de arquivo.
- Privacy Center com prévia de impacto e explicação de que protocolar uma exclusão não apaga dados.
- Fila administrativa `/admin/privacy`, gated por server-managed Supabase Auth `app_metadata`.
- Papéis separados: `privacy_operator` e `privacy_legal_reviewer`; não há autoatribuição de função.
- Revisão de estado transacional, identidade, encaminhamento jurídico e cumprimento manual para pedidos não relacionados a exclusão.
- Trilha append-only `privacy_request_events` sem dados livres ou conteúdo sensível.
- RPC SECURITY INVOKER com EXECUTE reservado a `service_role`, bloqueando ações de exclusão.
- Revisor jurídico pode registrar decisão documentada sobre a evidência de aceite, sem ativar a política de retenção ou alterar a FK atual.

## 3. Decisão sobre evidência legal — limite técnico
O fluxo aceita apenas uma referência jurídica controlada e, quando a decisão for preservar, um prazo em dias informado pelo revisor autorizado. A decisão é registrada como evento auditável, mas:
- não atualiza o catálogo de retenção;
- não altera `ON DELETE CASCADE`;
- não cria cópia, anonimização ou arquivo de evidência;
- não libera exclusão da conta;
- não conclui uma solicitação de exclusão.

Foi implementado um preparador em memória para um manifesto candidato: valida o vínculo com a versão exata do documento e seu SHA-256, exige entrada de política aprovada e gera fingerprint HMAC separado sem incluir o UUID bruto do titular. O resultado é explicitamente candidate_only_not_persisted; não consulta nem altera o registro live, não grava arquivo, não calcula expiração e não habilita exclusão. A entrada de aprovação é um contrato futuro, pois o schema atual ainda não registra a proveniência da aprovação jurídica.

Foi proposta a migração `20261217011000_create_retention_policy_review_events.sql`, com histórico versionado, snapshot da categoria, revisor, referência e hash do documento de aprovação. A tabela é append-only e server-only; o legado permanece pendente e não é atualizado automaticamente. O preparador em memória agora exige a última revisão aprovada. A migração está no branch e será testada em transação rollback-only, mas não será aplicada ao projeto live.

## 4. Segurança
- Auth confirmado, sign-in recente de até 15 minutos e claim de `app_metadata` server-managed.
- O browser não determina o próprio papel.
- Eventos não são acessíveis por anon/authenticated.
- Eventos só podem ser lidos/acrescentados por server_role; updates/deletes são proibidos.
- RPC trava a linha e aplica evento + transição na mesma transação.
- Pedidos de exclusão nunca podem receber autorização ou conclusão de cumprimento manual.
- Nenhuma credencial ou texto livre é gravado na trilha.

## 5. Fora de escopo
- Exclusão real, alteração de dados, revogação de tokens e remoção de ativos/analytics.
- Prazos ou fundamentos jurídicos definidos pela engenharia.
- Automação de retenção, pg_cron, Storage lifecycle ou legal hold.
- Provisionamento de operadores e revisores jurídicos.
- Auth/SMTP/redirects e deploy.

## 6. Critérios de validação
- [x] Fila administrativa e papéis separados implementados no código.
- [x] Eventos append-only e função transacional aplicados no Supabase.
- [ ] Testes pgTAP de fluxo administrativo executados.
- [ ] CI completo do commit atual.
- [ ] Revisão independente de segurança e validação jurídica.
- [x] Contrato e preparador em memória para manifesto candidato, sem persistência.
- [x] Modelo versionado de decisões de retenção e pgTAP rollback-only preparado.
- [x] Console interno de revisão jurídica com gate server-side, versão sequencial e validação de documentos de aprovação.
- [ ] Validação jurídica real dos registros de aprovação e dos períodos.
- [ ] Aplicar migração de revisão somente após validação de código e fluxo de autorização.
- [x] Migração de arquivo de evidência legal, verificação SHA-256 e barreira fail-closed contra exclusão física/lógica no Auth (somente branch; não aplicada no live).
- [x] Worker server-only idempotente com validação de HMAC, aprovação vigente e verificação independente do arquivo.
- [ ] Provisionamento controlado de operadores antes de qualquer uso real.

Nenhum agente ECC externo foi executado; decisões e critérios permanecem documentados para revisão rastreável.


O console `/admin/retention` está implementado, mas permanece bloqueado no ambiente atual porque Auth continua desligado. A ação server-side revalida a função jurídica, lê a última revisão e não confia em números de revisão enviados pelo browser. O formulário guarda referências e SHA-256, não o documento jurídico.


## 7. Comprovações operacionais versionadas — incremento técnico

- Migração proposta `20261217020000_create_retention_operational_evidence_registry.sql` com ledger server-only append-only e cinco controles por categoria: implementação verificada, inventário reconciliado, testes de ciclo de vida, responsável formal e monitoramento.
- `privacy_operator` submete e assume a responsabilidade; `privacy_evidence_reviewer` valida/rejeita a revisão exata e não acessa a fila de titulares; `privacy_legal_reviewer` permanece responsável pelas decisões jurídicas.
- Banco impede autoaprovação, duplicidade de decisões, revisões fora de sequência e nova submissão enquanto a anterior aguarda decisão; `service_role` não recebe UPDATE/DELETE/TRUNCATE.
- Painel `/admin/retention` apresenta as últimas submissões, validadas e vigentes, pendentes, rejeitadas e vencidas. O relatório só conta a última revisão validada e não expirada.
- Referência e SHA-256 ficam no ledger; o artefato externo precisa ser mantido e examinado no repositório documental autorizado. O produto ainda não faz upload nem valida o conteúdo do artefato.
- Trilha é append-only para os papéis da aplicação, mas não é inviolável contra o owner/superuser do Supabase. WORM/ancoragem externa independente está fora deste incremento.
- pgTAP: 20/20 assertions executadas em transação rollback-only. A migração e a view temporárias foram revertidas; nada foi aplicado ao banco live.
- CI Quality #128 e #135 passaram integralmente. Quality #135 concluiu TypeScript, ESLint, testes unitários, build, Chromium e E2E. Os arquivos de código, autorização e testes relevantes são idênticos entre o commit executado e o HEAD atual; commits posteriores foram documentais.
- Runbook de provisionamento está em `docs/PRIVACY_ADMIN_ROLE_PROVISIONING.md`. Auth continua desabilitado e nenhum claim foi atribuído.
- Nenhuma categoria foi aprovada, nenhum evento foi criado, nenhuma retenção/exclusão foi executada e `accountDeletionEnabled` permanece `false`.
