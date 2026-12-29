# Estúdio — preflight operacional offline do piloto

O preflight é uma ferramenta do operador, não um endpoint de usuário ou um worker. Não faz chamadas HTTP, não conecta ao Supabase, não inicia geração, não consome créditos, não altera flags e não carrega arquivos dotenv. Executar em processo separado da aplicação, com Node 22, após configurar os nomes abaixo via gerenciador de segredos. Não imprimir valores, não gravá-los em Git e não compartilhá-los no chat.

| Variável de ambiente | Finalidade |
| --- | --- |
| LUMINAR_STUDIO_PILOT_MODE | Literal preflight; nenhuma outra modalidade aceita |
| LUMINAR_STUDIO_PILOT_PROJECT_REF | Ref do projeto dedicado e separado |
| LUMINAR_STUDIO_PILOT_SUPABASE_URL | URL HTTPS canônica desse mesmo ref |
| LUMINAR_STUDIO_PILOT_PROTECTED_PROJECT_REFS | Inventário separado por vírgulas de TODOS os projetos protegidos, incluindo o legado de .env.example e a produção atual; conferir no painel |
| LUMINAR_STUDIO_PILOT_SUPABASE_SECRET_KEY | Credencial exclusiva do projeto dedicado |
| LUMINAR_STUDIO_PILOT_GROK_KEY | Credencial exclusiva do piloto Grok |
| LUMINAR_STUDIO_PILOT_FAL_KEY | Credencial exclusiva do piloto fal, para MiniMax e FLUX |

Não herdar variáveis comuns de aplicação/provedor (por exemplo NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, FAL_KEY e XAI_API_KEY); não usar o ambiente Vercel de produção. O comando recusa o ref legado conhecido, refs inventariados, divergências de URL, duplicatas e credenciais ausentes ou placeholders conhecidos. Um inventário incompleto ou um segredo de outro projeto ainda pode parecer sintaticamente correto: a validação offline não autentica credenciais nem prova isolamento.

```sh
npm run studio:preflight
npm run test:studio-preflight
```

A primeira execução sem configuração retorna JSON sem valores de entrada e status 1. Status 0 significa apenas que a configuração passou as verificações offline. credentialsAuthenticated, isolationVerified e readyForPaidPilot continuam false; networkRequests permanece 0. Não ligar este comando às flags de produto. O CI usa apenas valores fictícios, sem credenciais remotas.

## Antes de qualquer piloto externo

1. Conferir inventário e identidade do projeto/conta com evidências do painel; validar isolamento e migrations específicas antes de qualquer operação remota.
2. Provisionar worker CPU separado da máquina do fundador e validar recursos/decoder, Storage privado, monitoramento e moderação independente; não confundir preflight com provisionamento.
3. Obter limites específicos dos fornecedores, idempotência/consulta ou reconciliação aprovada, orçamento e autorização expressa de uso e custo. O processo continua exclusivamente simulado até isso ocorrer.
4. Fazer teste externo controlado e verificar saída, custo, entrega e isolamento antes de ampliar a exposição. A capacidade real de 500 contas não foi medida. Sem fila global da Luminar, sem fallback pago automático.

Não realizar merge, deploy, migration hospedada, geração paga ou ativação de credenciais a partir deste documento.


## Revisão offline do orçamento (28/12/2026)

`npm run studio:budget-review < plano-local.json` (arquivo privado fora do Git; PowerShell: `Get-Content -Raw plano-local.json | npm run studio:budget-review`). O comando recebe somente um manifesto JSON de até 256 KiB via stdin; não aceita flags de geração, não carrega credenciais, não lê arquivo de aprovação e não acessa rede. Execute em ambiente separado, com o preflight acima. Não crie ou copie jobs de produção para preencher o manifesto.

Campos estritos (não há valores default nem cotação automática):

| Campo | Contrato |
| --- | --- |
| version / mode / currency | 1 / budget_review_only / USD |
| reviewId / projectRef | UUID da revisão / ref de 20 caracteres do projeto dedicado; conferir correspondência com preflight e inventário |
| expiresAt | UTC ISO 8601 com segundos, sem frações, posterior ao relógio atual |
| budgetMicros | teto total positivo em micro-USD (1 USD = 1.000.000, centavo = 10.000) |
| priorExposureMicros / otherCostsMicros | valores inteiros não negativos; exposição anterior potencialmente faturável, inclusive respostas incertas, e teto de custos auxiliares (inclusive taxas/conversão, conforme apurado) |
| maxAttemptsPerAccount / maxMicrosPerAccount | teto da quantidade (1–500) e custo máximo positivo por conta **deste lote**, não limite de plano comercial ou concorrência runtime |
| quotes[] | uma por provedor efetivamente selecionado, com provider, profile, maximumMicrosPerAttempt, maxAttempts, reviewedAt, validUntil, evidenceSha256 |
| jobs[] | 1–500 intenções exatas, cada uma com accountId UUID, jobKey SHA-256, provider, requestSha256 do serializador já existente; sem prompt, chave ou token |

