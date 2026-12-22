# Pacote de revisão jurídica — Luminar

### 2026-12-21 — Piloto fechado autorizado: versões legais e Auth

- Responsável autorizou a ativação restrita; a versão privada v6 serviu de base para textos limitados ao piloto gratuito, individual, adulto, sem contratação ou geração comercial. Foram registradas duas novas versões `2026.12-pilot.1` no Supabase compartilhado conexa.IA (sem sobrescrever drafts ou aceitar em nome de usuário): Terms SHA-256 `c09c6c1df4cea1dd4307b19018cadf30f0d19fdf3b36fc899e2d434b0dc77d5f`; Privacy SHA-256 `a330f64f8e89f45b99d78edd6ffe9f0bfd2aca7e73da9edc55f4ca08d0ca94e3`. Verificação SQL: quatro hashes válidos, apenas duas versões correntes visíveis a anon. A aprovação do responsável vale apenas para piloto; não houve parecer jurídico, conferência documental externa ou aprovação comercial. A revisão de retenção, transferências/fornecedores e lançamento público permanece pendente. Não duplicar dados pessoais do controlador ou convite no Git.
- Configuração confirmada: Supabase Auth Email e Confirm email ligados, redirect do preview permitido, Site URL compartilhado preservado. Tentativas de salvar template condicional de confirmação não persistiram; modelo original mantido, sem alteração de SMTP, recuperação ou conta antiga. O callback PKCE com prova legal assinada continua obrigatório; fallback direto não oferece intersticial scanner-safe e precisa de teste humano.
- Vercel: URL/ chave publicável do Supabase compartilhado e Site URL estável confirmados/regravados exclusivamente na branch. `LUMINAR_AUTH_ENABLED=true` e `LUMINAR_LEGAL_CONSENT_READY=true` configuradas **somente na branch** integration/shopee-workspaces, com e-mail convidado server-only. Flags genéricas e de produção/desenvolvimento continuam false. Novo deploy necessário para incorporar env; confirmar READY, página legal e formulário real antes de convidar o usuário a cadastrar-se; não criar conta ou gravar aceite sem ação do titular.
- Código de restrição `b8c8cabb2815fcdafc0d395f255c8e89ed346b46`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50783804560) e [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50783804479) aprovados; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50783804509) falhou na etapa de mídia/concurrency/queue; não declarar suite verde. Sem merge, migração de schema, nova credencial Shopee, ativação comercial ou cobrança.

**Status: preparado para revisão profissional; não aprovado e não publicável.**  
**Data de preparação:** 19 de dezembro de 2026  
**Escopo:** Termos de Uso, Política de Privacidade, cadastro, consentimento, retenção, créditos e integrações com marketplaces.

Este pacote organiza os pontos que precisam ser decididos e aprovados por assessoria jurídica brasileira. Não substitui parecer jurídico. Nenhuma informação societária, base legal, prazo de retenção, preço, garantia ou responsabilidade deve ser presumida.

## Revisão técnica da PR #23 em 20/12/2026

[Proposta de redação dos dois documentos](REVISAO_PREVIEW.md). As versões 1 seguem em rascunho no projeto compartilhado. A consulta interna autenticada da Shopee retornou um produto. Não houve liberação comercial. O responsável substituiu a identificação anterior. A v5 privada registra o endereço comercial e a confirmação do WhatsApp para suporte e privacidade e do perfil para Instagram e TikTok. O titular aprovou o endereço comercial completo com o CNPJ atual. Conferir o endereço cadastral separadamente pelo CCMEI. Revisar documentos e comunicação aos usuários se houver mudança de controlador.

### E-mails de teste

