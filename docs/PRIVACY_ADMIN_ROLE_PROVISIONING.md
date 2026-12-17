# Provisionamento controlado de funções administrativas de privacidade

**Status:** Procedimento preparado; não executado.
**Ambiente:** Luminar Platform — projeto Supabase `iyckoxyjjnsuaykcjzee`.
**Pré-condição:** Auth, SMTP, redirects, documentos legais finais e secrets de produção revisados e ativados em uma etapa independente.

## Princípio

Os papéis administrativos da Luminar são concedidos somente por `app_metadata` gerenciado pelo servidor/administrador. Nunca confiar em `user_metadata`, campos de perfil ou valores enviados pelo navegador para atribuir privilégios.

A rota administrativa exige uma conta autenticada, e-mail confirmado e sessão renovada nos últimos 15 minutos. O papel operacional não substitui a revisão humana nem concede execução de retenção ou exclusão de contas. O ledger oferece append-only para os papéis da aplicação; a administração do próprio projeto Supabase permanece uma fronteira de confiança privilegiada e deve usar controles independentes de auditoria.

## Matriz mínima de funções

| Claim em `app_metadata` | Permissões no produto | Não concede |
| --- | --- | --- |
| `privacy_operator: true` | Gerenciar a fila operacional de solicitações e enviar comprovações operacionais como responsável | Aprovação jurídica ou validação da própria comprovação |
| `privacy_evidence_reviewer: true` | Consultar governança de retenção e validar/rejeitar comprovações de outra pessoa | Acesso à fila de solicitações de titulares ou aprovação jurídica |
| `privacy_legal_reviewer: true` | Revisão jurídica versionada e acesso à fila jurídica existente | Execução automática de retenção ou exclusão |

Não conceder funções combinadas por conveniência. Se a acumulação for necessária, registrar a justificativa e a aprovação administrativa no processo interno antes da alteração. O banco bloqueia a validação da comprovação pelo mesmo UUID que a submeteu, mesmo quando houver mais de um claim.

## Identificação e aprovação antes da mudança

1. Confirmar que o fluxo Auth está liberado: `LUMINAR_AUTH_ENABLED`, `LUMINAR_LEGAL_CONSENT_READY`, documentos legais finais, SMTP, redirects e secrets validados. Não habilitar Auth como parte deste procedimento.
2. Identificar o usuário pelo UUID de Auth; confirmar a pessoa por canal independente. Não usar apenas nome de exibição ou endereço de e-mail copiado para uma solicitação.
3. Abrir um registro interno com solicitante, aprovador, finalidade, claim estritamente necessário, UUID de destino, data da concessão e data de revisão/revogação.
4. Obter aprovação de um administrador autorizado do projeto Supabase, diferente do usuário que receberá o privilégio.
5. Conceder somente o claim requerido. Não editar `user_metadata` para simular autorização.

## Procedimento server-side de referência

A documentação oficial de `auth.admin.updateUserById` mostra a alteração de `app_metadata` pela API administrativa. A chamada exige contexto administrativo confiável; nunca executar no browser.

O exemplo abaixo é somente um modelo para uma sessão operacional aprovada. Não é um endpoint da Luminar, não foi executado e não deve ser copiado com IDs ou segredos reais para logs ou commits.

```ts
import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function setPrivacyRole(
  userId: string,
  role: "privacy_operator" | "privacy_evidence_reviewer" | "privacy_legal_reviewer",
  enabled: boolean
) {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase admin client unavailable");

  const { data, error: readError } = await admin.auth.admin.getUserById(userId);
  if (readError || !data.user) throw new Error("Target Auth user not found");

  const current = data.user.app_metadata ?? {};
  const next = { ...current, [role]: enabled };

  const { data: updated, error: updateError } =
    await admin.auth.admin.updateUserById(userId, { app_metadata: next });

  if (updateError || !updated.user) {
    throw new Error("Could not update administrative role");
  }

  return {
    userId: updated.user.id,
    role,
    enabled: updated.user.app_metadata?.[role] === true
  };
}
```

Use apenas o cliente server-only já existente e a chave administrativa guardada como secret no ambiente confiável. Não imprimir `current`, `next`, JWTs, tokens ou dados pessoais nos logs. O objeto `app_metadata` precisa preservar as chaves legítimas que já existiam; não substituir o objeto por um conjunto incompleto de claims.

## Verificação depois da concessão

- Conferir que o UUID retornado corresponde ao registro aprovado.
- Conferir que somente o claim solicitado está ativo e que as demais chaves preservadas continuam presentes.
- Solicitar encerramento e novo login/atualização segura da sessão para refletir os claims atualizados no token.
- Testar a rota com o próprio titular do papel: operador pode submeter, revisor operacional pode validar outra pessoa e não pode abrir a fila de titulares; revisor jurídico pode registrar decisões jurídicas. Confirmar também que a sessão recente e e-mail confirmado continuam obrigatórios.
- Verificar que o histórico operacional grava o UUID real do ator e que o banco rejeita autoaprovação.
- Registrar resultado, horário, aprovador e eventual divergência no ticket de concessão.

## Revogação e revisão periódica

A revogação segue o mesmo fluxo de aprovação e usa `enabled: false` para o claim específico, preservando as demais chaves de `app_metadata`. Confirmar nova sessão/token e testar que a rota/formulários correspondentes deixam de estar disponíveis. Revisar periodicamente a necessidade do acesso e remover claims não mais necessários.

## Estado atual — não executar

- Supabase Auth permanece desabilitado.
- Nenhum usuário ou UUID recebeu os claims administrativos.
- SMTP, redirects e demais gates de ativação permanecem pendentes.
- A migração do registro operacional continua apenas no branch; ela não foi aplicada ao banco live.
- Nenhum evento de evidência foi criado.
- Nenhum papel concede autorização para alterar a barreira de exclusão. `accountDeletionEnabled` permanece `false`.

## Referência oficial

- [Supabase JavaScript — Auth Admin: updateUserById](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid)
