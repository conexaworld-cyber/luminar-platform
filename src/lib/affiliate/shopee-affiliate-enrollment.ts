import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { isAffiliateLinksLocalEnabled } from "@/lib/supabase/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const credentialsSchema = z.object({
  appId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  secret: z.string().regex(/^[!-~]{8,512}$/)
}).strict();
const identitySchema = z.object({
  workspaceId: z.string().uuid(),
  userId: z.string().uuid(),
  sessionId: z.string().uuid()
}).strict();
const proofSchema = identitySchema.extend({
  affiliateId: z.string().regex(/^[A-Za-z0-9_-]{1,120}$/),
  appFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  verifiedAt: z.string().datetime({offset:true}),
  capability: z.literal("affiliate.shopee.link.generate")
}).strict();

export type ShopeeEnrollmentIdentity = z.infer<typeof identitySchema>;
type Identity = ShopeeEnrollmentIdentity;
type Credentials = z.infer<typeof credentialsSchema>;
export type ShopeeEnrollmentVerifier = (identity: Readonly<Identity>, credentials: Readonly<Credentials>) => Promise<unknown>;
type Dependencies = {
  // Trusted server code must verify session, owner, legal and entitlement.
  authorize: () => Promise<Identity | null>;
  // Reserve an independent account-scoped attempt before provider verification.
  admit: (identity: Readonly<Identity>) => Promise<boolean>;
  // Must derive identity and capability from authoritative provider evidence
  // bound to this credential and session, NEVER from a declared affiliate ID,
  // a catalog query, a signed request alone or a successful short-link response.
  // No real implementation is provided until the official contract is verified.
  verify?: ShopeeEnrollmentVerifier;
};
export type ShopeeEnrollmentResult = {status:"enrolled"} | {status:"blocked"; reason:"unavailable"|"invalid"|"denied"|"rate-limit"|"verification"|"persistence"};

function sameIdentity(a: Identity, b: Identity) {
  return a.userId === b.userId && a.workspaceId === b.workspaceId && a.sessionId === b.sessionId;
}

function isSharedApp(appId: string) {
  return appId === process.env.SHOPEE_AFFILIATE_APP_ID?.trim() ||
    createHash("sha256").update(appId).digest("hex") === process.env.LUMINAR_SHOPEE_PILOT_APP_FINGERPRINT;
}

/**
 * Disposable-stack coordinator for the existing atomic enrollment proposal.
 * There is deliberately no Server Action, route, default verifier, hosted
 * flag or credential fallback. Runtime input contains only credentials;
 * all account/session/affiliate identity is derived by trusted dependencies.
 */
export async function enrollShopeeAffiliate(
  input: unknown, {authorize,admit,verify}: Dependencies
): Promise<ShopeeEnrollmentResult> {
  if (!isAffiliateLinksLocalEnabled() || !verify) return {status:"blocked",reason:"unavailable"};
  const parsed = credentialsSchema.safeParse(input);
  if (!parsed.success || isSharedApp(parsed.data.appId)) return {status:"blocked",reason:"invalid"};
  const credentials = Object.freeze(parsed.data);
  try {
    const initial = identitySchema.safeParse(await authorize());
    if (!initial.success) return {status:"blocked",reason:"denied"};
    const identity = Object.freeze(initial.data);
    if (await admit(identity) !== true) return {status:"blocked",reason:"rate-limit"};
    if (!isAffiliateLinksLocalEnabled()) return {status:"blocked",reason:"unavailable"};
    const proof = proofSchema.safeParse(await verify(identity,credentials));
    if (!proof.success || !sameIdentity(identity,proof.data) ||
        proof.data.appFingerprint !== createHash("sha256").update(credentials.appId).digest("hex")) {
      return {status:"blocked",reason:"verification"};
    }
    const current = identitySchema.safeParse(await authorize());
    if (!current.success || !sameIdentity(identity,current.data)) return {status:"blocked",reason:"denied"};
    const age = Date.now() - Date.parse(proof.data.verifiedAt);
    if (!(age >= 0 && age <= 5 * 60_000)) return {status:"blocked",reason:"verification"};
    // Recheck the isolation gate before privileged I/O. The existing RPC
    // revalidates live session, ownership, membership, plan and consent
    // transactionally and stores metadata, Vault and grant atomically.
    if (!isAffiliateLinksLocalEnabled() || isSharedApp(credentials.appId)) return {status:"blocked",reason:"unavailable"};
    const admin = createSupabaseAdminClient();
    if (!admin) return {status:"blocked",reason:"persistence"};
    const {data,error} = await admin.rpc("enroll_verified_shopee_affiliate", {
      p_workspace_id: identity.workspaceId,
      p_actor_id: identity.userId,
      p_session_id: identity.sessionId,
      p_affiliate_id: proof.data.affiliateId,
      p_app_id: credentials.appId,
      p_secret: credentials.secret,
      p_provider_verified_at: proof.data.verifiedAt
    });
    if (error || !z.string().uuid().safeParse(data).success) return {status:"blocked",reason:"persistence"};
    return {status:"enrolled"};
  } catch {
    // No provider/DB diagnostics, credentials, external account or token in output.
    // No automatic retry on an uncertain write.
    return {status:"blocked",reason:"unavailable"};
  }
}
