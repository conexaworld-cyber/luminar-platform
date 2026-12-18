# Baseline oficial da Luminar — auditoria de 18/12/2026

**Status:** baseline oficial adotado pelo projeto.  
**Repositório:** conexaworld-cyber/luminar-platform  
**Branch de referência:** main  
**Commit auditado:** ee25ccf508af3a6856d9296998401179b49715d8

Este documento consolida o estado conhecido do produto e estabelece a regra de preservação do que já foi concluído. Deve ser atualizado após entregas relevantes, sem classificar uma funcionalidade como pronta apenas porque existem telas ou código.

## 1. Regra permanente de preservação

**Não modificar, refatorar, substituir ou reabrir funcionalidades já concluídas e validadas, salvo quando houver necessidade técnica, de segurança, conformidade, integridade ou correção de defeito comprovada.**

Antes de qualquer alteração em área concluída:
1. Identificar o defeito, risco ou requisito que torna a alteração necessária.
2. Demonstrar por que não é possível resolver o problema isoladamente.
3. Definir o menor escopo de mudança possível.
4. Preservar contratos, comportamento e interfaces existentes sempre que possível.
5. Criar ou atualizar testes de regressão.
6. Executar os gates relevantes antes de considerar a mudança concluída.

Melhorias cosméticas, preferências pessoais ou refatorações sem benefício demonstrável não justificam reabrir trabalho concluído.

Cada tarefa nova deve declarar objetivo, escopo permitido, áreas protegidas, dependências, critérios de aceite, testes exigidos e riscos/plano de reversão quando aplicável.

## 2. Objetivos do produto

A Luminar é uma plataforma multimarketplace com dois ambientes independentes:
- **Seller:** ferramentas para vendedores, catálogo, anúncios, operações e inteligência comercial.
- **Afiliado:** descoberta de oportunidades, campanhas, links e desempenho.

Princípios:
- uma identidade com workspaces e papéis;
- assinatura, entitlement e carteira de créditos independentes por hub;
- experiência simples e progressiva: muita capacidade por trás, pouca complexidade na frente;
- integrações por APIs oficiais e capacidades verificadas;
- nenhum dado, resultado ou métrica fictícia;
- autorização e operações privilegiadas no servidor;
- créditos, reservas e liquidações transacionais e auditáveis.

Stack de referência: Next.js, React, TypeScript, Tailwind/CSS Modules, Supabase/PostgreSQL, Supabase Queues/workers, n8n, Cloudflare, Sentry, PostHog, Vitest e Playwright. Rust somente se justificado.

Também estão no escopo futuro geração de imagens e vídeos. Requisitos definidos para vídeo: duração exata de 10 segundos, proporção 9:16, modelos econômicos como padrão e modelos mais caros opcionais com custo refletido nos créditos.

## 3. Entregas existentes no repositório

### Fundação e experiência
- Aplicação Next.js/React/TypeScript e Tailwind.
- Design system e documentação arquitetural.
- Home e shell compartilhado para Seller e Afiliado.
- Navegação contextual e responsiva.
- Estados vazios e de indisponibilidade sem dados demonstrativos.

### Identidade e governança
- Modelo de profiles, workspaces e memberships.
- Fluxos server-side de Auth/PKCE e provisionamento, protegidos por flags.
- Registro versionado de documentos e aceites legais.
- Privacy Center, solicitações de privacidade e trilha administrativa.
- Políticas e inventário de retenção.

### Seller
- Página de catálogo com busca, filtros e estados vazios.
- Modelo canônico de produtos, anúncios, conexões e eventos de sincronização.
- Contratos e operações server-side de catálogo no repositório.
- Migrations e testes para isolamento e integridade.

### Afiliado / Shopee
- Página Garimpo Shopee e formulário de busca.
- Cliente GraphQL server-side com assinatura da requisição.
- Validação de entrada, URLs e resposta.
- Server Action com autorização por workspace e fluxo de créditos.
- Credenciais Shopee cadastradas como variáveis sensíveis na Vercel; validade e chamada real ainda não certificadas.

### Créditos
- Entitlements por hub.
- Carteiras, reservas e ledger append-only.
- Preços por ação definidos no servidor.
- Reserva, captura, liberação e idempotência.
- Rate limit atômico e fail-closed sem política ativa.
- Carteiras Seller e Afiliado em modo somente leitura.

## 4. Validação automatizada

No commit de referência:
- Quality CI passou: TypeScript, ESLint, testes unitários, build de produção e E2E.
- Database CI passou no commit 90bd762: stack local isolada, rebuild integral pelas migrations versionadas e pgTAP.
- O incremento de carteira no commit ee25ccf não adicionou migrations; Quality foi executado novamente no commit atual.

Referências:
- Quality: https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50195479603
- Database: https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50195061028

