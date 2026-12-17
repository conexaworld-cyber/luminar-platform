# Plano ECC — Catálogo de Produtos do Seller

## Descoberta

O hub Seller já tem uma estrutura de workspace, mas ainda não possui conectores comerciais ativos. Portanto, a primeira entrega do catálogo estabelece a experiência e o contrato de filtragem sem simular produtos nem executar operações remotas.

## Escopo implementado

- Integrar a rota de Garimpo Shopee ao shell compartilhado do Afiliado.
- Corrigir estado ativo da navegação por seção/rota.
- Criar a rota /seller/products.
- Criar busca por nome/SKU, filtro por marketplace e filtro por status.
- Separar estado de catálogo sem dados e estado de filtro sem correspondência.
- Manter o catálogo vazio até uma fonte legítima ser conectada.
- Testes unitários da filtragem e E2E desktop/mobile.
- Atualizar Open Design e roadmap.

## Fora do escopo desta entrega

- Conectar contas ou armazenar credenciais de marketplace.
- Criar ou editar produtos reais.
- Importar, publicar, atualizar ou excluir anúncios.
- Criar tabelas de produto no banco sem modelo canônico e revisão de tenancy/RLS.
- Exibir produtos fictícios.
- Ativar Auth, alterar o Supabase live ou realizar deploy.

## Critérios de validação

1. TypeScript e ESLint sem erros.
2. Testes unitários cobrem busca, combinação de filtros e ausência de resultados.
3. Build de produção concluído.
4. E2E confirma navegação entre hubs, shell do Garimpo, acesso ao catálogo e responsividade.
5. A UI deixa explícito que o catálogo não recebe dados até que haja conector autorizado.

## Próximos gates técnicos

- Discovery das capacidades e permissões oficiais dos conectores Seller.
- Modelo de produto canônico e relacionamento anúncio/canal/workspace.
- Migrações com RLS e testes pgTAP.
- Importação idempotente, sincronização e observabilidade.
