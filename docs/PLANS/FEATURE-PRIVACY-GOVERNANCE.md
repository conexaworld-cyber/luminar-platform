# ECC Plan — Governança, solicitações de privacidade e retenção

Status: catálogo, workflow, Privacy Center e primeira exportação self-service implementados; recursos reais continuam condicionados ao Auth global. Exclusão, correção operacional e prazos seguem bloqueados por revisão jurídica.
Data: 17/12/2026.

## 1. Descoberta
O projeto possui identidade/workspaces e um ledger de aceite legal versionado. O ledger atual referencia auth.users com ON DELETE CASCADE; esse comportamento exige decisão jurídica antes de qualquer alteração, pois pode remover evidência de aceite no encerramento da conta.

## 2. Escopo entregue
- Registro interno de categorias de dados, finalidade, área do sistema e evento que inicia a análise de retenção.
- Dez categorias iniciais cobrindo identidade, workspaces, credenciais de marketplace, dados operacionais, ativos gerados, créditos/financeiro, aceite legal, solicitações de privacidade, segurança e analytics.
- Todas as políticas começam pendentes de revisão jurídica, sem prazo numérico e sem descarte automático.
- Tabela de solicitações LGPD: acesso, exportação, correção, exclusão, restrição e oposição.
- Estados de fluxo, verificação de identidade, conclusão e resultado codificado.
- Metadados mínimos, sem campo livre para dados pessoais ou documentos anexados.
- RLS para leitura apenas das próprias solicitações; escrita reservada ao servidor.
- Intake autenticado server-side com confirmação de e-mail e chave administrativa exclusiva no servidor.
- Índice único parcial evita mais de uma solicitação ativa do mesmo tipo por conta.
- Identificador do usuário em solicitações usa ON DELETE SET NULL para preservar o registro mínimo do fluxo.

## 3. Exportação self-service implementada
- Endpoint GET /api/privacy/export, sem persistência de arquivo ou URL compartilhável.
- Feature flag de Auth obrigatória; sessão autenticada, e-mail confirmado e login recente (janela de 15 minutos).
- Consultas feitas com a sessão do titular e sujeitas às políticas RLS; sem uso de service_role para ler o conteúdo exportado.
- Inclui somente identidade básica, perfil, workspaces criados pelo titular, suas próprias memberships, aceite legal e solicitações de privacidade.
- Workspaces/memberships são limitados por created_by = auth.uid() e user_id = auth.uid() respectivamente; não inclui dados de outros membros.
- JSON versionado, no-store, attachment, limite de 1.000 registros por coleção e aviso explícito de truncamento.
- Não inclui senhas, tokens, segredos, corpos de documentos legais, credenciais de marketplace, finanças, mídia, analytics ou domínios que ainda não possuem tabelas implementadas.
- A cópia é gerada em memória e enviada diretamente ao titular; não há bucket, URL assinada ou artefato persistente.

## 4. Fora de escopo
- Exclusão de conta, execução de correções/restrições/oposição e automações de retenção.
- Jobs de retenção, pg_cron, Storage lifecycle ou apagamento em lote.
- Definição de prazos legais, bases legais definitivas ou legal hold.
- Mudança no ON DELETE CASCADE do ledger de aceite legal.
- Revogação real de tokens de marketplace e remoção de ativos/analytics.
- Inventário futuro de tabelas de billing, carteira, créditos, assinaturas, marketplace e ativos.

## 5. Regras de domínio e segurança
- Não executar exclusão irreversível por simples solicitação sem verificação de identidade e avaliação de retenções obrigatórias.
- Nunca armazenar tokens, conteúdo de exportação, texto livre de suporte ou evidências sensíveis na tabela de workflow.
- Solicitações pertencem a um único usuário; o cliente pode ler apenas as próprias linhas.
- O browser não pode inserir/alterar status de solicitação.
- O catálogo de retenção não é exposto via Data API a anon/authenticated/service_role.
- Nenhuma política entra em vigor até status approved, prazo, base e responsável serem formalmente aprovados.
- Alterações de status precisam de trilha de auditoria dedicada antes da ativação de operações reais.

## 6. Riscos e decisões pendentes
1. Jurídico deve definir prazos e base de retenção por categoria.
2. Definir se e como evidências de aceite sobrevivem ao encerramento da conta.
3. Ampliar exportação quando novos domínios persistidos forem implementados.
4. Definir canal seguro de suporte, SLA e verificação reforçada para pedidos operacionais.
5. Definir retenção de backups, logs de provedores, analytics e objetos em Storage.
6. Definir procedimento de legal hold e segregação de dados preservados.

## 7. Critérios de validação
- [x] Schema e RLS de identidade, aceite legal e privacidade aplicados.
- [x] Testes pgTAP rollback-only de governança executados.
- [x] Exportação JSON account-scoped implementada; testes unitários e E2E adicionados.
- [ ] CI do commit final.
- [ ] Revisão jurídica e aprovação dos prazos.
- [ ] Auth, SMTP, redirects e segredos de produção configurados e validados.
- [ ] Testes integrados com contas reais isoladas e revisão de segurança independente.

Nenhum agente ECC externo foi executado; plano, decisões e critérios estão registrados para revisão rastreável.
