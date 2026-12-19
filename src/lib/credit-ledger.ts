import "server-only";

import { getWorkspaceHubAccess, getWorkspaceHubContext } from "@/lib/workspace-access";
import { reserveHubCreditsSchema } from "@/lib/credit-ledger-contracts";

export type CreditLedgerResult<T> =
  | { status: "success"; data: T }
  | { status: "error"; message: string };

export type HubCreditBalance = {
  availableCredits: number;
  reservedCredits: number;
};

function creditError(code?: string, message?: string): string {
  if (code === "P0001") return "Saldo de créditos insuficiente.";
  if (code === "22023") return "A chave de idempotência já foi usada com outros parâmetros.";
  if (code === "42501" && message?.includes("pricing")) return "O custo desta operação ainda não foi configurado para este hub.";
  if (code === "42501") return "Seu workspace ou perfil não tem autorização para esta operação.";
  return "Não foi possível atualizar a carteira de créditos.";
}

/** Reserve credits using the existing server-priced action catalog and PostgreSQL transaction. */
export async function reserveWorkspaceHubCredits(input: unknown): Promise<CreditLedgerResult<{ reservationId: string }>> {
  const parsed = reserveHubCreditsSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Revise os dados da reserva de créditos." };

  const access = await getWorkspaceHubAccess(parsed.data.hub);
  if (access.status !== "ready") {
    return {
      status: "error",
      message: access.status === "entitlement_required"
        ? "Este workspace não possui acesso ativo ao hub selecionado."
        : access.status === "legal_required"
          ? "O aceite dos documentos legais vigentes é necessário."
          : "Não foi possível validar seu acesso ao hub."
    };
  }
  if (access.role === "analyst") {
    return { status: "error", message: "Seu perfil tem permissão somente para leitura." };
  }

  try {
    const { data, error } = await access.client.rpc("reserve_hub_action_credits", {
      p_workspace_id: access.workspaceId,
      p_hub_key: parsed.data.hub,
      p_action_key: parsed.data.actionKey,
      p_idempotency_key: parsed.data.idempotencyKey
    });
    if (error || typeof data !== "string") {
      return { status: "error", message: creditError(error?.code, error?.message) };
    }
    return { status: "success", data: { reservationId: data } };
  } catch {
    return { status: "error", message: creditError() };
  }
}

/** Read balances through the existing membership-scoped RLS policy. */
export async function getWorkspaceHubCreditBalance(
  hub: "seller" | "affiliate"
): Promise<CreditLedgerResult<HubCreditBalance>> {
  const context = await getWorkspaceHubContext();
  if (context.status !== "ready") {
    return { status: "error", message: "Não foi possível validar seu workspace ativo." };
  }

  try {
    const { data, error } = await context.client
      .from("workspace_hub_credit_accounts")
      .select("balance_credits, reserved_credits")
      .eq("workspace_id", context.workspaceId)
      .eq("hub_key", hub)
      .maybeSingle();

    if (error) {
      return { status: "error", message: "Não foi possível consultar sua carteira de créditos." };
    }

    const balance = Number(data?.balance_credits ?? 0);
    const reservedCredits = Number(data?.reserved_credits ?? 0);
    if (!Number.isSafeInteger(balance) || !Number.isSafeInteger(reservedCredits) ||
        balance < 0 || reservedCredits < 0 || reservedCredits > balance) {
      return { status: "error", message: "A carteira retornou um saldo inválido." };
    }

    return {
      status: "success",
      data: { availableCredits: balance - reservedCredits, reservedCredits }
    };
  } catch {
    return { status: "error", message: "Não foi possível consultar sua carteira de créditos." };
  }
}
