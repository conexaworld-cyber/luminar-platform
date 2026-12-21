# Contrato interno de jobs de mídia — Shopee Afiliado

Status: implementação pura e testes; nenhum endpoint, tabela, job real, modelo ou cobrança habilitado.

## Entrada e isolamento
- Pedido estrito: uma imagem ou um vídeo, nome do produto e benefício não vazios, canal editorial e chave de idempotência; variante de vídeo restrita ao catálogo técnico existente (grok_lite/minimax, ainda não escolhidos ou habilitados comercialmente).
- Vídeo: saída pretendida de 8 segundos em 9:16; nenhuma garantia de capacidade do provedor até validação. Dimensões de imagem, formato final, upload e direitos/consentimento ficam pendentes.
- Workspace e titular vêm de contexto autenticado e autorizado, nunca do pedido. A função pura não concede permissão; o coordenador deve validar identidade confirmada, consentimentos, membership, role, entitlement, gate, limite e política antes de criar job ou reservar.
- O mesmo escopo/chave gera a mesma chave de reserva. Fingerprint do conteúdo normalizado inclui formato e variante. Replay idêntico retorna job original; fingerprint diferente é conflito, inclusive após terminal. Não reenviar para outro provedor automaticamente. Não incluir preços/saldos/chaves/modelos arbitrários nem consultar URLs fornecidas pelo cliente.

## Estados e comprovantes
pending_reservation → reserved → dispatching → processing → capture_pending → succeeded.
- A reserva rejeitada de forma definitiva termina failed sem débito. Resultado de reserva incerto permanece pending_reservation até reconciliação.
- Claim persistido de despacho é requisito anterior à chamada externa. Timeout ou perda de confirmação no despacho/processamento passa a reconciliation_required, sem novo despacho nem liberação automática.
- Somente evidência confiável de resultado armazenado em área privada permite capture_pending; somente captura confirmada da reserva original permite succeeded. Não disponibilizar ativo ao usuário antes de captura.
- Antes do despacho, reserved pode cancelar. Após despacho, falha/cancelamento exigem evidência de que não há saída. Segue release_pending até estorno confirmado da reserva original; só então failed/cancelled.
- Eventos privados vinculados à chave e revisão do job; eventos antigos, de outro job, comprovante inválido ou transição ilegal são rejeitados. O reducer não autentica webhooks, verifica comprovantes externos nem persiste nada.

## Próximo incremento obrigatório (somente ambiente local)
1. Persistência privativa com unicidade por escopo/chave, comparação de fingerprint, versão e compare-and-swap; insert-or-read atômico, autorização e reserva vinculados à mesma transação; confirmar idempotência do ledger e não expor RPC de reserva direta a novas chamadas de cliente.
2. Outbox/claim duráveis, reconciliação com comprovantes verificáveis, locks/lease explícitos; não repetir envio externo quando resultado é desconhecido. Revalidar elegibilidade antes do despacho; se desabilitada, cancelar antes de chamar.
3. Captura/estorno via papel privilegiado com vinculacão a job, reserva, workspace e ativo; idempotência e reconciliação de interrupções entre ledger e status. Testes concorrentes e de isolamento RLS em banco descartável.
4. Upload e armazenamento privado com validação de escopo, conteúdo, tamanho, direitos, retenção e moderação; eventos verificados e deduplicados. Definir dimensões, limites, modelos e custo somente com evidência real. Sem lançamento, preço ativo ou chamadas externas antes de autorização.
