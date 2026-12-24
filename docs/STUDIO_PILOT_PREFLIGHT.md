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
