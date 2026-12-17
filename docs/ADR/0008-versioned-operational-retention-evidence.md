# ADR-0008 — Registro versionado de comprovações operacionais de retenção

- **Status:** Proposto no branch; não aplicado ao Supabase live.
- **Data:** 2026-12-16
- **Escopo:** Governança interna de retenção e prontidão para futura revisão da barreira de exclusão.

## Contexto

O relatório de prontidão exige cinco comprovações operacionais por cada uma das dez categorias de retenção: implementação, reconciliação do inventário, testes de ciclo de vida, responsável formal e monitoramento. Um booleano calculado no código não demonstra quem afirmou o controle, qual artefato foi examinado ou quem aprovou a comprovação.

As decisões jurídicas versionadas permanecem em uma trilha própria. Um operador não pode transformar uma atestação técnica em aprovação jurídica, e a aprovação jurídica não prova que a implementação operacional existe.

## Decisão

Propor uma tabela append-only `data_retention_operational_evidence_events` que registra eventos `submitted`, `validated` e `rejected`. Cada submissão é uma revisão sequencial por categoria/controle e guarda ator, responsável, referência documental controlada, SHA-256 do artefato, validade e timestamp gerado no banco.

- `privacy_operator` envia e assume responsabilidade pela comprovação.
- `privacy_evidence_reviewer` independente valida ou rejeita a submissão exata.
- `privacy_legal_reviewer` continua separado e mantém a competência de revisar políticas jurídicas.
- As funções são claims em `app_metadata` administrado no servidor; `user_metadata` não concede privilégios.
- O revisor não pode validar a própria submissão. Apenas a revisão mais recente pode ser decidida, uma submissão recebe no máximo uma decisão e não se inicia outra revisão enquanto a anterior aguarda decisão.
- Nova submissão supera imediatamente o estado anterior; até nova validação, o controle fica pendente.
- Referências devem ser identificadores internos controlados, nunca URLs. O documento permanece no repositório corporativo autorizado; a plataforma conserva referência e hash, não o conteúdo do artefato.

A tabela usa RLS e grants server-only: `service_role` recebe apenas SELECT/INSERT, sem UPDATE/DELETE/TRUNCATE; anon e authenticated não recebem acesso. Triggers impedem mutações pela aplicação e validam a máquina de estados. O ator e o responsável são registrados como UUIDs de auditoria sem FK para `auth.users`, evitando exclusão em cascata do histórico. A view de estado atual usa `security_invoker = true` e só é consultável pelo backend.

**Limite de imutabilidade:** esta é uma trilha append-only protegida contra os papéis e caminhos normais da aplicação. Um administrador com privilégios de proprietário/superusuário do projeto ainda pode alterar schema, desabilitar triggers ou modificar a tabela. O desenho atual não oferece WORM externo, assinatura independente nem ancoragem criptográfica fora do mesmo domínio administrativo. Por isso, o sistema não declara o ledger inviolável contra o próprio operador da infraestrutura; uma exigência forense mais forte requer exportação/ancoragem em armazenamento ou auditoria independente.

O console interno apresenta estado atual e últimos eventos, com os identificadores de atores abreviados. A lista visual é limitada aos 500 eventos recentes, mantendo a contagem total e o ledger completo no banco.

## Regra de prontidão

Somente a última submissão com status `validated` e prazo futuro alimenta os cinco controles do relatório. Ausente, pendente, rejeitada, expirada ou indisponível permanece falso. Contagem de registros de arquivo não é tratada como prova de integridade de arquivo. O relatório continua sem poder autorizar exclusão de conta.

## Consequências

**Benefícios:** proveniência audível, separação de funções, revisão independente, histórico não sobrescrevível pela aplicação, validade temporal e cálculo de prontidão baseado em eventos verificados.

**Custos:** exige provisionar claims distintos no Auth, manter um repositório de evidências, designar responsáveis e revisores, e acompanhar validade/renovação. A plataforma não faz upload dos artefatos e não verifica semanticamente o conteúdo referenciado; o hash permite comparar integridade, mas o revisor deve examinar o artefato fora da plataforma.

## Limites de ativação

A migração `20261217020000_create_retention_operational_evidence_registry.sql` está somente no branch. Nenhuma função/claim foi atribuída e nenhum evento foi semeado. Auth segue desabilitado.

Este ADR não aprova prazos ou bases legais, não implementa execução automática de retenção, não arquiva aceites, não executa pedidos de titulares e não libera a barreira global de exclusão. A revisão jurídica das dez categorias, a reconciliação individual do arquivo de aceites, a revisão independente de segurança e uma migração separada de liberação continuam obrigatórias.
