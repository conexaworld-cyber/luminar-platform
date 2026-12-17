# ECC Plan — Governança, solicitações de privacidade e retenção

Status: catálogo e workflow no banco criados; primeira interface e intake autenticado implementados, mas bloqueados pelo feature flag global de Auth. Exportação, exclusão e prazos seguem bloqueados por revisão jurídica.
Data: 17/12/2026.

## 1. Descoberta
O projeto já possui identidade/workspaces e um ledger de aceite legal versionado. O ledger atual referencia auth.users com ON DELETE CASCADE; esse comportamento exige decisão jurídica antes de qualquer alteração, pois pode remover evidência de aceite no encerramento da conta.

## 2. Escopo entregue
- Registro interno de categorias de dados, finalidade, área do sistema e evento que inicia a análise de retenção.
- Dez categorias iniciais cobrindo identidade, workspaces, credenciais de marketplace, dados operacionais, ativos gerados, créditos/financeiro, aceite legal, solicitações de privacidade, segurança e analytics.
- Todas as políticas começam pendentes de revisão jurídica, sem prazo numérico e sem descarte automático.
- Tabela de solicitações LGPD: acesso, exportação, correção, exclusão, restrição e oposição.
- Estados de fluxo, verificação de identidade, conclusão e resultado codificado.
- Metadados mínimos, sem campo livre para dados pessoais ou documentos anexados.
- RLS para leitura apenas das próprias solicitações; escrita reservada ao servidor.
- Intake autenticado server-side com confirmação de e-mail e chave administrativa exclusiva no servidor.
- Índice único parcial evita mais de uma solicitação ativa do mesmo tipo por conta; solicitações encerradas podem ser reabertas como novo pedido.
- Identificador do usuário em solicitações usa ON DELETE SET NULL para preservar apenas o registro mínimo do fluxo sem FK direta após exclusão da conta.

## 3. Fora de escopo
- Exportação real, exclusão de conta, execução de correções/restrições/oposição e automações de retenção.
- Jobs de retenção, pg_cron, Storage lifecycle ou apagamento em lote.
- Definição de prazos legais, bases legais definitivas ou legal hold.
- Mudança no ON DELETE CASCADE do ledger de aceite legal.
- Revogação real de tokens de marketplace e remoção de ativos/analytics.

## 4. Regras de domínio e segurança
- Não executar exclusão irreversível por simples solicitação sem verificação de identidade e avaliação de retenções obrigatórias.
- Nunca armazenar tokens, conteúdo de exportação, texto livre de suporte ou evidências sensíveis nesta tabela de workflow.
- Solicitações pertencem a um único usuário; o cliente pode ler apenas as próprias linhas.
- Serviço de backend deverá validar identidade e transições de estado; browser não pode inserir/alterar status.
- O catálogo de retenção não é exposto via Data API a anon/authenticated/service_role.
- Nenhuma política entra em vigor até status approved, prazo, base e responsável serem formalmente aprovados.
- Alterações de status precisam de trilha de auditoria dedicada antes da ativação de operações reais.

## 5. Riscos e decisões pendentes
1. Jurídico deve definir prazos e base de retenção por categoria, incluindo registros financeiros, segurança e aceite.
2. Definir se e como evidências de aceite sobrevivem ao encerramento da conta; revisar FK atual com ON DELETE CASCADE.
3. Definir export format, escopo de dados por hub, anexos e entrega segura.
4. Definir fluxo de identidade, SLA operacional e comunicação de solicitações.
5. Definir retenção de backups, logs de provedores, analytics e objetos em Storage.
6. Definir procedimento de legal hold e segregação de dados preservados.

## 6. Critérios de validação
- [x] Migração aplicada no projeto Supabase novo.
- [x] RLS habilitado nas duas tabelas.
- [x] Catálogo com dez categorias pendentes, sem prazo ou disposição automática.
- [x] Advisors security/performance/health sem findings warning/critical.
- [x] Testes pgTAP rollback-only versionados e executados (17 assertions).
- [ ] CI do commit final.
- [ ] Revisão jurídica e aprovação dos prazos.
- [x] UI do Privacy Center e Server Action de intake criadas; intake permanece desativado enquanto Auth estiver desligado.
- [ ] Testes E2E/CI do commit final.

Nenhum agente ECC externo foi executado; plano, decisões e critérios estão registrados para revisão rastreável.