Os perfis permitidos são `video-8s-9x16-480p-silent` para Grok Imagine Video 1.5 Lite e MiniMax H3 Max, e `image-576x1024-jpeg-4steps` para FLUX.1 Schnell. IDs de provider: `grok-imagine-video-1.5-lite`, `fal-minimax-h3-max`, `fal-flux-schnell`. Cotação é fornecida pelo operador com máximo por **tentativa** (não por saída aprovada) e quantidade máxima permitida durante o horizonte do lote. Conservar a evidência oficial original e seu SHA-256 fora do repositório; conferência humana do perfil, tarifa, quota, validade, taxas e risco de cobrança de falhas obrigatória. Não usar as taxas históricas do simulador como valores atuais. Todos os valores monetários precisam ser inteiros seguros, inclusive teto, e a soma usa BigInt. Duplicar job, subestimar teto, omitir cotação, extrapolar quantidade por provedor/conta ou usar datas inconsistentes bloqueia a revisão.

Cálculo: soma de todos os máximos por tentativa + exposição anterior + custos auxiliares. Não descontar custos de tentativas em timeout, falha ou resposta perdida sem evidência final do fornecedor. O limite por conta considera somente as novas intenções; o operador precisa contabilizar a exposição histórica global e individual separadamente. Resultado aprovado inclui `planSha256`, hash determinístico do manifesto canônico validado (vincula inclusive projeto, conta, job, corpo serializado, teto e evidência); não é assinatura, recibo, autorização ou token. A saída não contém IDs de contas, jobs, referências de projeto ou evidências originais, apenas totais, quantidades por provedor e códigos de bloqueio.

**Importante:** `planValidated=true` e exit 0 significam somente consistência aritmética/estrutural da declaração local. `quoteEvidenceVerified`, `approvalVerified`, `budgetEnforcedAtRuntime` e `readyForPaidPilot` permanecem false. Não verifica autenticidade da cotação, preços reais, quota/capacidade, saldo, exposição omitida, reutilização de outros manifests, titularidade do job ou isolamento. Não emite grants nem modifica o pipeline já aprovado. Próximo gate: aprovar o hash e orçamento explicitamente, conferir evidências oficiais e implementar reconciliação/controle durável de alocação de orçamento e emissão por job, sem serializar a execução entre contas. Continua proibido POST pago ou configuração hosted antes de autorização.

### Reserva durável (proposta, CI descartável)

O manifesto canônico privado deve coincidir byte a byte com o SHA-256 da revisão offline. `media_pilot_budget.sql` adiciona a emissão administrativa atômica, exclusiva do operador postgres, que valida o teto, as cotações, titularidade e intenção exata de cada job, antes de emitir grants de uso único. A exposição de lotes anteriores (máximo alocado e custos auxiliares) não pode ser subdeclarada; o registro não libera valores por timeout, expiração ou falha. O hash de atestação não autentica a aprovação, e o projeto declarado não comprova a identidade do banco hospedado. Esses controles, a conciliação com comprovantes/faturas externas e os gates anteriores continuam exigidos antes de habilitar qualquer POST real. Nenhuma instrução deste documento autoriza instalação hospedada ou gasto.

### Conciliação financeira privada (proposta)

O registro de custos aceita apenas um total revisado por geração em USD, incluindo os componentes de custo atribuíveis ao pedido, e referência estável de item de cobrança em hash (namespace xAI ou fal). A evidência original precisa ser conferida e custodiada fora do banco; o digest sozinho não autentica fatura nem crédito. Exigir grant consumido, request_id exato e recibo durável ou conciliação auditada de despacho. Sem fonte suficiente, manter a situação como possível cobrança; não estimar custo por status do vídeo/imagem ou tempo de resposta. A revisão é append-only; repetição idêntica não duplica valor, alterações e referências duplicadas são rejeitadas. O total de um job pode exceder o máximo aprovado, mas o registro não deve ocultar essa divergência: bloquear novas emissões até procedimento de resolução independente (ainda não implementado). Não reusar saldo de orçamento, mesmo após revisão de zero, nem alterar créditos dos clientes. Referência do item deve ser única na conta de faturamento; conservadoramente não se permite reaproveitar o hash entre os dois modelos fal. Faturas com múltiplos itens para um job ou ajustes posteriores exigem consolidação independente antes da revisão final; não inventar identificadores nem atribuir cobranças ambíguas. Este incremento não conecta nem consulta a API de faturamento, não autentica comprovantes e não autoriza instalação ou gasto.

### Resolução de divergência e piso acumulado (proposta)

