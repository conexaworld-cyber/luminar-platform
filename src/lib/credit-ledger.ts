import "server-only";

import { getWorkspaceHubAccess, getWorkspaceHubContext } from "@/lib/workspace-access";
import {
  reserveHubCreditsSchema,
  settleHubCreditReservationSchema
} from "@/lib/credit-ledger-contracts";

export type CreditLedgerResult<T> =
  | { status: "success"; data: T }
  | { status: "error"; message: string };

export type HubCreditBalance = {
  availableCredits: number;
  reservedCredits: number;
};

function creditError(code?: string): string {
  if (code === "P0001") return "Saldo de créditos insuficiente.";
  if (code === "22023") return "A chave de idempotência já foi usada com outros parâmetros.";
  if (code === "P0002") return "O custo desta operação ainda não foi configurado para este hub.";
  if (code === "42501") return "Seu workspace ou perfil não tem autorização para esta operação.";
  return "Não foi possível atualizar a carteira de créditos.";
}

/** Reserve credits atomically before invoking a generation provider. */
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
    const { data, error } = await access.client.rpc("reserve_hub_credits", {
      p_workspace_id: access.workspaceId,
      p_hub_id: parsed.data.hub,
      p_operation_key: parsed.data.operationKey,
      p_idempotency_key: parsed.data.idempotencyKey,
      p_quantity: parsed.data.quantity,
      p_source_ref: parsed.data.sourceRef ?? null
    });
    if (error || typeof data !== "string") {
      return { status: "error", message: creditError(error?.code) };
    }
    return { status: "success", data: { reservationId: data } };
  } catch {
    return { status: "error", message: creditError() };
  }
}

/** Settle a previous reservation. Membership is checked again, but entitlement is not,
 * because a previously reserved operation must still be able to settle or release.
 */
export async function settleWorkspaceHubCredits(input: unknown): Promise<CreditLedgerResult<{ reservationId: string }>> {
  const parsed = settleHubCreditReservationSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Revise os dados da liquidação de créditos." };

  const context = await getWorkspaceHubContext();
  if (context.status !== "ready") {
    return { status: "error", message: "Não foi possível validar seu workspace ativo." };
  }

  try {
    const { data, error } = await context.client.rpc("settle_hub_credit_reservation", {
      p_workspace_id: context.workspaceId,
      p_hub_id: parsed.data.hub,
      p_reservation_id: parsed.data.reservationId,
      p_outcome: parsed.data.outcome,
      p_consumed_credits: parsed.data.consumedCredits ?? null
    });
    if (error || typeof data !== "string") {
      return { status: "error", message: creditError(error?.code) };
    }
    return { status: "success", data: { reservationId: data } };
  } catch {
    return { status: "error", message: creditError() };
  }
}

/** Read balances using the narrow membership-checked RPC, never direct table grants. */
export async function getWorkspaceHubCreditBalance(
  hub: "seller" | "affiliate"
): Promise<CreditLedgerResult<HubCreditBalance>> {
  const context = await getWorkspaceHubContext();
  if (context.status !== "ready") {
    return { status: "error", message: "Não foi possível validar seu workspace ativo." };
  }

  try {
    const { data, error } = await context.client.rpc("get_hub_credit_balance", {
      p_workspace_id: context.workspaceId,
      p_hub_id: hub
    });
    const row = Array.isArray(data) ? data[0] : null;
    if (error || !row || typeof row !== "object") {
      return { status: "error", message: "Não foi possível consultar sua carteira de créditos." };
    }

    const value = row as { available_credits?: unknown; reserved_credits?: unknown };
    const availableCredits = Number(value.available_credits);
    const reservedCredits = Number(value.reserved_credits);
    if (!Number.isSafeInteger(availableCredits) || !Number.isSafeInteger(reservedCredits) ||
        availableCredits < 0 || reservedCredits < 0) {
      return { status: "error", message: "A carteira retornou um saldo inválido." };
    }

    return { status: "success", data: { availableCredits, reservedCredits } };
  } catch {
    return { status: "error", message: "Não foi possível consultar sua carteira de créditos." };
  }
}
