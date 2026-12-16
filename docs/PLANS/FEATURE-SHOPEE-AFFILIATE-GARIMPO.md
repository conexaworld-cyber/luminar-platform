# ECC Plan — Garimpo de produtos para Afiliados (Shopee)

- Status: domain contract implemented; provider mapping and visual implementation pending.
- Date: 2026-12-16.
- Scope: first product-design and domain slice for the Affiliate hub.
- Delivery mode: prototype foundations only; no production integration.

## 1. Problem and outcome

Afiliados precisam encontrar produtos com potencial de divulgação, priorizando três dimensões que vieram da definição do produto Luminar:

1. volume de vendas no período informado pela fonte;
2. qualidade da comissão;
3. concorrência entre afiliados que divulgam o produto.

O Garimpo deve tornar essas dimensões comparáveis e explicáveis. Não deve transformar ausência de informação em uma pontuação baixa nem apresentar estimativas como dados oficiais.

## 2. Discovery findings

- A Shopee é o primeiro marketplace previsto para conteúdo e ferramentas do hub Afiliado.
- A autorização/credencial da Shopee Open API ainda não foi confirmada neste incremento.
- A documentação do repositório não comprova quais campos de vendas, comissão ou quantidade de afiliados estarão disponíveis no acesso aprovado.
- Portanto, os sinais deste documento são requisitos internos da Luminar, não uma declaração de que a API da Shopee fornece cada campo.
- Não usar scraping, fontes não autorizadas ou inferência silenciosa para preencher lacunas.

## 3. Scope

### Incluído
- Definir o contrato interno de evidências numéricas com origem e horário de observação.
- Exigir que vendas tenham o período de medição explícito e que comissão fixa tenha moeda explícita.
- Definir a prontidão dos três grupos de sinais do Garimpo.
- Considerar comissão disponível quando ao menos a taxa percentual ou o valor por venda estiver validado.
- Testar valores inválidos, ausência de dados e origem sem proveniência.
- Preparar os estados de UX para integração ausente, dados parciais e dados suficientes.

### Fora deste incremento
- OAuth, conexão de conta ou chamadas à Shopee Open API.
- Coleta de produtos, vendas, comissão ou volume de afiliados.
- Algoritmo de score, pesos, ranking ou recomendação automática.
- Dados demonstrativos em interfaces ou métricas fictícias.
- Geração de imagens/vídeos, billing, créditos ou publicação de conteúdo.
- Implementação visual que substitua ou redesenhe a referência Vallmax aprovada.

## 4. Regras de domínio

- Sinais obrigatórios: vendas no período explicitamente informado, comissão e concorrência de afiliados.
- O período de vendas não é fixado como mês-calendário nem últimos 30 dias até que a fonte e o produto confirmem a semântica.
- Comissão é evidência suficiente quando existe taxa percentual **ou** valor por venda com código de moeda explícito.
- Cada valor válido precisa de horário de observação e origem verificável.
- Origem derivada precisa declarar a regra de derivação.
- Origem de API precisa apontar a referência do endpoint/campo mapeado.
- Valores ausentes, inválidos ou sem proveniência são tratados como indisponíveis.
- Prontidão dos sinais não equivale a potencial alto e não produz score.
- A definição semântica de "concorrência de afiliados" ainda depende do campo que a fonte autorizada realmente disponibilizar.
- Um ranking só poderá ser definido após validar os campos reais disponíveis e aprovar pesos, janela temporal e critérios de desempate.

## 5. Critérios de aceite

- [x] Contrato tipado não confunde valor ausente com zero.
- [x] O contrato valida origem, observação, período de vendas, moeda e domínio básico dos números.
- [x] A prontidão informa quais dimensões estão ausentes.
- [x] Testes unitários cobrem dados completos, parciais e inválidos.
- [ ] Confirmar com a documentação/acesso aprovado da Shopee o mapeamento campo a campo.
- [ ] Aprovar janela de vendas, pesos e regra de ranking.
- [ ] Implementar a interface conforme a referência Vallmax, sem alterações visuais não autorizadas.
- [ ] Implementar integração somente após aprovação de acesso e testes de contrato.

## 6. Plano ECC e qualidade

1. Descoberta: registrar o problema, sinais desejados e lacunas da API.
2. Planejamento: separar contrato de domínio, mapeamento do provedor, UX e integração.
3. Open Design: definir a hierarquia, estados e jornada sem criar um visual concorrente com a referência aprovada.
4. Implementação: contrato puro em TypeScript, sem infraestrutura externa.
5. Validação: TypeScript, ESLint, Vitest e CI; revisar ausência de dados fictícios.
6. Entrega: manter a implementação atrás dos limites de integração pendentes, documentar o que permanece bloqueado.

Nenhum agente ECC externo foi invocado nesta etapa; o plano e os critérios ficam registrados neste arquivo para revisão rastreável.
