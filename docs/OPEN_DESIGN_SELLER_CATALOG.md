# Open Design — Catálogo de Produtos (Luminar Seller)

## Objetivo

Criar um ponto único para localizar e organizar produtos de uma operação Seller, com busca e filtros progressivos, sem presumir que os marketplaces estão conectados ou que seus dados foram importados.

## Princípio de produto

Um catálogo claro, com origem de dados sempre identificada.

## Estrutura da primeira entrega

- Navegação compartilhada do Luminar Core.
- Cabeçalho de catálogo com objetivo e estado de preparação.
- Aviso explícito quando não há marketplace conectado.
- Busca por nome ou SKU.
- Filtro por marketplace.
- Filtro por estado do produto (ativo/inativo).
- Limpeza dos filtros.
- Estado vazio diferente de busca sem resultados.
- Link contextual para a área de marketplaces.

## Limites deliberados

- Não inserir produtos fictícios ou dados de demonstração.
- Não inferir que a integração está ativa pela simples presença de um marketplace no catálogo.
- Não criar operações de edição, publicação, exclusão ou sincronização sem backend autorizado.
- Não persistir dados temporários no browser.
- A camada de domínio de filtragem é pura e pode ser conectada a uma fonte real posteriormente.
- A primeira entrega não faz consultas ao Supabase nem a APIs de marketplace.

## Evolução futura

1. Definir o modelo de produto canônico e os campos específicos de cada canal.
2. Criar os vínculos entre produto canônico, anúncio e conexão do marketplace.
3. Projetar RLS e isolamento por workspace.
4. Implementar importação/sincronização idempotente por conector oficial.
5. Acrescentar origem, última sincronização, divergências e ações suportadas por canal.
6. Validar importação, atualização, duplicidade e falhas por testes de contrato.

## Critérios de aceite

- [x] O catálogo tem rota própria dentro do Seller.
- [x] A navegação indica corretamente a seção ativa.
- [x] A busca filtra por nome e SKU na camada de domínio.
- [x] Filtros de marketplace e status podem ser combinados.
- [x] Limpeza de filtros restaura o estado inicial.
- [x] Estado vazio distingue catálogo sem dados de busca sem correspondência.
- [x] A interface não contém produtos ou números fictícios.
- [x] E2E cobre desktop, mobile e filtros.
- [ ] Backend e conectores oficiais serão implementados em incremento próprio.
