# Conexão individual Shopee Afiliado — Etapa 2 (27/12/2026)

## Primeiro incremento: coordenação segura e isolada

Reaproveitar a proposta de enrollment já aprovada em testes na PR #23
(`supabase/proposals/shopee_affiliate_enrollment.sql`) e a geração pessoal
existente. O novo serviço server-only `enrollShopeeAffiliate` coordena o
contrato do futuro verificador com o RPC transacional já existente. Não cria
tabelas, permissões, UI, rota ou Server Action.

- Aceita exclusivamente App ID/secret, nunca identidade de afiliado ou
  workspace fornecidos pelo navegador. Não registra nem retorna segredos.
- O chamador confiável deve resolver usuário, sessão e workspace de titular
  autorizado; o verificador confiável deve derivar a identificação e a
  capacidade de geração de links de evidência oficial vinculada à credencial
  e à sessão. Pesquisa, assinatura e short link isoladamente não comprovam isso.
- Rejeita credencial global de catálogo ou fingerprint do piloto, prova
  de outra conta/sessão/App ID, capacidade divergente, prova futura ou com
  mais de cinco minutos; reautoriza imediatamente antes da gravação.
- Reutiliza um único RPC de enrollment: sessão, titularidade, membership,
  entitlement e aceites são revalidados no SQL, que vincula conta, Vault e
  grant na mesma transação. Sem fallback, crédito, retry ou exposição de
  diagnóstico; conflito de vínculo não revela a outra conta.
- Gate preexistente exige CI descartável, URLs loopback exatas e ausência de
  Vercel; a ausência de verificador bloqueia tudo. Não existe verificador
  oficial implementado nem caminho de chamada no aplicativo.

## Pendências antes de uma conexão real

Obter o contrato oficial da área Open API no portal Shopee Afiliado
(<https://affiliate.shopee.com.br/>): método autorizado que comprove
identidade da conta, associação com o App ID e escopo de geração de links.
A busca pública desta etapa não encontrou esse contrato. Não inventar endpoint,
OAuth, introspecção ou permitir autoatestação por usuário. Caso a API não
forneça essas informações, validar com o provedor um método oficial alternativo.
Não solicitar segredo ou App ID pelo chat.

Implementar o verificador real e a resolução de sessão, limites de tentativas,
rotação/revogação, teste Auth+Vault com duas contas na stack descartável,
revisão de retenção e autorização para instalação no Supabase dedicado.
Validar atribuição via mecanismo oficial antes de habilitar links pessoais.
A geração individual pré-existente não é refeita; evolução para lote e
histórico virá após essa base. Sem custo, deploy ou alteração hosted.

## Evidência

26 testes unitários novos (somente fixtures), 20 testes existentes de link
individual; 850 testes unitários aprovados e 13 condicionais ignorados no
checkout baseado no head da PR #33 `b7a3dd3`. TypeScript, ESLint e build passaram.
Não equivale a uma conexão real ou teste integrado de RPC. Preview não contém
controle visual novo: a interface oficial permanece intacta.

## Segundo incremento — sessão e quota de conexão (27/12/2026)

Head anterior `6116b5e`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/52114088507) verde e preview READY. [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/52114088550) falhou no login Chromium da biblioteca de mídia: harness ainda usava seletores dos campos antigos e não admitia o destino oficial. Corrigidos apenas os seletores por rótulo e o destino no harness, sem mudar a tela, os testes de segurança ou o Estúdio.

O adaptador server-only `enrollShopeeAffiliateForSession` resolve a identidade atual com Supabase Auth:

- usa getSession apenas para obter token, getClaims(token) para validar claims
  e obter session_id, getUser(token) para confirmar o mesmo titular e e-mail;
  rejeita JWT expirado, role não autenticada, anônimo e sessão inválida;
- checa consentimentos vinculados ao usuário, membership owner ativo,
  workspace pessoal próprio, entitlement vigente; cookies apenas selecionam
  workspace; reexecuta as verificações antes da gravação.
- consome exatamente uma tentativa de `affiliate.shopee.link.enroll` por
  conta/workspace, com UUID servidor e política ativa do RPC existente antes
  do verificador; ausência de política, negação ou erro fecham a operação.
  A quota de geração de links é independente. Não há limite comercial
  escolhido ou política ativa provisionada neste incremento.
- preserva o gate descartável em todas as fases e a revalidação transacional
  do SQL, sem rota pública, verifier real, migração remota ou crédito.
  Testes unitários usam mocks de Auth, quota e RPC; não comprovam Auth real
  nem titularidade Shopee. Acrescentados seis casos pgTAP rollback-only
  da quota independente/isolada, pendentes do CI.

