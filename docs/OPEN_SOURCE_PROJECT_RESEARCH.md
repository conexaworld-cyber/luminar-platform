# Pesquisa GitHub — projetos open source para a Luminar

**Data da pesquisa:** 19/12/2026  
**Escopo:** Shopee Seller + Shopee Afiliado, com expansão futura após o lançamento.  
**Resultado:** mais de 100 repositórios/candidatos foram encontrados em buscas por áreas; 45 foram mantidos nesta lista curta por relação plausível com o produto. Isso não significa que 45 devam ser instalados ou incorporados.

## Conclusão executiva

A Luminar não precisa virar um agregador de projetos open source. A prioridade é aproveitar componentes pequenos e confiáveis onde reduzam custo, prazo ou risco, sem duplicar o stack atual.

### Prioridade imediata — lançamento Shopee

1. **Shopee Seller SDK e contratos:** revisar o SDK TypeScript comunitário e comparar cada operação com a documentação oficial Shopee Open Platform. Usá-lo como candidato, não como fonte de verdade; o Seller precisa de Partner ID/Key, OAuth e permissão próprios.
2. **Testes sem credenciais reais:** usar um mock de Open Platform como inspiração para testes locais de OAuth, produtos, pedidos, estoque e webhooks, mas substituir fixtures por esquemas oficiais conferidos. Não usar respostas fictícias em produção.
3. **Fotos de produto:** considerar Sharp para resize, conversão e otimização server-side, caso a experiência atual precise disso.
4. **Importação Seller:** o catálogo já possui importação CSV. Não substituir automaticamente. Avaliar o componente React Spreadsheet Import somente se testes com clientes mostrarem que mapeamento de colunas e correção visual de erros reduzem trabalho.
5. **Fila e automação:** manter Supabase Queues/Workers e n8n que já fazem parte do stack. Não instalar outro motor de filas/workflows antes de haver um gargalo medido.

### Prioridade após o primeiro lançamento

- **Conteúdo de afiliado:** rembg para remover fundo, Editly/FFmpeg para montagem de vídeo por templates e, quando houver capacidade de processamento própria, estudar ComfyUI em serviço separado com revisão de GPL/modelos.
- **Qualidade e custo de IA:** Langfuse para tracing, avaliação e custo por geração, quando os fluxos de imagem/vídeo estiverem em uso real.
- **Uploads grandes:** tus se uploads longos de vídeo apresentarem falhas que o armazenamento atual não resolve.
- **Busca:** Meilisearch ou Typesense apenas quando Postgres deixar de atender à busca de catálogo; escolher um, não vários. Qdrant só quando houver dados e caso de uso real para busca vetorial/recomendação.

## Lista curta — 45 projetos encontrados

Legenda:
- **A — candidato a integração:** potencial técnico real, condicionado a teste de compatibilidade, segurança e licença.
- **B — biblioteca/utilitário:** usar uma peça específica, não a aplicação inteira.
- **C — referência:** estudar ideias/arquitetura, sem incorporar agora.
- **D — evitar/deferir:** risco de licença, fragilidade, escopo duplicado ou baixa adequação ao lançamento.

### Shopee Seller e Affiliate

