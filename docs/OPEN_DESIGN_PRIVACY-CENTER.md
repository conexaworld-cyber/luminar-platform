# Open Design — Privacy Center e ciclo de vida dos dados

Status: Privacy Center, intake autenticado e exportação self-service inicial implementados; Auth global permanece desligado. Exclusão e operações de alteração seguem bloqueadas.
Data: 17/12/2026.

## Objetivo
Dar transparência sobre solicitações e permitir que a pessoa obtenha uma cópia dos dados atualmente persistidos, sem prometer operações que dependam de análise jurídica ou integrações ainda inexistentes.

## Arquitetura de informação
Área de conta > Privacidade e dados:
1. **Seus dados** — explicação clara das categorias tratadas e finalidades.
2. **Solicitações** — histórico e status de acesso, exportação, correção, exclusão, restrição e oposição.
3. **Baixar meus dados** — download direto de JSON versionado, sem arquivo persistente.
4. **Excluir minha conta** — ação futura com confirmação explícita e resumo de retenções legais.
5. **Documentos e preferências** — versões de termos e aviso de privacidade.

## Fluxo de exportação implementado
- Ação visível somente para sessão autenticada.
- Endpoint exige Auth habilitado, usuário validado, e-mail confirmado e login realizado nos últimos 15 minutos.
- Consultas usam a sessão do titular e RLS; não usam service_role para coletar dados.
- O arquivo contém perfil, workspaces criados pelo titular, suas próprias memberships, aceites legais e solicitações de privacidade.
- Metadados de documentos legais são incluídos, mas o texto integral dos documentos não é duplicado no pacote.
- Nunca incluir linhas de outros membros, segredos, tokens, senhas ou dados de autenticação sensíveis.
- Limite de 1.000 linhas por coleção, com aviso de coleções truncadas.
- O arquivo é transmitido diretamente e marcado private, no-store; nenhum link ou objeto de exportação fica armazenado.
- Com Auth desligado, o endpoint responde indisponível e a página permanece em prévia.

## Fluxo de solicitações
Seleção de tipo, validação server-side, usuário autenticado e e-mail confirmado, protocolo criado por credencial server-only e histórico das 20 solicitações mais recentes sob RLS. A central não coleta texto livre nem documentos nesta etapa.

## UX e acessibilidade
- Interface clean, uma coluna no mobile, linguagem simples.
- Ações destrutivas com confirmação específica e sem checkbox pré-marcada.
- Não exibir prazos não aprovados.
- Status textual e navegação por teclado/leitores de tela.
- Download deve indicar que representa apenas fontes já implementadas, não sistemas externos.

## Critérios de aceite
- [x] Usuário consulta apenas solicitações próprias (RLS).
- [x] Exportação inclui apenas coleções account-scoped e metadados explicativos.
- [x] Exportação exige login recente e e-mail confirmado.
- [x] Não persiste arquivo nem URL pública/compartilhável.
- [ ] Teste integrado com Auth real e revisão independente de segurança.
- [ ] Exportar futuros domínios à medida que forem implementados.
- [ ] Exclusão com análise de retenção e legal hold.
- [ ] Trilha de auditoria completa para operações administrativas.
