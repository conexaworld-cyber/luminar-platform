# Open Design — Privacy Center e ciclo de vida dos dados

Status: primeira interface implementada em /privacy; intake server-side implementado, condicionado ao Auth global. Exportação e exclusão ainda não executam ações.
Data: 17/12/2026.

## Objetivo
Dar transparência sobre solicitações de privacidade e preparar a gestão de ciclo de vida sem prometer exclusões que dependam de análise jurídica ou de integrações ainda inexistentes.

## Arquitetura de informação implementada e planejada
Área de conta > Privacidade e dados:
1. **Seus dados** — explicação clara das categorias tratadas e finalidades.
2. **Solicitações** — histórico e status de acesso, exportação, correção, exclusão, restrição e oposição.
3. **Exportar meus dados** — ação futura, com verificação reforçada e link temporário de entrega.
4. **Excluir minha conta** — ação futura com confirmação explícita, resumo do que será apagado e do que poderá ser preservado por obrigação legal.
5. **Documentos e preferências** — versões de termos e aviso de privacidade; consentimentos opcionais separados quando aplicáveis.

## Fluxo de solicitação

Implementado nesta etapa: seleção do tipo de solicitação, validação server-side, verificação de usuário autenticado e e-mail confirmado, criação do protocolo por credencial server-only e histórico das últimas 20 solicitações sob RLS. O backend reaproveita o protocolo quando já existe pedido ativo do mesmo tipo e o índice parcial protege contra submissões concorrentes. Com Auth desligado, a página apresenta somente a prévia e não envia dados.
- Criar solicitação autenticada.
- Verificar identidade antes de fornecer/exportar/alterar dados.
- Exibir status simples: Recebida, Verificando identidade, Em análise, Aguardando análise legal, Concluída ou Não atendida.
- Conclusão inclui resultado resumido, sem expor notas internas ou dados de terceiros.
- Em exclusão, separar remoção de credenciais, ativos, dados operacionais, analytics e dados sujeitos a retenção legal.

## Estados e feedback
- Estado vazio: explicar direitos e como iniciar uma solicitação.
- Solicitação enviada: protocolo e data; sem prometer prazo antes da definição jurídica.
- Verificação pendente: orientar o usuário a confirmar a identidade por fluxo seguro.
- Aguardando análise legal: informar que parte dos dados pode precisar ser preservada, sem divulgar detalhes internos.
- Concluída parcialmente: distinguir dados removidos de registros preservados.
- Falha: permitir nova tentativa sem duplicar solicitações silenciosamente.

## UX e acessibilidade
- Interface clean, uma coluna no mobile, linguagem simples.
- Ações destrutivas com confirmação específica e sem checkbox pré-marcada.
- Nunca colocar exportação, exclusão ou alteração de consentimento como ações secundárias ambíguas.
- Status textual acompanhado por ícone/semântica, não apenas cor.
- Histórico acessível por teclado e leitores de tela.
- Não exibir prazos que não estejam formalmente aprovados.

## Critérios de aceite futuros
- [x] Usuário consegue consultar apenas solicitações próprias (RLS).
- [ ] Identidade verificada antes de exportar ou excluir.
- [ ] Exportação contém apenas dados do titular e metadados explicativos.
- [ ] Exclusão mostra prévia de categorias e retenções aplicáveis.
- [ ] Legal hold impede somente os itens afetados, não bloqueia toda a conta sem justificativa.
- [x] Logs de execução não incluem tokens, conteúdo exportado ou PII desnecessária; intake não registra texto livre.\n- [ ] Toda ação tem trilha de auditoria completa (ainda pendente).
- [ ] Toda ação tem idempotência e trilha de auditoria.