Fontes oficiais do contrato de Auth:
<https://supabase.com/docs/reference/javascript/auth-getclaims> e
<https://supabase.com/docs/guides/auth/sessions>. Em 27/12/2026, acesso direto
ao portal oficial <https://affiliate.shopee.com.br/open_api> no navegador
redirecionou à tela de login. Busca pública não confirmou operação de
identidade/escopo da API de afiliados brasileira. Não usar Seller AMS como
equivalente nem inferir titularidade de uma oferta ou short link.

Evidência: 876 unitários passaram (13 condicionais ignorados), incluindo
26 novos em relação ao primeiro incremento; TypeScript, lint e build verdes
localmente. Sintaxe do harness corrigido verificada via Node. Sem Docker ou
Supabase CLI disponíveis neste host; Database Tests e novo preview aguardam
CI remoto. ECC verification-loop e fontes wshobson consultadas, tooling
pinned verificado; sem UI/PyModel nesta entrega. Próximo: obter documentação
oficial autenticada da área Open API sem recolher credenciais por chat e,
se houver método comprovado, implementar o verificador, depois validar
Auth+Vault com duas contas.

## Geração em lote — incremento de 27/12/2026

O [Explorer V2 oficial da Shopee](https://open-api.affiliate.shopee.com.br/explorer/v2#generateBatchShortLink) pôde ser consultado publicamente, sem login, credenciais ou envio da mutation. Documenta `generateBatchShortLink` com lista de até 50 links; retorno `total`, `successCount`, `links { originUrl shortLink longLink success errorMessage }`. O cliente pede apenas os campos necessários: totais, origem, link curto e sucesso. Uma chamada assinada por lote, sem replay automático. Não se pressupõe que o contrato seja prova de titularidade nem que a credencial atual possua acesso real à mutation.

O coordenador interno recebe 1–50 identidades canônicas distintas (shopId/itemId), seleciona uma única conexão elegível em workspace pessoal autenticado, exige sessão confirmada e os mesmos aceites, entitlement, vínculo e capacidade de geração individual; consome uma quota separada `affiliate.shopee.link.generate_batch` antes de ler Vault. Revalida autorização/sessão/conexão/Vault e gate local antes de assinar; bloqueia AppID compartilhado e fingerprint de piloto. Nenhuma política operacional é instalada; ausência de política nega acesso. Não usa carteira, créditos ou fallback para a chave de descoberta.

Mapeia resultados pela URL canônica solicitada, preserva ordem e rejeita lote inteiro com totais divergentes, origens estranhas/duplicadas, URLs curtas inválidas ou repetidas. Sucesso parcial explícito retorna link somente dos itens bem-sucedidos e erro genérico nos demais. O status externo de sucesso significa resposta integralmente validada, não que cada item foi gerado; usar successCount e status por item. Resposta de falha com shortLink diferente de string vazia é rejeitada conservadoramente até prova oficial autenticada do formato real. Sem histórico nesta entrega, sem UI/rota pública, sem criação de links reais.

Testes sintéticos simulam a API e duas contas, não provam disponibilidade real do provedor. Sete asserções pgTAP rollback-only cobrem política ausente, independência da quota, isolamento e ausência de créditos. Próximo incremento: histórico pessoal e estados de resultado; em paralelo, obter comprovação oficial de identidade/AppID/escopo antes de ativar enrollment e testar geração real em stack descartável. Não promover à produção.

## Histórico pessoal de links — incremento de 27/12/2026

Proposta rollback-only `supabase/proposals/shopee_link_history.sql`, montada no mesmo teste descartável do enrollment. A tabela privada tem RLS e nenhuma permissão direta para anon/authenticated/service_role. Apenas RPCs service-role de gravação e listagem, com search_path vazio e rechecagem da sessão original confirmada, workspace pessoal, titular ativo, entitlement e aceites. A gravação exige conexão vinculada e ativa, grant exato e carimbo da validação; usa locks curtos por conta/linhas de autorização depois do retorno do provedor, sem lock sobre chamada de rede e sem fila global. A listagem é por conta, em ordem decrescente de criação/UUID, cursor e limite de 1–50 itens; responde somente com identidade do produto, link curto, data e ID do registro. Não devolve metadados da conexão, AppID, segredo, payload bruto ou diagnóstico. Nenhum crédito é consumido.

Somente itens de sucesso validados no cliente oficial são registrados; falha parcial preserva os itens válidos e falha total não grava. ID da operação é o mesmo UUID já usado na admissão de quota; lote gravado atomicamente, sem replay de mutation. Falha/ambiguidade de armazenamento devolve history=unavailable junto ao sucesso original da geração, não dispara segunda chamada nem inventa link. A gravação exige sessão novamente resolvida e checada no SQL; leitura revalida a sessão antes de retornar. As rotas atuais (incluindo link piloto e ação individual anterior) permanecem como estão: novos adaptadores internos individual/lote ainda não são conectados à UI. Não há backfill.

Limites exclusivamente experimentais do stack descartável: até 500 registros por workspace pessoal, leitura apenas das últimas 24h, remoção oportunista de registros vencidos no próximo write. Não é uma política de retenção contratual/comercial, nem expurgo por cron; nenhuma retenção de links reais foi autorizada por este documento. Antes de instalar em ambiente hospedado: obter permissão de retenção de links atribuídos (distinta do catálogo), aprovar prazo/limites e processo de expurgo físico/ciclo de vida, verificar integração com exclusão/exportação de dados e titularidade/escopo oficiais Shopee, teste real com duas contas. Não criar migration nem ativar gates. Histórico indisponível não garante que o provedor não tenha gerado o link.

18 novos testes unitários e 23 asserções pgTAP rollback-only; testes de banco aguardam CI do novo SHA (Docker/psql/CLI indisponíveis localmente). Próximo: gerenciamento/organização e integração com seleção do Garimpo, preservando design oficial; liberação permanece condicionada à validação e às aprovações acima.

## Gerenciamento e organização — incremento de 27/12/2026

Nova proposta rollback-only `supabase/proposals/shopee_link_management.sql`, aplicada apenas no harness descartável após a proposta de histórico. Adiciona etiqueta opcional (1–80 caracteres, texto simples sem controles) e favorito booleano aos registros existentes. Novo RPC de listagem admite filtros combináveis por shopId, itemId, favoritos e texto literal da etiqueta (case-insensitive, sem wildcard interpretado); cursor de data/UUID e página de 1–50 itens. Reiniciar cursor ao trocar filtros. Retorna apenas os campos do histórico e os dois campos de organização. O list RPC antigo permanece intacto. Índice existente e limite descartável de 500 registros por workspace mantidos; sem novo índice/estimativa de SLA.

O RPC de mudança recebe UUID de registro e estado desejado explícito: editar etiqueta (null limpa) e/ou favorito; remover registro. Não aceita URL, produto, conta externa, credencial ou data de criação editável. Atualização parcial não modifica os outros campos; repetir estado não alterna. Usa o mesmo acesso confirmado por conta pessoal, workspace, sessão, entitlement e aceites, revê sessão antes da resposta, e locks por conta/linhas de autorização na mesma ordem anterior. Operação sem registro próprio retorna estado uniforme not_found; atualização de vencidos é bloqueada e remoção explícita de registro próprio conhecido, inclusive vencido, é possível. Remoção apaga somente o registro local e não revoga o URL já gerado na Shopee. Falha ou troca de sessão depois de uma mudança pode deixar resultado incerto; não repetir automaticamente, recarregar lista quando autorizado. Nenhuma chamada ao provedor, nenhum crédito, sem ampliação da janela experimental de 24 h e sem retenção extra para favoritos.

Adaptadores server-only, sem nova rota/ação de browser ou tela, sem mudança na geração anterior. O painel oficial fornecido contém Gerar link/Gerar links, mas não uma interface de gerenciamento de histórico; registrar ausência na matriz oficial, sem inventar layout. 33 novos testes unitários, 31 asserções pgTAP rollback-only. Próximo: integrar os controles já desenhados de seleção do Garimpo e geração a um fluxo protegido e testável; tela de histórico depende do design fornecido. Não instalar, chamar API real, abrir flags, ou promover enquanto prova oficial de titularidade/escopo, autorização de retenção e ciclo de vida não estiverem aprovados.

## Integração com seleção do Garimpo — 27/12/2026

Os controles existentes Pegar link (card) e Gerar links (barra de seleção da página) usam nova action `generateGarimpoAffiliateLinks`. O cliente passa apenas modo explícito e identidades shopId/itemId dos produtos oficiais da página atual; valida seleção distinta de 1–50 itens. O servidor não confia em atribuição, workspace, usuário, sessão, URL, preço ou catálogo enviados pelo navegador; deriva identidade de sessão verificada, vínculo pessoal, grant e quota existentes. O servidor aceita somente identidades canônicas e não prova que o produto constava de uma determinada página (a geração pessoal pode também aceitar produtos por identidade). Uma entrada na action individual usa policy individual; botão lote usa policy lote inclusive para uma seleção de um item. Os dois caminhos aplicam o gravador de histórico privado, bloqueiam AppID compartilhado/piloto, e reautorizam a mesma sessão antes e depois da operação. Sem fallback para o provedor de descoberta ou mutações automáticas. Action só é permitida quando search release E gate descartável já existente estão ativos, nunca em Vercel hospedada. Não ativar flags, policies, APIs ou migrar schema real.

O resultado é validado novamente por totais, identidade, ordem e URL curta oficial sem duplicata. Somente sucessos são copiados; lote parcial mantém apenas os itens com falha selecionados para tentativa manual. Falha de clipboard exibe conteúdo selecionável e botão Copiar/Fechar no card oficial, sem nova geração. O clique trava outros cliques e troca de página durante a requisição; saída da aba invalida resposta tardia. Falha ou resultado incerto informa explicitamente, não gera novamente. Sem alterações nos anexos, layout, demo isolado, painel Seller, manual Gerar link do cabeçalho ou ferramenta Garimpo legado. Não há tela de histórico inventada.

26 novos testes unitários (994 aprovados, 13 condicionais ignorados); três E2E do componente React real com duas actions e clipboard substituídos lexicalmente por mocks sintéticos exclusivamente no harness Playwright (sem infraestrutura de fixture pública). Bundle e descoberta do harness validados localmente; Chromium local ausente, execução visual/remota pendente. Build, TypeScript e lint aprovados; 25 avisos antigos. ECC verification-loop, wshobson testes/revisão e PyModel Designer Skill (referência de interação, identidade oficial) consultados; MCP/agentes nativos não expostos. Próximo: auditoria do fluxo e validação real de duas contas após prova de titularidade/escopo oficial, autorização de retenção/expurgo de links e aprovação da instalação isolada; manual por URL no cabeçalho e interface de gerenciamento dependem de integração específica. Não promover.

## Gerador manual no painel — 27/12/2026

`generateManualShopeeAffiliateLink` recebe somente marketplace Shopee e URL direta, valida host/caminho/IDs sem resolução remota, descarta parâmetros de atribuição e encaminha apenas a identidade ao fluxo pessoal individual já protegido. URLs encurtadas, hosts alternativos, credenciais, portas explícitas e slugs fora do formato ASCII restrito são rejeitados. Nenhuma expansão de gate, quota ou permissão; histórico usa a mesma operação, sem retry. Modal oficial preservado com resultado correlacionado e cópia explícita. 31 testes unitários novos; três E2E sintéticos aguardam CI remoto. Não há chamada real nem validação de titularidade externa nova.

## Auditoria integrada — 28/12/2026

A action legada `generateShopeeProductLink` mantinha uma via pessoal sem a sessão verificada e o gravador de histórico do painel oficial. Agora a via descartável delega ao mesmo coordenador protegido de card/lote/manual; o workspace enviado só rejeita divergências, não seleciona a credencial; a resposta individual conserva o formato da interface existente. Piloto hospedado separado e gates não ampliados. A busca autenticada revalida identidade e escopo antes de chamar o provedor após cache/quota, antes de tentativas adicionais e antes de entregar resultados após I/O. Revogação, indisponibilidade de Auth/quota e alteração de conta não geram novas tentativas nem expõem dados. Autorização adicional aumenta leituras internas; não aumenta quota de catálogo, não gera crédito, e requer benchmark futuro. Teste concorrente de duas contas sintéticas exercita actions, assinatura individual, quotas e histórico com fronteiras simuladas; não substitui teste real com Shopee e autorização externa. SQL/RLS não alterados, CI descartável anterior aprovado.

## Ensaio de homologação Auth/Vault — 28/12/2026

Novo harness CI descartável com código real dos adapters SSR, enrollment, geração, Vault, histórico/gerenciamento; duas contas Auth locais, prova e respostas Shopee sintéticas restritas ao harness, sem fallback a rede externa. Reexecuta o fluxo completo além dos testes unitários simulados e pgTAP. Sem alteração da aplicação, migrations ou release gates. Compile-only verificado; CI integrado pendente. Ver [roteiro de homologação](SHOPEE_REAL_ACCOUNT_VALIDATION.md) para as pendências de contrato externo, retenção de links e testes reais autorizados.

## Correção de contrato REST — 28/12/2026

Database Tests do SHA `f06b8ae` falhou após resolver as duas identidades Auth: persistência negada nos dois cadastros. O wrapper público `enroll_verified_shopee_affiliate` não nomeava os argumentos; o cliente PostgREST usa objeto JSON nomeado. A proposta agora declara os sete nomes exatos enviados pelo coordenador, sem alterar a assinatura de tipos, privilégios ou locks. Fonte: https://docs.postgrest.org/en/stable/references/api/functions.html. Teste rollback-only cobre metadados e chamada nomeada; harness exige que um probe da API real atinja a negação de autorização com actor inexistente. Diagnósticos limitados a código/status sem corpo. CI inteiro pendente; não confundir ajuste com enrollment real na Shopee.
