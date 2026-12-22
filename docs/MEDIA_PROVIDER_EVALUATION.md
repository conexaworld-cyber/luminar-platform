# Avaliação de motores de mídia — candidatos, não integrados

## Decisão atual — 21/12/2026

A estratégia de vídeo aprovada migra para APIs cloud: [Grok Imagine Video 1.5 Lite](https://docs.x.ai/developers/models/grok-imagine-video-1-5-lite) por padrão e [MiniMax H3 Max via fal](https://fal.ai/models/minimax/h3-max/text-to-video/api) como opção explícita. 8s, 9:16, 480p, sem áudio no piloto texto→vídeo. A duração solicitada não garante a duração entregue; validar bytes antes de captura. Sem fallback automático, sem GPU própria, sem credenciais ou chamadas pagas nesta fase. ComfyUI permanece pesquisa. Evidência de idempotência/lookup, qualidade, moderação, custos, capacidade e privacidade ainda necessária. O restante é histórico da avaliação local.

Data: 21/12/2026. Objetivo: reduzir dependência de APIs pagas e manter Luminar como SaaS independente. Não contratar GPU ou serviços, importar código, modelos ou configurar credenciais nesta etapa.

| Projeto | Papel | Licença/risco | Decisão |
|---|---|---|---|
| [thehiggsfieldai/OpenHiggsfield](https://github.com/thehiggsfieldai/OpenHiggsfield) | Referência de cenas, estimativa, render e montagem de MP4 | MIT declarada; avisos e direitos de assets separados; usa APIs fal/Higgsfield; não implica inferência grátis | Considerar componentes isolados depois de auditoria; preservar UI e Auth da Luminar |
| [wide-trace/open-higgsfield](https://github.com/wide-trace/open-higgsfield) | Referência de modelos, biblioteca e polling | README declara código aberto, mas LICENSE não encontrada na revisão pública; usa credenciais externas e uploads públicos | Não copiar código, assets nem mecanismo de upload público sem licença explícita e revisão |
| [ComfyUI](https://github.com/Comfy-Org/ComfyUI) | Motor de workflows de imagem/vídeo via worker separado | Revisar licença do motor, pesos e cada node; nós de terceiros são código executável | Primeiro candidato de execução própria, API restrita à rede privada |
| [FLUX.1 Schnell](https://huggingface.co/black-forest-labs/FLUX.1-schnell) | Candidato imagem texto→imagem | Model card declara Apache-2.0 comercial; revisar qualidade e uso aceitável | Testar amostra sintética e fidelidade a produto, não ativar |
| [Wan2.2](https://github.com/Wan-Video/Wan2.2) | Candidato vídeo | Conferir licença de código, pesos exatos, hardware, geração vertical e duração antes de adotar | Testar somente ambiente próprio/dedicado |

## Integração proposta

Studio Luminar → autorização, reserva e job (já propostos) → claim → registro interno de despacho com provider/request ID único e vínculo ao job → motor isolado (ComfyUI local ou adaptador API autorizado) → verificação por consulta autenticada → artefato privado imutável + hash + decoder + política → comprovante SQL → captura/estorno idempotente → biblioteca acessível apenas após captura. Callback é gatilho de consulta; nunca autoridade para cobrar. A execução pode ser local em máquina Windows com GPU compatível, sem exigir servidor GPU contratado para a primeira prova técnica. Medir latência, VRAM, consumo energético, disco, qualidade, custo por saída válida e capacidade simultânea antes de definir preços. Código aberto não elimina custos computacionais ou de operação.

Não alterar variantes comerciais existentes, preços, gates ou direitos de acesso até escolha e autorização. Só imagem/vídeo Shopee Afiliado consomem créditos; nenhum outro fluxo muda. Sem provedor externo nem auto-fallback após timeout, sem download de URL enviada pelo cliente. Futura implementação precisa de allowlist de destino e proteção SSRF, limite de tempo/bytes/recursos, autenticação do worker, fixação de commits/pesos e dependências, revisão de licença e vulnerabilidades, verificação de direitos e moderação, isolamento multitenant, armazenamento privado e política de retenção. O verificador desta etapa apenas define contrato e testa os controles entre portas confiáveis sintéticas; não prova saída real nem autenticação remota.


## Piloto aprovado — 21/12/2026

- Imagem: FLUX.1 Schnell (12B, pesos originais Apache-2.0, quatro passos como configuração inicial) [model card oficial](https://huggingface.co/black-forest-labs/FLUX.1-schnell); [exemplos ComfyUI](https://comfyanonymous.github.io/ComfyUI_examples/flux/).
- Vídeo: Wan2.2 TI2V 5B (Apache-2.0 declarada no [model card oficial](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B)). [Guia ComfyUI](https://docs.comfy.org/tutorials/video/wan/wan2_2) lista os três arquivos do perfil e offloading; [repo Wan](https://github.com/Wan-Video/Wan2.2) demonstra 24 GiB VRAM em sua configuração oficial. Não confundir com desempenho em GPU menor; testar e medir. Cada componente auxiliar e variante quantizada precisa de revisão própria.
- Diagnóstico sem modelos instalados: com ComfyUI já iniciado na mesma máquina, somente loopback, executar do root (`npm ci`, Node 22+):
  `node --conditions=react-server --experimental-strip-types scripts/comfy-preflight.mjs 8188`
  A porta é configurável apenas pelo operador. Saída JSON sanitizada de inventário, exit 2 se indisponível, GPU não reportada ou inventário incompleto. Não há inferência verificada nem aprovação de implantação, mesmo com exit 0. Revisar [rotas oficiais](https://docs.comfy.org/development/comfyui-server/comms_routes).
- Benchmark inicial proposto (não executado): imagem 576×1024, quatro steps; vídeo 576×1024, 24 fps, saída exata de 192 frames (8s); investigar comprimento latente candidato 193 e normalização auditada para 192, sem duplicar frames artificialmente. Usar 3 produtos fictícios, prompts fixos e 3 seeds por caso, repetir com GPU aquecida; medir tempo de fila e inferência, RAM/VRAM pico, energia medida (quando disponível), saída válida, falhas, fidelidade/preservação visual e custo por saída aprovada. Não criar cobrança ou reserva real nesse benchmark. A duração final, qualidade, versão, exatidão dos artefatos e custo não estão comprovados. Sem instalação de modelos até ambiente adequado e auditoria dos pesos, dependências e licença.