O Supabase hospedado usa diretamente `{{ .ConfirmationURL }}` nos dois modelos. Os modelos locais usam `SiteURL`, que no projeto compartilhado apontava para localhost. Não substituir o endereço global. As propostas de [cadastro](preview/auth-confirmation.html) e [recuperação](preview/auth-recovery.html) usam o [RedirectTo do Supabase](https://supabase.com/docs/guides/auth/auth-email-templates) para distinguir o callback do preview. O destino da Luminar é fixo. A comparação de prefixo depende da ordem e codificação geradas por `getAuthCallbackUrl`. Qualquer mudança requer nova validação.

1. Antes de aplicar, conferir os modelos ativos e guardar a versão anterior para reversão. Conferir o fluxo das contas antigas com dados sintéticos. O [teste automatizado](../../supabase/ci/preview_email_test.go) passou em [10 cenários com html/template](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50646444206), inclusive o escape da URL aninhada. Conferir a renderização e entrega no provedor após aprovação. A suíte local de navegador usa os modelos locais separados.
2. Verificar se o preview protegido está acessível ao testador e manter os critérios da seção 7. Após aprovação, usar apenas o destinatário autorizado. Conferir entrega SMTP, abertura sem consumo pelo primeiro GET, confirmação explícita, retorno no navegador original, dois registros de aceite e login.
3. Recuperar senha, verificar login com a nova senha e rejeição do link reutilizado. Não salvar tokens, links completos ou dados pessoais em logs. Reverter os modelos se o comportamento anterior mudar.

## 1. Histórico de 19/12/2026

- O banco de produção contém duas versões legais, ambas `2026.12-draft.1`, com status `draft` e `is_current=false`.
- Não existe versão publicada/atual dos Termos ou da Política de Privacidade.
- O ledger de aceite está vazio.
- O cadastro e as rotas de autenticação são condicionados por `LUMINAR_AUTH_ENABLED` e `LUMINAR_LEGAL_CONSENT_READY`, que permanecem desligadas.
- A interface distingue aceite dos Termos de ciência da Política de Privacidade; a ciência não é tratada como consentimento genérico.
- O sistema tem registros de workspace, catálogo, reservas/ledger de créditos e credenciais de marketplaces em Supabase Vault. Ainda não há conexões reais com marketplace.
- O domínio de envio `mail.shiqi.com.br` foi verificado no Resend e há mensagens de recuperação entregues. Isso não substitui a revisão do texto legal ou a validação humana do fluxo de recuperação.

## 2. Informações que o controlador precisa fornecer

Preencher e validar com documentos societários:

| Campo | Informação necessária | Estado |
|---|---|---|
| Controlador | Razão social e nome fantasia | Pendente |
| Identificação | CNPJ e endereço da sede | Endereço comercial aprovado. Cadastro oficial a conferir |
| Representação | Representante legal e poderes | Pendente |
| Contato geral | E-mail e canal de suporte | WhatsApp confirmado na v4. E-mail pendente |
| Privacidade | Canal do titular e contato do encarregado/DPO, quando aplicável | WhatsApp confirmado. Verificar encarregado |
| Operação | Países onde a entidade e a equipe operam | Pendente |
| Domínios | Domínios oficiais da aplicação e comunicação | Confirmar domínio público final |

## 3. Revisão dos Termos de Uso

A assessoria deve completar e aprovar, no mínimo:

1. **Partes e objeto:** entidade prestadora, usuário, escopo preciso de Luminar Seller e Luminar Afiliado.
2. **Elegibilidade e conta:** idade mínima, dados cadastrais, confirmação de e-mail, segurança e recuperação.
3. **Planos e cobrança:** catálogo por hub, preços, tributos, renovação, pagamento, cancelamento, inadimplência, reembolso e regras de alteração.
4. **Créditos:** unidade de consumo, momento da reserva/captura/liberação, validade, expiração, estorno por falha, saldo não utilizado e tratamento na rescisão.
5. **Integrações:** independência da Luminar em relação a cada marketplace, autorização revogável, escopos, quotas, indisponibilidade e alterações de API.
6. **IA e conteúdo:** licenças sobre entradas/saídas, direitos de terceiros, responsabilidade por revisão/publicação e limitações reais dos modelos.
7. **Uso aceitável:** fraude, abuso, automação indevida, violação de regras de terceiros e medidas de suspensão/contestação.
8. **Disponibilidade e responsabilidade:** SLA, manutenção, falhas de terceiros, precisão/atualização dos dados e limites admitidos em lei.
9. **Dados e encerramento:** exportação, exclusão, retenção legal e tratamento de créditos/assinaturas.
10. **Alterações e litígios:** comunicação de mudanças, lei aplicável, solução de disputas e foro, conforme legislação aplicável.

**Ponto de bloqueio comercial:** não há preços em BRL, provedor de pagamento ou política final de créditos aprovada. O catálogo preliminar de planos é apenas um cenário de capacidade; não deve ser descrito como oferta comercial vigente.

## 4. Revisão da Política de Privacidade

A assessoria e o responsável técnico devem validar conjuntamente:

- Inventário efetivo de dados por fluxo: conta/Auth, perfil, workspace/membership, catálogo seller, conexão marketplace, credenciais OAuth, prompts/uploads, conteúdo gerado, telemetria, suporte, billing e ledger.
- Para cada categoria: finalidade específica, base legal proposta, necessidade/minimização, fonte, destinatário, prazo/critério de retenção e descarte.
- Papéis de controlador, operador e suboperadores em cada fluxo.
- Lista real de fornecedores e regiões: Supabase (banco/Auth/Vault), Vercel (hosting), Resend (e-mail) e quaisquer provedores de IA, analytics, pagamentos e automação realmente habilitados.
- Transferências internacionais, países envolvidos, suboperadores e mecanismo jurídico aplicável.
- Direitos dos titulares, canal de atendimento, verificação de identidade e prazos operacionais.
- Cookies, logs, analytics, rastreamento de conversão e preferências de privacidade.
- Política etária e controles para dados de crianças/adolescentes, conforme a legislação aplicável.
- Segurança e incidentes: controles efetivamente implantados, comunicação, registro e resposta. Não declarar certificações ou controles não comprovados.

## 5. Retenção e exclusão — decisões pendentes

O inventário interno atual contém dez categorias, mas os períodos e critérios estão pendentes de decisão jurídica. É necessário aprovar regras separadas para:

- conta, autenticação e sessões;
- perfil, workspace e membership;
- billing, assinaturas, créditos e ledger;
- catálogo, anúncios e sincronizações;
- credenciais e tokens de marketplace;
- prompts, arquivos enviados e conteúdo gerado;
- logs, telemetria e segurança;
- suporte e comunicações;
- registros de solicitações de titulares;
- evidências de aceite e obrigações legais.

Não ativar exclusão automática, anonimização ou retenção legal com períodos inventados. Definir gatilho, período, exceções, responsável e evidência de execução para cada categoria.

## 6. Integrações e marcas de terceiros

A redação deve evitar sugerir parceria, endosso ou equivalência entre marketplaces. A Luminar deve descrever cada integração somente com base em acesso e escopos aprovados. A disponibilidade de APIs, métricas e funcionalidades pode variar por programa, país, tipo de conta e revisão do aplicativo.

## 7. Critérios para publicação

- [ ] Dados da entidade controladora preenchidos e confirmados.
- [ ] Inventário de dados e fornecedores revisado.
- [ ] Bases legais e retenção revisadas para cada finalidade.
- [ ] Termos de Uso revisados e aprovados por assessoria jurídica.
- [ ] Política de Privacidade revisada e aprovada por assessoria jurídica.
- [ ] Regras de planos, cobrança e créditos aprovadas.
- [ ] Texto final compatível com a implementação real.
- [ ] Versões finais identificadas, datadas, com hash e aprovação registrada.
- [ ] Revisão de segurança e teste do fluxo de aceite concluídos.

Somente depois desses critérios, uma pessoa autorizada deve aprovar publicação e habilitação do consentimento legal. Até lá, manter as versões em `draft` e as flags desligadas.
