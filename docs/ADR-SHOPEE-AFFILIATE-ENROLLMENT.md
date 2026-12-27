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