A aprovação local/CI não equivale a implantação no Supabase hospedado nem a teste real de integração com provedores externos.

## 5. Estado dos ambientes no momento da auditoria

### Supabase hospedado
- Projeto luminar-platform, região sa-east-1, PostgreSQL 17, estado ACTIVE_HEALTHY.
- 13 migrations aplicadas.
- Tabelas remotas identificadas: profiles, workspaces, workspace_members, legal_document_versions, user_legal_acceptances, privacy_requests, data_retention_policy_registry e privacy_request_events.
- Migrations posteriores existentes no repositório — incluindo catálogo Seller, créditos e rate limit — ainda não aplicadas remotamente.
- Não há evidência de provisionamento de usuários, memberships ou aceites reais.
- Auditoria identificou dois avisos informativos de RLS sem policies em tabelas administrativas e três índices sem uso registrado. A intenção e a necessidade devem ser revisadas antes de qualquer mudança.

### Vercel
- Projeto luminar-platform-app conectado ao GitHub, branch de produção main.
- Variáveis SHOPEE_AFFILIATE_APP_ID e SHOPEE_AFFILIATE_APP_SECRET cadastradas como secrets em Development, Preview e Production; valores não foram inspecionados.
- Configuração necessária para ativação do Supabase Auth não foi confirmada na consulta de variáveis.
- Deployment com destino Production e estado READY foi detectado no commit de referência. Isso não prova que a aplicação esteja publicamente liberada; proteção SSO e estado live devem ser considerados na análise.
- Nenhum novo deploy deve ser iniciado sem autorização expressa.

### Ativação
- Auth permanece bloqueado pelas flags de segurança e pré-requisitos legais/configuração.
- Documentos legais existentes são minutas e exigem revisão/aprovação antes da publicação.
- Nenhuma busca real Shopee foi comprovada.
- Não há planos, preços, saldos iniciais ou políticas de rate limit ativos comprovados.

## 6. Pendências por prioridade

### P0 — Governança e ambiente
- Atualizar a documentação de status, que contém registros históricos desatualizados.
- Revisar os dois avisos de RLS e documentar a justificativa/controle esperado.
- Definir e configurar ambiente Supabase de desenvolvimento isolado para validação de migrations remotas.
- Completar configuração Supabase/Vercel, redirects, SMTP e segredos server-side, sem expor valores.
- Obter revisão jurídica e publicar versões finais dos documentos antes de habilitar Auth.
- Estabelecer processo controlado de migrations e impedir deploy automático de produção não autorizado.

### P1 — Backend e operação Seller
- Aplicar e validar migrations do catálogo apenas em ambiente isolado.
- Confirmar autorização, RLS e CRUD server-side nesse ambiente.
- Desenvolver conectores oficiais individualmente, com testes de contrato e OAuth seguro.
- Implementar importação, sincronização e gestão de anúncios.

### P2 — Comercial e créditos
- Definir planos e créditos por hub.
- Definir preço por ação e políticas de rate limit.
- Implementar concessões/ajustes administrativos auditáveis.
- Implementar cobrança, webhooks e idempotência.
- Implementar reconciliação de reservas pendentes.

### P3 — Afiliado / Shopee
- Confirmar schema e capacidades no portal oficial autenticado.
- Validar credenciais e realizar teste controlado da API.
- Confirmar sinais disponíveis, período, comissão e dados de vendas.
- Definir critérios de ranking sem inventar dados de concorrência.
- Liberar somente com entitlement, preço e rate limit ativos e testes aprovados.

### P4 — IA e operação
- Geração de imagens e vídeos, biblioteca e histórico.
- Filas, workers, retries e armazenamento.
- Sentry, PostHog, Cloudflare e n8n.
- Expansão para outros marketplaces conforme capacidade oficial.

## 7. Próximo caminho recomendado

O próximo trabalho deve ser **P0 — governança e ambiente**, começando por:
1. corrigir a documentação de status para refletir a situação atual, sem alterar funcionalidades;
2. revisar os avisos de RLS e registrar a decisão técnica;
3. planejar um ambiente Supabase isolado de desenvolvimento e um procedimento de migrations;
4. auditar as configurações necessárias para Auth, sem ativá-lo até aprovação jurídica e operacional.

Não iniciar agora CRUD adicional, novos conectores, cobrança, ativação de créditos, migrations no Supabase hospedado ou publicação de produção.

## 8. Critério de conclusão por tarefa

Uma tarefa só pode ser marcada como concluída quando o escopo estiver implementado, testes correspondentes aprovados, ausência de regressão demonstrada, documentação atualizada, ambiente de destino identificado e ações remotas/publicação autorizadas quando necessárias.

**Este baseline é a referência oficial até que uma nova auditoria versionada o substitua.**
