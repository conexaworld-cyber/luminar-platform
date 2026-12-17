# Open Design — Privacy Center e ciclo de vida dos dados

Status: Privacy Center, intake autenticado, exportação self-service e prévia de impacto de exclusão implementados; Auth global permanece desligado. Exclusão e operações de alteração seguem bloqueadas.
Data: 17/12/2026.

## Objetivo
Dar transparência sobre solicitações e permitir que a pessoa obtenha uma cópia dos dados atualmente persistidos, explicando o que precisa ser avaliado antes de qualquer exclusão.

## Arquitetura de informação
Área de conta > Privacidade e dados:
1. **Seus dados** — categorias atualmente persistidas e finalidades.
2. **Solicitações** — histórico e status de acesso, exportação, correção, exclusão, restrição e oposição.
3. **Baixar meus dados** — download direto de JSON versionado, sem arquivo persistente.
4. **Antes de solicitar exclusão** — categorias de dados ativas no schema, pontos pendentes de retenção e aviso de que protocolo não exclui a conta.
5. **Excluir minha conta** — execução futura somente após revisão jurídica, verificação reforçada e trilha de auditoria.
6. **Documentos e preferências** — versões de termos e aviso de privacidade.

## Prévia de impacto da exclusão
A interface lista quatro grupos refletindo o schema atual:
- Conta e perfil: identidade da conta, nome e preferência do hub inicial.
- Workspaces e vínculos: workspaces criados e registros de membership do titular.
- Registros legais: referências a versões de documentos e ações de aceite.
- Solicitações de privacidade: protocolos, categorias, status e datas.

O registro de retenção tem dez categorias, todas aguardando revisão jurídica e sem prazo aprovado. A interface deixa explícito que algumas categorias representam integrações futuras, não armazenamento ativo. Nenhum prazo é inferido.

A seleção de exclusão no formulário apenas registra um protocolo. Não encerra conta, não revoga sessões, não apaga evidências e não inicia jobs.

## Fluxo de exportação implementado
- Ação visível somente para sessão autenticada.
- Endpoint exige Auth habilitado, usuário validado, e-mail confirmado e login realizado nos últimos 15 minutos.
- Consultas usam a sessão do titular e RLS; não usam service_role para coletar dados.
- O arquivo contém perfil, workspaces criados pelo titular, suas próprias memberships, aceites legais e solicitações de privacidade.
- Nunca inclui linhas de outros membros, segredos, tokens, senhas ou dados de autenticação sensíveis.
- Limite de 1.000 linhas por coleção, com aviso de coleções truncadas.
- O arquivo é transmitido diretamente e marcado private, no-store; nenhum link ou objeto de exportação fica armazenado.
- Com Auth desligado, o endpoint responde indisponível e a página permanece em prévia.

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
- [x] Prévia de exclusão reflete schema real e ausência de prazos jurídicos aprovados.
- [x] Nenhuma operação destrutiva ocorre ao registrar um pedido.
- [ ] Teste integrado com Auth real e revisão independente de segurança.
- [ ] Exportar futuros domínios à medida que forem implementados.
- [ ] Exclusão com análise de retenção e legal hold.
- [ ] Trilha de auditoria completa para operações administrativas.
