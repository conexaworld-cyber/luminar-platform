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