A resolução administrativa só aceita explicitamente o excedente positivo de uma revisão já registrada, com identificador único, novo digest de evidência e atestação de aceitação distinta da cobrança, da revisão e da aprovação de outro lote. Não é assinatura verificada, autorização de pagamento, correção de fatura ou reembolso. A revisão original e sua resolução são append-only; um replay idêntico não cria linha adicional. Nova emissão é rejeitada enquanto houver qualquer divergência sem resolução exata; aceitação não emite grants, não reabre flags e não libera exposição. Um novo lote precisa do manifesto e da sua própria aprovação. O piso da exposição é o maior total anterior (reserva máxima de jobs + custos auxiliares + exposição declarada) somado apenas à diferença entre o total acumulado de excedentes e o total já reconhecido naquele lote. A coluna privada `recognized_overage_micros` é calculada pelo banco, nunca fornecida pelo manifesto; valores positivos nunca são descontados, mesmo se um comprovante posterior sugerir um reembolso. Os testes sintéticos mantêm 7000 como piso anterior, acrescentam 200, emitem novo lote, depois recebem mais 300 de excedente e provam que o bloqueio reaparece e o piso seguinte não conta o primeiro excesso duas vezes. Aceitação de custo e aprovação de novo orçamento são decisões distintas e exigem prova custodiada externamente. Para contestação, redução ou ajuste de fatura, manter o bloqueio e não alterar os registros até existir procedimento auditado separado. Nenhuma autorização de geração paga ou instalação hospedada decorre deste registro.

## Captura offline de faturamento fal (29/12/2026)

`describeFalBillingLookup` descreve GET fixo para `https://api.fal.ai/v1/models/billing-events`, com `source=billed`, ID exato da geração, endpoint exato (MiniMax ou FLUX), janela UTC de até 90 dias e paginação limitada. `inspectFalBillingCapture` confere URL/cursor de cada página, escopo declarado, UTF-8, JSON sem chaves duplicadas, encadeamento e terminalidade, timestamp e identidade de um único evento. Cada página tem no máximo 64 KiB/100 eventos e são aceitas até 20 páginas. Capturas vazias não comprovam zero; eventos duplicados ou múltiplos são ambíguos. O campo inteiro `cost_estimate_nano_usd` deve coincidir exatamente com a representação decimal `cost_total` (sem conversão binária de valores monetários). A referência de cobrança usa o mesmo namespace fal para os dois modelos; o digest de evidência vincula bytes, intenção, escopo, janela e teto. Apenas custos inteiros em micro-USD têm representação exata no contrato atual de revisão; sub-micro mantém nano-USD e sinaliza revisão de precisão, com teto superior somente para avaliação de risco. Nenhum resultado autoriza registro: `sourceAuthenticated=false`, `canRecordReview=false` sempre. A origem da captura e escopo devem ser autenticados por aquisição independente e o contexto deve vir de despacho persistido, não de entrada pública. Não há integração de rede, rota pública, credencial, alteração de ledger ou geração. Confirmar comportamento real da API (inclusive aliases, cursor, cardinalidade e representação numérica) antes de ativar. Ajustes múltiplos e Grok permanecem sob conciliação independente. Referência: [contrato oficial](https://fal.ai/docs/platform-apis/v1/models/billing-events).

## Transporte preparado de leitura fal (29/12/2026)

`createPreparedFalBillingRead` é administrativo, server-only e não registrado em runtime. O modo disabled não lê credenciais nem rede. O modo isolated-read-only recebe apenas uma credencial cujo preset declarado é BILLING e cujo digest de escopo coincide com o contexto de despacho, a autorização por contexto imutável e o transporte explícito. O [contrato de autenticação oficial](https://fal.ai/docs/api-reference/platform-apis/authentication) especifica o cabeçalho Authorization: Key e permissões de faturamento; o preset BILLING inclui billing:usage:read, auth:keys:read e account:users:read no endpoint. Não usar chave FULL ou chave de geração; o rótulo local não comprova permissões reais, identidade da conta ou titularidade. Nenhuma chave é configurada neste incremento. O GET é construído exclusivamente pelo descritor anterior; não aceita URL arbitrária, não segue redirecionamento e não transmite cookies, referrer ou corpo. A resposta deve ser HTTP 200, URL exata e mídia application/json; tamanho limitado em stream (64 KiB/página), um deadline de 10 s incluindo autorização e toda paginação, abort e ausência de retentativas. Cada página passa pelo mesmo parser estrito e valida eventos antes de buscar cursor seguinte; múltiplos eventos, cadeia incompleta ou resposta inválida bloqueiam. A análise final reutiliza o adaptador offline sobre os bytes exatos temporários. O digest não é recibo assinado nem prova da fonte; sourceAuthenticated e canRecordReview permanecem false em todos os resultados, não persistir cobrança automaticamente. Nenhuma rota, fetch padrão, scheduler ou integração de banco foi criada. Os testes são inteiramente sintéticos, inclusive a URL da Response. A aquisição real exige confirmação administrativa de conta/escopo, autorização vinculada ao registro durável, transporte TLS confiável e custódia privada dos bytes originais; módulo atual não retém corpos ou credenciais em saída/logs. Limites são conservadores e não SLA. Não há teste de rede, compra ou alteração de hospedagem autorizada por este documento.
