# Open Design — Privacy Center e ciclo de vida dos dados

Status: Privacy Center, exportação, prévia de exclusão e fila administrativa de análise implementados. Auth continua desligado; ações destrutivas continuam indisponíveis.
Data: 17/12/2026.

## Área do titular
- Exibir categorias atuais e pendências de retenção.
- Exportar os dados atualmente persistidos com sessão recente.
- Registrar solicitações e consultar protocolo/status.
- Explicar que uma solicitação de exclusão não encerra a conta nem apaga dados.

## Área interna
A rota restrita `/admin/privacy` oferece uma fila para operadores e revisores jurídicos autorizados por `app_metadata`:
- Operador inicia verificação de identidade e registra a confirmação após checagem independente.
- Operador encaminha casos para análise jurídica.
- Revisor jurídico retorna pedidos não relacionados a exclusão ou registra decisão sobre evidência de aceite.
- Operador autoriza e registra cumprimento manual somente para tipos que não sejam exclusão.
- A linha do tempo interna mostra ator, papel, decisão, timestamps e referência documental, sem notas livres.

## Evidência de aceite legal
A tela permite registrar uma das decisões documentadas pelo revisor:
- Preservar evidências de aceite, exigindo referência e prazo.
- Não requerer preservação, exigindo referência e sem prazo.

O registro é somente evidência de revisão. A política permanece pendente, a FK do ledger continua `ON DELETE CASCADE` e nenhuma ação de apagamento fica disponível. Todos os demais conjuntos de dados ainda dependem de revisão jurídica.

## Preparação técnica de evidência\nO backend possui um preparador puro para manifesto candidato, em memória, com validação do hash do documento e fingerprint HMAC do titular. A tela e o fluxo administrativo não gravam nem executam esse manifesto. A política live continua pendente; não há prazo, arquivo persistido ou expiração calculada. O desenho está documentado em docs/LEGAL_ACCEPTANCE_EVIDENCE_CONTRACT.md e ADR-0005.\n\n## Segurança e experiência
- Sessão Auth confirmada e login recente de 15 minutos.
- `privacy_operator` e `privacy_legal_reviewer` são claims server-managed; UI e `user_metadata` não concedem acesso.
- Eventos internos só podem ser lidos/acrescentados pelo servidor, nunca pelo browser.
- Eventos são append-only e as transições são aplicadas atomicamente pelo banco.
- Nenhuma exclusão ou alteração de dados é disparada pela fila.

## Fora de escopo
- Provisionamento automático dos papéis administrativos.
- Exclusão, anonimização, revogação de marketplace ou jobs de retenção.
- Implementação final de preservação do aceite legal até decisão e revisão jurídica separadas.
