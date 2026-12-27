# Cache persistente do Garimpo público — 27/12/2026

## Decisão

Aproveitar `supabase/proposals/garimpo_catalog_cache.sql`, antes restrita ao piloto, sem misturar dados, credenciais ou histórico de atribuição. O cache é somente uma aceleração das ofertas oficiais, não uma nova fonte de comissões ou catálogo de afiliados.

- Requer o gate da busca oficial, catálogo público, **`LUMINAR_AFFILIATE_PUBLIC_CACHE_RELEASED=true`** e ambiente production/preview. A flag é desligada por padrão. Piloto conserva namespace anterior.
- Cada acesso valida sessão confirmada, aceites vigentes, workspace pessoal próprio, suspensão e limite da própria conta antes de ler cache. Sem preço, reserva ou débito de créditos.
- Destaques oficiais sem atribuição podem ser reaproveitados por contas autorizadas; buscas por texto ficam segregadas por usuário/workspace. Hash SHA-256 com namespace, AppID, Vercel env e contrato exato de consulta/página. Nenhum identificador de conta, chave, termo original ou link atribuído é persistido no payload. O termo fica apenas no material transitório do digest de pesquisa da própria conta.
- Armazena exclusivamente ofertas normalizadas válidas da API oficial; não guarda resultado vazio, falha, parceiro, link pessoal nem dados fictícios. Mantém 50/10 por página conforme contrato negociado, limite de 50 páginas, relevância e deduplicação oficiais. Permanece o mesmo fallback de tamanho da API.
- Leitura fresca por 5 minutos; entre 5 min e 24 h apenas em erro transitório autorizado, nunca após recusa, configuração inválida, quota ou throttling. Preserva `fetchedAt` original visível no painel e indica cache/stale. Não apresenta valor salvo como atualização atual.
- RLS no schema privado; nenhum grant de tabela, anon/authenticated sem execução dos wrappers; serviço servidor somente. SQL usa lock transacional curto apenas na persistência, sem rede nele, capacidade 100 linhas, até 512 KiB de JSON por linha, rejeita conteúdo inválido básico e sobrescrita antiga. Limite inicial conservador para evitar crescimento sem teto. Não garante um cache quente para todas as buscas nem tamanho exato de página se o provedor reduzir ou filtrar.
- Expiração de leitura é estrita de 24 h. A proposta remove fisicamente registros vencidos nas escritas; sem escritas essa limpeza é oportunista, não um SLA de exclusão. Antes de habilitar em produção, confirmar política autorizada de retenção e procedimento de expurgo programado compatível. Não configurar serviço pago ou cron externo automaticamente.
- Falha da camada de armazenamento é tratada como miss; consulta oficial e quotas continuam normais. Não habilita Lomadee, geração de links individuais ou mídia; nenhum custo externo autorizado.

## Validação e promoção

Quality verifica duas contas, quota anterior ao cache, separação de pesquisa/ambiente/credencial, acesso stale, recusa, expiração e falha da camada. Database Tests aplica a proposta somente na stack descartável e testa grants, RLS, expiração, ordem de escrita e capacidade. Após testes, instalação somente no projeto dedicado da Luminar, nunca no compartilhado conexa.IA. Conferir histórico da migration canônica e grants read-only. Ativação da flag exige direito de retenção confirmado, limpeza operacional definida e validação real em sessão legítima. Não copiar AppID/segredo de produção para preview. Rollback funcional: desligar flag; banco não é removido sem autorização.

Sem alteração de UI, links, cobrança ou provedor secundário.
