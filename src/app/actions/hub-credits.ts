"use server";

import { cookies } from "next/headers";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";
import type { HubId } from "@/lib/marketplaces";

export type HubCreditOverview =
  | {
      status: "success";
      hub: HubId;
      workspaceName: string;
      entitlement: { status: string; planCode: string | null; startsAt: string | null; endsAt: string | null } | null;
      account: { balance: number; reserved: number; available: number } | null;
      ledger: { id: number; type: string; amount: number; createdAt: string }[];
      reservations: { id: string; amount: number; status: string; createdAt: string; settledAt: string | null }[];
    }
  | { status: "disabled" | "unavailable" | "unauthenticated" | "legal_required" | "workspace_required" | "forbidden" };

export async function getHubCreditOverview(hub: HubId): Promise<HubCreditOverview> {
  if (hub !== "seller" && hub !== "affiliate") return { status: "forbidden" };
  if (!isAuthFeatureEnabled()) return { status: "disabled" };

  const client = await createSupabaseServerClient();
  if (!client) return { status: "unavailable" };

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const user = authData.user;
    if (authError || !user || !user.email_confirmed_at) return { status: "unauthenticated" };

    const documents = await getCurrentLegalDocuments(client);
    if (!documents) return { status: "legal_required" };
    const { data: acceptances, error: acceptanceError } = await client
      .from("user_legal_acceptances")
      .select("document_version_id, action_type")
      .eq("user_id", user.id)
      .in("document_version_id", documents.map((document) => document.id));
    if (acceptanceError || !acceptances || !documents.every((document) => {
      const expected = document.document_type === "terms_of_use" ? "accepted_terms" : "acknowledged_privacy";
      return acceptances.some((item) => item.document_version_id === document.id && item.action_type === expected);
    })) return { status: "legal_required" };

    const { data: memberships, error: membershipError } = await client
      .from("workspace_members")
      .select("workspace_id, role")
      .eq("user_id", user.id)
      .eq("status", "active");
    if (membershipError || !memberships?.length) return { status: "forbidden" };

    const cookieStore = await cookies();
    const selectedWorkspaceId = cookieStore.get("luminar_workspace")?.value
      ?? cookieStore.get(hub === "affiliate" ? "luminar_affiliate_workspace" : "luminar_seller_workspace")?.value
      ?? null;
    const workspaceId = selectedWorkspaceId
      ?? (memberships.length === 1 ? memberships[0].workspace_id : null);
    if (!workspaceId) return { status: "workspace_required" };
    const membership = memberships.find((item) => item.workspace_id === workspaceId);
    if (!membership || !["owner", "admin", "member", "analyst"].includes(membership.role)) return { status: "forbidden" };

    const [workspaceResult, entitlementResult, accountResult, ledgerResult, reservationResult] = await Promise.all([
      client.from("workspaces").select("name").eq("id", workspaceId).maybeSingle(),
      client.from("workspace_hub_entitlements").select("status, plan_code, starts_at, ends_at").eq("workspace_id", workspaceId).eq("hub_key", hub).maybeSingle(),
      client.from("workspace_hub_credit_accounts").select("balance_credits, reserved_credits").eq("workspace_id", workspaceId).eq("hub_key", hub).maybeSingle(),
      client.from("workspace_hub_credit_ledger").select("id, entry_type, amount_credits, created_at").eq("workspace_id", workspaceId).eq("hub_key", hub).order("created_at", { ascending: false }).limit(20),
      client.from("workspace_hub_credit_reservations").select("id, amount_credits, status, created_at, settled_at").eq("workspace_id", workspaceId).eq("hub_key", hub).eq("status", "reserved").order("created_at", { ascending: false }).limit(10)
    ]);

    if (workspaceResult.error || entitlementResult.error || accountResult.error || ledgerResult.error || reservationResult.error) {
      return { status: "unavailable" };
    }
    if (!workspaceResult.data) return { status: "forbidden" };

    const balance = accountResult.data ? Number(accountResult.data.balance_credits) : null;
    const reserved = accountResult.data ? Number(accountResult.data.reserved_credits) : null;
    if (balance !== null && (!Number.isSafeInteger(balance) || !Number.isSafeInteger(reserved))) return { status: "unavailable" };

    return {
      status: "success",
      hub,
      workspaceName: workspaceResult.data.name,
      entitlement: entitlementResult.data ? {
        status: entitlementResult.data.status,
        planCode: entitlementResult.data.plan_code,
        startsAt: entitlementResult.data.starts_at,
        endsAt: entitlementResult.data.ends_at
      } : null,
      account: balance === null || reserved === null ? null : {
        balance,
        reserved,
        available: balance - reserved
      },
      ledger: (ledgerResult.data ?? []).map((entry) => ({
        id: Number(entry.id),
        type: entry.entry_type,
        amount: Number(entry.amount_credits),
        createdAt: entry.created_at
      })),
      reservations: (reservationResult.data ?? []).map((reservation) => ({
        id: reservation.id,
        amount: Number(reservation.amount_credits),
        status: reservation.status,
        createdAt: reservation.created_at,
        settledAt: reservation.settled_at
      }))
    };
  } catch {
    return { status: "unavailable" };
  }
}
