# Avaliação de motores de mídia — candidatos, não integrados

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
