# Checklist de publicação legal e catálogo — acesso público inicial

Data: 22/12/2026. Estado: minuta, sem autorização de publicação dos textos; não executar migração nem ativar flags. O escopo é ingresso público normal, sem convites, marketing restrito fora do sistema, consulta de catálogo e briefing gratuitos.

## Evidências e decisões
- PR #24 publicada, base `6aae565b3f41b80b395067d222b75016307c359c`; [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51168207131) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51168207064) verdes. PR #25 (briefing editorial) aberta, Quality [51184902787](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51184902787) aprovado, sem merge.
- Fundador confirmou nesta sessão os canais de atendimento e que sua autorização Shopee cobre a exibição de catálogo a terceiros cadastrados. Registrar essa atestação como declaração do responsável, não como revisão independente do contrato; manter evidência do escopo/autorização/quotas em registro privado. Não publicar dados de contato pessoais no Git.
- Ainda faltam identificação legal do responsável, critérios/prazos de retenção, mapa de fornecedores/transferências, responsabilidade do atendimento, validação dos termos exatos e quota oficial; não inventar valores nem reutilizar a versão do antigo piloto.
- Referências normativas para revisão: [LGPD Lei 13.709/2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), [Resolução ANPD 19/2024](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024), [Marco Civil Lei 12.965/2014](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm), [Termos públicos do Programa de Afiliados Shopee](https://help.shopee.com.br/portal/10/article/124094-Programa-de-Afiliados-Shopee-Termos-e-Condi%C3%A7%C3%B5es). Os termos públicos não evidenciam a quota ou o escopo contratual do App específico.

## Antes da publicação dos documentos
- [ ] Identificar controlador e canal público de privacidade, confirmar elegibilidade etária, oferta e atendimento.
- [ ] Revisar base legal por finalidade e inventário efetivo de cookies, eventos, logs e 10 categorias de retenção. Definir prazos/critério de descarte e backups, inclusive se o Marco Civil art. 15 se aplicar.
- [ ] Confirmar contratos e fluxos dos provedores, inclusive transferências internacionais e salvaguardas. Não ativar telemetria opcional, publicidade ou geração paga neste escopo.
- [ ] Definir responsável pelo atendimento externo e central /privacy; validar acesso, exportação, correção e pedido de exclusão sem apagar dados automaticamente.
- [ ] Completar as duas minutas, remover marcações, obter revisão jurídica e aprovação do texto exato, registrar evidência e preservar hash SHA-256 UTF-8. Não mover minutas existentes para published; registrar novas versões exatas de termos e privacidade com paths /legal/terms e /legal/privacy e data de publicação; manter histórico imutável. Executar procedimento de publicação somente após autorização.
- [ ] Conferir o projeto dedicado de produção, sem copiar dados/segredos do projeto compartilhado. Verificar SMTP, confirmação de e-mail, callback, env secret server-only (sem revelar valores), hash de ambos os documentos e RLS. Manter Auth/legal fechados até essas provas.
- [ ] Após liberação autorizada, testar duas contas normais independentes com consentimento/ciência dos próprios titulares, confirmação, login, recuperação e revogação. Nenhum convite.

## Antes da consulta oficial por terceiros
- [ ] Registrar escopo autorizado declarado pelo fundador, limites oficiais por App e regras de uso, cache e exposição. Dimensionar política server-owned com base na quota confirmada e carga; não copiar valores unitários de CI.
- [ ] Configurar política ativa `affiliate.shopee.garimpo.public_search` somente após aprovação; ativar `LUMINAR_AFFILIATE_SEARCH_RELEASED` e `LUMINAR_AFFILIATE_PUBLIC_CATALOG_RELEASED` só quando Auth/legal estiverem prontos, com autorização explícita.
- [ ] Validar duas contas independentes, URL pública sem atribuição, paginação, escopo e erros. Não habilitar parceiro, atribuição individual, favoritos ainda não instalados ou chamadas de mídia pagas.
- [ ] Rollback operacional aprovado: desligar flags de catálogo e política se necessário; se Auth/documentos falharem, desligar Auth/legal e preservar documentos, aceites e dados existentes; não sobrescrever registros para ocultar falhas.

## Estado técnico
Documentos em Markdown sob docs/legal, não usados como artefatos de publicação nem páginas vigentes. Nenhum código, migration, env, conta ou tabela foi modificado. Nenhuma ativação, cobrança ou deploy de produção.
