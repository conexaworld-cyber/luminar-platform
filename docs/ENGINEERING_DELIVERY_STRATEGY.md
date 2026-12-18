# Estratégia de engenharia e entrega da Luminar

Status: padrão operacional adotado em 2026-12-18.

## Objetivo

Aumentar a velocidade de entrega sem transformar regressões evitáveis em ciclos repetidos de correção. A plataforma evolui por incrementos funcionais pequenos e compatíveis, com o baseline protegido e evidência automática antes de integrar.

## Regras de implementação

1. **Baseline protegido.** Não reescrever módulos já validados para acomodar uma nova tela ou fluxo. Antes de alterar uma área concluída, registrar o defeito concreto e limitar a mudança ao menor ponto responsável.
2. **Contratos preservados.** Server Actions, schemas Zod, RPCs, eventos, tabelas e componentes compartilhados são contratos. Mudanças incompatíveis exigem uma versão/transição explícita e testes para consumidores existentes.
3. **Testes reproduzem o risco real.** Toda correção inclui um teste que falhava antes da correção. Mocks precisam reproduzir os filtros e a semântica real das consultas; mocks permissivos não são evidência de autorização.
4. **Isolamento por tenant em toda camada.** O workspace é derivado e revalidado no servidor. Consultas autenticadas usam RLS; operações privilegiadas validam tenant, membership, entitlement, conexão e capability no ponto de execução.
5. **Banco aditivo e reversível quando possível.** Preferir migrations aditivas, constraints explícitas e operações idempotentes. Toda alteração SQL precisa passar por reconstrução local e pgTAP antes de merge; migrations hospedadas são aplicadas separadamente, com revisão e confirmação operacional.
6. **Integrações não são presumidas.** Nenhum canal é marcado como conectado sem OAuth oficial validado. Segredos não entram no browser, logs ou payloads de fila; tokens ficam bloqueados até seleção e configuração do KMS/secret manager.
7. **Falhas são parte do contrato.** Novas operações cobrem sucesso, entrada inválida, falta de autorização, tenant divergente, timeout/erro externo, retry e idempotência conforme o domínio.
8. **Uma fonte de verdade.** Não criar implementações paralelas de workspace, autorização, créditos, status ou conexão quando já existe contrato compartilhado.

## Gates de qualidade

### Para mudanças de frontend e backend sem schema

- `npm ci`
- TypeScript (`npm run typecheck`)
- ESLint (`npm run lint`)
- Vitest (`npm test`)
- Build de produção (`npm run build`)
- Playwright/Chromium e E2E para as jornadas afetadas
- Preview Vercel do commit exato
- Smoke test HTTP e das rotas centrais depois do deploy

### Para migrations e funções SQL

Além dos gates acima:

- reconstruir o schema local inteiro com Supabase CLI fixada;
- rodar todos os arquivos pgTAP;
- cobrir grants, RLS, isolamento cross-workspace, idempotência e invariantes;
- revisar `SECURITY DEFINER`, `search_path`, EXECUTE grants e uso de `auth.uid()`;
- só depois avaliar a aplicação remota separadamente. O CI local não prova que o banco hospedado foi alterado.

### Para conectores e workers

- contrato de entrada normalizado por marketplace e versão;
- validar conta/conexão, tenant, entitlement e capability novamente durante a execução;
- nenhuma credencial no payload; worker recebe somente IDs e referências não secretas;
- idempotência por conexão + evento/objeto externo;
- retries limitados e classificados; falhas terminais observáveis;
- não ativar fila hospedada antes de confirmar a extensão, política de acesso, worker e monitoramento.

## Fluxo de integração

1. Reaproveitar a branch de trabalho autorizada quando ela for ancestral do `main`; não abrir branches por rotina.
2. Manter cada PR focado em um incremento lógico. Não empilhar refatorações não relacionadas.
3. Executar CI automaticamente e corrigir a causa raiz, preservando o teste que a reproduz.
4. Verificar o preview ligado ao SHA exato aprovado.
5. Mesclar quando os gates exigidos estiverem verdes e não houver divergência de contrato.
6. Confirmar CI pós-merge, deployment `READY` e smoke test do domínio de produção.
7. Atualizar roadmap e estado de desenvolvimento com o que realmente foi entregue e com os bloqueios remanescentes.

## Política de regressão

- Um teste novo deve ser capaz de detectar a falha que motivou a correção.
- Não remover, afrouxar ou tornar flaky um teste para fazer o pipeline ficar verde.
- Se uma regressão afetar módulo fora do escopo, interromper apenas a integração dessa mudança, corrigir o menor ponto responsável e adicionar cobertura.
- Não fazer refactor amplo simultaneamente a uma mudança funcional de risco.
- Uma entrega aprovada não deve ser reaberta sem nova evidência técnica.

## Definition of Done

Uma entrega só é considerada concluída quando código, teste, documentação e estado do produto descrevem a mesma realidade. “Preview pronto”, “CI aprovado”, “mergeado”, “deployado” e “ativado para usuários” são estados distintos e devem ser reportados separadamente.