| # | Projeto | Utilidade para Luminar | Decisão |
|---:|---|---|---|
| 1 | [congminh1254/shopee-sdk](https://github.com/congminh1254/shopee-sdk) | SDK TypeScript comunitário para Shopee Open Platform v2; README lista produtos, pedidos, logística, OAuth, webhooks, Ads e AMS. A licença no repositório é MIT. | **A/C** — candidato de referência para Seller e módulos AMS. Fazer diff de endpoints/assinatura com a documentação Shopee atual; não substituir o cliente Affiliate GraphQL próprio sem validação. |
| 2 | [trungdangtapcode/shopee-open-platform-mock](https://github.com/trungdangtapcode/shopee-open-platform-mock) | Mock server, SDK TypeScript/Python e schemas para testes locais de Open Platform. | **C** — útil para desenho de fixtures/contratos. O README declara 455 schemas; confirmar cada um com a documentação oficial. Não foi encontrado arquivo de licença no nível raiz durante esta revisão: não copiar código antes de esclarecer direitos. |
| 3 | [potatoaey18/shopee-mock](https://github.com/potatoaey18/shopee-mock) | Mock básico de OAuth, produtos, pedidos e logística. | **C/D** — apenas referência para testes descartáveis. O README diz que o modo demo aceita assinaturas sem verificar; nunca usar como implementação de autenticação real. |
| 4 | [lkloon123/shopee-api](https://github.com/lkloon123/shopee-api) | Wrapper Node antigo para Partner API, OAuth e assinatura. | **C/D** — referência histórica; não usar sem validar compatibilidade com a versão atual da API. |
| 5 | [JimCurryWang/python-shopee](https://github.com/JimCurryWang/python-shopee) | Cliente Python para geração antiga da Partner API; README descreve endpoints e exemplos de 2018. | **D** — legado; não integrar ao runtime Next.js nem usar como contrato atual. |

### APIs de outros marketplaces — não entram no primeiro release

| # | Projeto | Utilidade futura | Decisão |
|---:|---|---|---|
| 6 | [bizon/selling-partner-api-sdk](https://github.com/bizon/selling-partner-api-sdk) | SDK TypeScript tipado para Amazon Selling Partner API (Seller), com clients modulares, rate limits e sandbox. | **C** — referência para Amazon Seller no futuro; não é a Creators API de afiliados e não serve ao lançamento Shopee. |
| 7 | [ryanschiang/amazon-creators-api](https://github.com/ryanschiang/amazon-creators-api) | Wrapper TypeScript não oficial para Amazon Creators API. | **C/D** — só investigar quando a conta Amazon Associates estiver qualificada; confirmar versões, licença, manutenção e documentação oficial. |
| 8 | [NangoHQ/nango](https://github.com/NangoHQ/nango) | Gerenciamento de OAuth, refresh tokens e integrações de terceiros. | **D/C** — a licença é Elastic License 2.0 e restringe disponibilizar funcionalidades substanciais como serviço gerenciado. Não integrar à plataforma SaaS sem avaliação jurídica/licença comercial. |

### Automação e trabalhos assíncronos

| # | Projeto | Utilidade | Decisão |
|---:|---|---|---|
| 9 | [triggerdotdev/trigger.dev](https://github.com/triggerdotdev/trigger.dev) | Jobs duráveis, retries e workflows TypeScript para vídeo/IA demorados; Apache 2.0. | **A — futuro** — alternativa se Supabase Queues/Workers não atenderem jobs longos. Não rodar junto com outro motor sem necessidade. |
| 10 | [inngest/inngest](https://github.com/inngest/inngest) | Workflows event-driven e funções com retry para Next.js. | **C** — comparar com Trigger.dev, mas escolher no máximo um motor adicional. |
| 11 | [graphile/worker](https://github.com/graphile/worker) | Fila PostgreSQL-backed em Node.js. | **C** — alternativa técnica de fila; hoje seria redundante com Supabase Queues. |
| 12 | [n8n-io/n8n](https://github.com/n8n-io/n8n) | Automação interna de operações e integrações. | **A — uso interno** — já está na stack. A licença Sustainable Use não é OSI open source; editor/workflow configurável para clientes ou white-label pode exigir licença comercial. |
| 13 | [Activepieces/activepieces](https://github.com/Activepieces/activepieces) | Automação low-code, conectores e fluxos. | **C/D** — core MIT, mas diretórios Enterprise têm licença própria. Avaliar como automação interna; não incorporar editor ao SaaS sem revisar limites comerciais. |

### Catálogo, produto e PIM

| # | Projeto | Utilidade | Decisão |
|---:|---|---|---|
| 14 | [unopim/unopim](https://github.com/unopim/unopim) | PIM/DAM, atributos, famílias, mídia, enriquecimento, import/export e publicação multicanal; licença MIT. | **C — referência forte** para evolução do Catálogo Seller. A plataforma é Laravel; não duplicar todo o backend Next.js/Supabase. |
| 15 | [pimcore/pimcore](https://github.com/pimcore/pimcore) | PIM, DAM e gestão de dados empresariais. | **C** — referência para atributos/variantes e conteúdo rico; avaliar licenças por módulo antes de qualquer adoção. |
| 16 | [atrocore/atropim](https://github.com/atrocore/atropim) | Gestão de informação de produto e enriquecimento de catálogo. | **C** — estudar modelagem; não adicionar outra aplicação PIM no lançamento. |

### Imagem, vídeo e conteúdo de afiliado

| # | Projeto | Utilidade | Decisão |
|---:|---|---|---|
| 17 | [lovell/sharp](https://github.com/lovell/sharp) | Processamento rápido de imagens em Node: resize, crop e conversões; Apache 2.0. | **A/B** — boa biblioteca para otimizar imagens de produto e thumbnails, conforme necessidade do fluxo atual. |
| 18 | [danielgatis/rembg](https://github.com/danielgatis/rembg) | Remoção de fundo de imagem; MIT. | **A — futuro** — recurso útil para fotos de produtos. Validar licença dos modelos/weights separadamente e medir custo de CPU/GPU. |
| 19 | [Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI) | Pipeline visual modular para geração/edição de imagem, vídeo e outros conteúdos. | **C/D** — GPL-3.0; estudar execução como serviço isolado e cumprir obrigações de distribuição/derivação. Modelos têm licenças próprias. Não embutir diretamente no core proprietário sem análise jurídica. |
| 20 | [mifi/editly](https://github.com/mifi/editly) | Montagem de vídeo por configuração/CLI em Node com FFmpeg; MIT. | **A — futuro** — candidato para templates de vídeos curtos de afiliado, após validar qualidade, duração e formatos Shopee Video. |
| 21 | [FFmpeg/FFmpeg](https://github.com/FFmpeg/FFmpeg) | Codificação, corte, composição, áudio e conversão de vídeo. | **B — infraestrutura** — verificar se o build distribuído é LGPL ou GPL e a licença de codecs antes de usar em serviço comercial. |
| 22 | [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | Geração de vídeo programática em React. | **C/D** — licença comercial especial: a elegibilidade gratuita depende do tamanho da organização; conferir termos atuais e contratar licença se necessário antes do uso comercial. |
| 23 | [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) | Transcrição/legendas de áudio com execução local; MIT. | **B — futuro** — útil para gerar legendas e texto de vídeos; validar direitos dos modelos e custo de processamento. |
| 24 | [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) | Transcrição eficiente via CTranslate2; MIT. | **B — futuro** — alternativa a whisper.cpp para worker Python/GPU. Escolher apenas uma implementação após benchmark. |

### Importação, upload e planilhas

| # | Projeto | Utilidade | Decisão |
|---:|---|---|---|
| 25 | [UgnisSoftware/react-spreadsheet-import](https://github.com/UgnisSoftware/react-spreadsheet-import) | UI de importação XLS/XLSX/CSV, mapeamento de colunas, preview e validação; MIT. | **A/B** — testar com clientes Seller se for necessário importar planilhas com cabeçalhos variados. A Luminar já tem CSV; não substituir sem ganho demonstrado. |
| 26 | [mholt/PapaParse](https://github.com/mholt/PapaParse) | Parser CSV com streaming e suporte a arquivos grandes; MIT. | **B** — opção leve caso o parser atual tenha problemas de memória/performance. |
| 27 | [exceljs/exceljs](https://github.com/exceljs/exceljs) | Ler e gerar arquivos XLSX; MIT. | **B — futuro** — útil se clientes pedirem Excel além de CSV. |
| 28 | [tus/tus-node-server](https://github.com/tus/tus-node-server) | Upload HTTP retomável, com armazenamento local/S3/GCS/Azure; MIT. | **A — futuro** — considerar para vídeos longos que falham em conexão instável; não precisa entrar antes do upload atual mostrar essa limitação. |
| 29 | [transloadit/uppy](https://github.com/transloadit/uppy) | Componentes e fluxo de upload com progresso, retomada e plugins. | **B** — referência/cliente para o protocolo tus; integrar apenas se a tela de mídia precisar de upload mais rico. |

### Busca, descoberta e recomendação

| # | Projeto | Utilidade | Decisão |
|---:|---|---|---|
| 30 | [meilisearch/meilisearch](https://github.com/meilisearch/meilisearch) | Busca textual, híbrida e tolerante a erros em catálogos. | **A — futuro** — adotar somente quando Postgres não resolver a escala/qualidade da busca. Licença mista: partes MIT, OpenLDAP e Business Source License 1.1; revisar módulos usados. |
| 31 | [qdrant/qdrant](https://github.com/qdrant/qdrant) | Busca vetorial para similaridade de produtos e embeddings; Apache 2.0. | **C — futuro** — só quando houver dataset e caso de uso validado para busca semântica/recomendação. |
| 32 | [typesense/typesense](https://github.com/typesense/typesense) | Busca full-text e facetada, opção a Meilisearch. | **C** — comparar em benchmark se o catálogo crescer; não operar Meilisearch e Typesense em paralelo sem motivo. |
| 33 | [RUCAIBox/RecBole](https://github.com/RUCAIBox/RecBole) | Framework para testar algoritmos de recomendação. | **C** — pesquisa futura após acumular histórico de cliques, conversões e vendas; hoje score simples e explicável é mais adequado. |

### IA, qualidade e experimentação

| # | Projeto | Utilidade | Decisão |
|---:|---|---|---|
| 34 | [langfuse/langfuse](https://github.com/langfuse/langfuse) | Tracing, avaliação e custo de aplicações LLM; MIT fora dos diretórios Enterprise. | **A — futuro** — integrar ao pipeline de imagem/vídeo quando começarmos a medir custo, latência, prompts e qualidade por cliente. |
| 35 | [growthbook/growthbook](https://github.com/growthbook/growthbook) | Feature flags e experimentos; core MIT e diretórios Enterprise com licença própria. | **C** — útil para rollout/A-B quando houver tráfego suficiente; as flags atuais bastam para o lançamento. |
| 36 | [promptfoo/promptfoo](https://github.com/promptfoo/promptfoo) | Testes e avaliações de prompts/modelos. | **B — futuro** — usar em CI dos prompts de imagem/vídeo quando critérios de qualidade estiverem definidos. |
| 37 | [open-telemetry/opentelemetry-js](https://github.com/open-telemetry/opentelemetry-js) | Instrumentação distribuída e telemetria; Apache 2.0. | **B** — padrão aberto para traces se Sentry/Langfuse não cobrirem uma necessidade real. |
| 38 | [metabase/metabase](https://github.com/metabase/metabase) | Dashboards e exploração SQL interna. | **C/D** — AGPL/core e oferta comercial; usar apenas internamente com revisão de licença, sem embutir na experiência multi-tenant. |

### Marketing, suporte, CRM e links

| # | Projeto | Utilidade | Decisão |
|---:|---|---|---|
| 39 | [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) | Agendamento/publicação em redes sociais; AGPL-3.0. | **C/D** — estudar UX, mas não embutir em SaaS fechado sem revisão/licença comercial e aprovação das APIs de cada rede. |
| 40 | [inovector/mixpost](https://github.com/inovector/mixpost) | Gestão e agendamento de redes; edição Lite com AGPL-3.0 e edições comerciais. | **C/D** — referência de produto, não integração direta sem licença apropriada. |
| 41 | [chatwoot/chatwoot](https://github.com/chatwoot/chatwoot) | Inbox de suporte, chat e gestão de conversas; MIT fora de diretórios Enterprise. | **A — operação interna futura** — considerar quando o volume de suporte justificar uma caixa compartilhada. Não é prioridade de lançamento. |
| 42 | [twentyhq/twenty](https://github.com/twentyhq/twenty) | CRM moderno para gestão comercial e relacionamento. | **C** — possível CRM interno para equipe de sucesso do cliente; não é módulo a ser colocado dentro do produto agora. |
| 43 | [shlinkio/shlink](https://github.com/shlinkio/shlink) | Serviço self-hosted de links curtos e métricas de clique. | **C/D** — só considerar para links próprios; não interpor redirecionador em link de afiliado sem confirmar regras Shopee e preservação da atribuição. |
| 44 | [YOURLS/YOURLS](https://github.com/YOURLS/YOURLS) | Encurtador de URL self-hosted; MIT. | **C/D** — mesma ressalva: link de afiliado deve preservar o destino/rastreamento oficial da Shopee. |
| 45 | [payloadcms/payload](https://github.com/payloadcms/payload) | CMS TypeScript/Next.js para documentação, conteúdo e páginas administráveis; MIT. | **B — futuro** — pode servir à central de ajuda e tutoriais; hoje não é requisito de lançamento. |

## O que eu integraria de verdade — ordem recomendada

| Ordem | Projeto/área | Por que agora/depois | Decisão |
|---:|---|---|---|
| 1 | SDK Shopee Open Platform + testes com mock | Acelera a construção/validação da API Seller sem misturar Seller com Affiliate. | Revisar primeiro; nenhuma adoção cega. |
| 2 | Sharp | Otimização de fotos e thumbnails, baixo acoplamento ao restante do stack. | Candidato para integração pequena. |
| 3 | Importação planilhas | O catálogo já importa CSV; só acrescentar mapeamento XLSX/preview se clientes pedirem. | Validar com pilotos. |
| 4 | Editly + FFmpeg | Automatizar montagem de vídeos curtos em templates para afiliados. | Pós-launch; prova técnica e licença dos builds. |
| 5 | rembg | Recortar produto/fundo para criativos. | Pós-launch; validar custo e licença dos modelos. |
| 6 | Langfuse | Medir custo, latência e qualidade do Grok/MiniMax e demais geradores. | Quando a geração entrar em produção. |
| 7 | Trigger.dev ou Inngest | Jobs longos e retries para renderização de vídeos. | Só se Supabase Queues/Workers mostrar limitação; escolher um. |
| 8 | tus/Uppy | Upload retomável de vídeos/fotos. | Quando houver evidência de falhas em arquivos grandes. |

## Projetos que não devemos importar agora

- **Plataformas e-commerce completas** (Medusa, Saleor, Spree, Magento, Bagisto, ERPNext, Odoo): duplicariam produto e aumentariam muito a infraestrutura. Estudar padrões, não instalar.
- **Automação por cookies/UI de marketplace** (ex.: LUNO Automation): frágil para SaaS multi-tenant, depende de sessão/cookies e seletores de páginas, e não substitui APIs autorizadas. Não copiar cookies nem automatizar login de clientes.
- **Scrapers e endpoints não documentados**: não usar para contornar ausência de API oficial. No lançamento, nada de scraping do catálogo/concorrência.
- **Postiz/Mixpost/ComfyUI e ferramentas AGPL/GPL**: não incorporar no core proprietário sem análise jurídica e isolamento arquitetural. A licença do software e a licença dos modelos, codecs e assets são camadas distintas.
- **Nango**: Elastic License 2.0 restringe oferecer funcionalidades substanciais como serviço hospedado/gerenciado; não adotar como parte da plataforma SaaS sem licença comercial específica.
- **Meilisearch**: não presumir que todo o repositório é MIT; verificar módulos Enterprise e dependências sob BSL/OpenLDAP.

## Regras para qualquer integração

1. A documentação/API oficial do marketplace prevalece sobre qualquer SDK comunitário.
2. Conferir licença do repositório, dependências, modelos/weights, codecs e assets antes de incorporar.
3. Avaliar manutenção, releases, vulnerabilidades, dependências e testes.
4. Integrar em módulos isolados, sem entregar credenciais de clientes a automações de terceiros.
5. Preservar tenant/workspace isolation, RLS, idempotência, rate limit, logging sanitizado e trilha de auditoria.
6. Medir custo operacional e impacto no tempo de lançamento antes de escolher uma nova dependência.
7. Shopee é o único marketplace habilitado no primeiro lançamento; os demais permanecem “Em breve” e bloqueados.

## Referências oficiais de licenças e avisos

- [Shopee Open Platform](https://open.shopee.com/) — fonte de verdade para Seller/Open Platform.
- [Shopee Affiliate Open API](https://open-api.affiliate.shopee.com.br/) — fonte de verdade para Affiliate API e GraphQL Explorer autenticado.
- [n8n license FAQ](https://docs.n8n.io/sustainable-use-license/) — limites da Sustainable Use License.
- [ComfyUI GPL-3.0](https://github.com/Comfy-Org/ComfyUI/blob/master/LICENSE).
- [Remotion licensing](https://www.remotion.dev/license).
- [Nango Elastic License](https://github.com/NangoHQ/nango/blob/master/LICENSE).
- [Postiz AGPL-3.0](https://github.com/gitroomhq/postiz-app/blob/main/LICENSE).
- [Mixpost AGPL-3.0](https://github.com/inovector/mixpost/blob/main/LICENSE).
- [Chatwoot license](https://github.com/chatwoot/chatwoot/blob/develop/LICENSE).
- [Langfuse license](https://github.com/langfuse/langfuse/blob/main/LICENSE).
