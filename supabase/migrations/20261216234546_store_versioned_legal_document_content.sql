alter table public.legal_document_versions
  add column content_text text not null default '';

update public.legal_document_versions
set content_text = $terms$TERMOS DE USO — MINUTA INTERNA DA LUMINAR

STATUS: RASCUNHO. NÃO PUBLICAR E NÃO UTILIZAR COMO CONTRATO.
VERSÃO DE TRABALHO: 2026.12-draft.1
DATA DA MINUTA: 16 de dezembro de 2026.

Esta minuta é um roteiro de elaboração, não um conjunto de termos jurídicos válidos. O cadastro real permanece desabilitado até que a versão final seja preenchida, revisada e aprovada por assessoria jurídica.

1. IDENTIFICAÇÃO DO FORNECEDOR — PENDENTE
Preencher razão social, nome fantasia, CNPJ, endereço, representante legal, e-mail de contato e canais de suporte da entidade responsável pela Luminar.

2. OBJETO E ESCOPO — PENDENTE
Descrever com precisão os serviços de cada ambiente: Luminar Seller e Luminar Afiliado; ferramentas disponíveis por plano; marketplaces suportados; limitações e dependências de APIs oficiais.

3. CADASTRO E SEGURANÇA DA CONTA — PENDENTE
Definir requisitos de elegibilidade, responsabilidade pelas credenciais, confirmação de e-mail, proteção de acesso, recuperação de conta e comunicação de incidentes.

4. PLANOS, COBRANÇA, CRÉDITOS E CANCELAMENTO — PENDENTE
Definir preços, tributos, renovação, meios de pagamento, consumo de créditos, validade, expiração, reembolso, cancelamento, inadimplência e encerramento de acesso. Seller e Afiliado devem ter regras comerciais independentes.

5. INTEGRAÇÕES COM MARKETPLACES — PENDENTE
Definir que a Luminar é independente dos marketplaces, que conexões dependem de autorização do usuário e que cada integração obedece às regras e capacidades da plataforma correspondente. Não prometer capacidades não confirmadas.

6. CONTEÚDO E INTELIGÊNCIA ARTIFICIAL — PENDENTE
Definir direitos sobre entradas e saídas, permissões de uso, limites de geração, revisão humana, conteúdo proibido, qualidade não garantida e responsabilidades de publicação.

7. USO ACEITÁVEL E PROPRIEDADE INTELECTUAL — PENDENTE
Definir usos proibidos, titularidade/licenças de marcas e materiais, denúncias, medidas contra abuso e procedimento de contestação.

8. DISPONIBILIDADE, GARANTIAS E RESPONSABILIDADE — PENDENTE
Revisar limites de responsabilidade, disponibilidade, manutenção, fontes externas, precisão de indicadores e como são tratados dados ausentes ou desatualizados, observando a legislação aplicável.

9. SUSPENSÃO, ENCERRAMENTO E DADOS — PENDENTE
Definir hipóteses de suspensão, encerramento de conta, exportação, exclusão, retenção obrigatória e destino de saldos/créditos.

10. ALTERAÇÕES, COMUNICAÇÕES E RESOLUÇÃO DE CONFLITOS — PENDENTE
Definir forma de aviso e aceite de alterações materiais, canais oficiais, legislação aplicável e foro/solução de disputas conforme a lei.

11. APROVAÇÃO NECESSÁRIA
Antes de publicação, completar todos os campos, conferir compatibilidade com a Política de Privacidade, revisar legislação brasileira aplicável (incluindo CDC e LGPD quando pertinentes), registrar responsável pela aprovação e atribuir número de versão final.
$terms$,
    content_sha256 = 'c93b719dd965bb77549cf870a88c061add9a9edd6cdea5616301e9e6766365e9'
where document_type = 'terms_of_use'
  and version = '2026.12-draft.1';

update public.legal_document_versions
set content_text = $privacy$POLÍTICA DE PRIVACIDADE — MINUTA INTERNA DA LUMINAR

STATUS: RASCUNHO. NÃO PUBLICAR E NÃO UTILIZAR COMO AVISO DE PRIVACIDADE VIGENTE.
VERSÃO DE TRABALHO: 2026.12-draft.1
DATA DA MINUTA: 16 de dezembro de 2026.

Esta minuta é um roteiro para elaboração e revisão jurídica. Não identifica ainda o controlador, não define as bases legais finais e não constitui uma Política de Privacidade publicada. O cadastro real permanece desabilitado.

1. CONTROLADOR E CONTATO — PENDENTE
Preencher razão social, CNPJ, endereço, canal para titulares, encarregado ou canal de privacidade e, quando aplicável, representante no Brasil.

2. DADOS TRATADOS — INVENTÁRIO PENDENTE
Mapear os dados de conta e perfil; registros de autenticação e segurança; dados de workspace; cobrança e créditos; solicitações e arquivos enviados para geração; conteúdo gerado; eventos de uso e suporte; dados recebidos por integrações autorizadas de marketplaces. Não incluir categorias que o produto não coleta.

3. FINALIDADES E BASES LEGAIS — PENDENTE
Relacionar cada categoria de dado a finalidade específica, base legal adequada e necessidade. Diferenciar execução contratual, obrigação legal/regulatória, exercício regular de direitos, legítimo interesse quando cabível e consentimentos facultativos. A ciência desta política não deve ser confundida com consentimento genérico para todo tratamento.

4. COMPARTILHAMENTO E OPERADORES — PENDENTE
Identificar os provedores efetivamente contratados (infraestrutura, banco, autenticação, e-mail, pagamentos, observabilidade e IA), papéis, finalidades, países e garantias aplicáveis. Não publicar nomes de fornecedores não confirmados.

5. TRANSFERÊNCIA INTERNACIONAL — PENDENTE
Mapear fluxos e suboperadores internacionais, mecanismo jurídico aplicável, países de destino e medidas exigidas pela regulamentação brasileira.

6. RETENÇÃO E ELIMINAÇÃO — PENDENTE
Definir prazos ou critérios por categoria: conta, billing, ledger, logs, prompts/uploads, conteúdo gerado, tokens de integração e registros de consentimento/ciência. Diferenciar exclusão, anonimização e retenção legal.

7. DIREITOS DOS TITULARES — PENDENTE
Descrever como solicitar confirmação, acesso, correção, portabilidade quando aplicável, informação sobre compartilhamento, oposição, revisão e eliminação quando cabível, incluindo canal, prazo e verificação de identidade.

8. SEGURANÇA E INCIDENTES — PENDENTE
Descrever controles proporcionais, gestão de acessos, criptografia, retenção de logs, resposta a incidentes e comunicação nos termos da legislação e regulamentação aplicáveis. Não declarar certificações ou controles que ainda não foram comprovados.

9. COOKIES, TELEMETRIA E MENORES — PENDENTE
Inventariar cookies e tecnologias de análise; definir controles e bases legais; estabelecer política sobre público menor de idade e não coletar dados desnecessários.

10. ATUALIZAÇÕES E APROVAÇÃO — PENDENTE
Definir como as alterações são comunicadas, como a versão vigente é identificada, e quais mudanças exigem novo aceite ou mera ciência. Registrar aprovação jurídica e responsável interno antes de publicar.
$privacy$,
    content_sha256 = '5c24b8a422c5df690d0e827a4ea8d6b8e337f63cdafd1dd68cb4c8cdb6aff55c'
where document_type = 'privacy_notice'
  and version = '2026.12-draft.1';

alter table public.legal_document_versions
  alter column content_text drop default;
