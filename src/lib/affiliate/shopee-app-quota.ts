import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const RESERVATION_TIMEOUT_MS = 5000;

/** At the transport boundary, count every attempt using the shared catalog AppID.
 * The caller cannot choose the budget, time, account bucket or bypass. */
export async function reserveShopeeAppRequest(appId: string): Promise<boolean> {
  if (process.env.LUMINAR_AFFILIATE_PUBLIC_CATALOG_RELEASED !== "true") return true;
  const sharedId = process.env.SHOPEE_AFFILIATE_APP_ID?.trim();
  if (!sharedId) return false;
  // Individually authorized referral credentials have their own provider quota.
  if (appId !== sharedId) return true;
  try {
    const client = createSupabaseAdminClient();
    if (!client) return false;
    const started = performance.now();
    const { data, error } = await client.rpc("reserve_shopee_app_request", {
      p_app_fingerprint: createHash("sha256").update(sharedId, "utf8").digest("hex")
    }).abortSignal(AbortSignal.timeout(RESERVATION_TIMEOUT_MS));
    // A lost/late response may have consumed a slot; never refund or replay it.
    return !error && data === true && performance.now() - started < RESERVATION_TIMEOUT_MS;
  } catch {
    return false;
  }
}
