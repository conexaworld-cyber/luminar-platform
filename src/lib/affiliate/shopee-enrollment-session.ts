import "server-only";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";
import { isAffiliateLinksLocalEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  enrollShopeeAffiliate,
  type ShopeeEnrollmentIdentity,
  type ShopeeEnrollmentVerifier,
  type ShopeeEnrollmentResult
} from "./shopee-affiliate-enrollment";

type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
type Access = { identity: ShopeeEnrollmentIdentity; client: Client };

const uuid = z.string().uuid();
const claimsSchema = z.object({
  sub: uuid,
  session_id: uuid,
  role: z.literal("authenticated"),
  exp: z.number().int().positive(),
  is_anonymous: z.boolean().optional()
});
const membershipSchema = z.array(z.object({workspace_id:uuid,role:z.string()}));
const planSchema = z.array(z.object({
  plan_code:z.string().trim().min(1),
  starts_at:z.string().datetime({offset:true}).nullable(),
  ends_at:z.string().datetime({offset:true}).nullable()
}));

/**
 * Resolve a verified Supabase Auth session; cookies are selectors, not proof.
 * No user/workspace/session ID is accepted from the caller. This remains
 * exclusively available in the disposable stack, not in hosted previews.
 * The database enrollment RPC repeats authorization at the write boundary.
 */
export async function resolveShopeeEnrollmentAccess(): Promise<Access | null> {
  if (!isAffiliateLinksLocalEnabled()) return null;
  try {
    const client = await createSupabaseServerClient();
    if (!client) return null;
    // Use getSession only as a token source, never trust its cookie user.
    const session = await client.auth.getSession();
    const token = session.data.session?.access_token;
    if (session.error || !token) return null;
    const {data:verified,error:claimsError} = await client.auth.getClaims(token);
    const claims = claimsSchema.safeParse(verified?.claims);
    if (claimsError || !claims.success || claims.data.is_anonymous === true ||
        claims.data.exp * 1000 <= Date.now()) return null;
    const {data:auth,error:authError} = await client.auth.getUser(token);
    if (authError || !auth.user || auth.user.id !== claims.data.sub ||
        !auth.user.email_confirmed_at || auth.user.is_anonymous === true) return null;
    const userId = claims.data.sub;
    const documents = await getCurrentLegalDocuments(client);
    if (!documents) return null;
    const acceptances = await client.from("user_legal_acceptances")
      .select("document_version_id,action_type").eq("user_id",userId)
      .in("document_version_id",documents.map(doc=>doc.id));
    if (acceptances.error || !acceptances.data || !documents.every(doc=>
      acceptances.data.some(item=>item.document_version_id===doc.id &&
        item.action_type===(doc.document_type==="terms_of_use"?"accepted_terms":"acknowledged_privacy"))
    )) return null;

    const jar = await cookies();
    const selected = jar.get("luminar_affiliate_workspace")?.value ?? jar.get("luminar_workspace")?.value;
    const members = await client.from("workspace_members").select("workspace_id,role")
      .eq("user_id",userId).eq("status","active");
    const memberships = membershipSchema.safeParse(members.data);
    if (members.error || !memberships.success || (selected === undefined && memberships.data.length!==1)) return null;
    const workspace = uuid.safeParse(selected ?? memberships.data[0]?.workspace_id);
    if (!workspace.success || !memberships.data.some(row=>row.workspace_id===workspace.data && row.role==="owner")) return null;
    const owned = await client.from("workspaces").select("id").eq("id",workspace.data)
      .eq("created_by",userId).eq("workspace_type","personal").maybeSingle();
    if (owned.error || owned.data?.id!==workspace.data) return null;
    const entitlement = await client.from("workspace_hub_entitlements")
      .select("plan_code,starts_at,ends_at").eq("workspace_id",workspace.data)
      .eq("hub_key","affiliate").eq("status","active");
    const plan = planSchema.safeParse(entitlement.data);
    if (entitlement.error || !plan.success || plan.data.length!==1) return null;
    const active = plan.data[0], now=Date.now();
    if ((active.starts_at!==null && Date.parse(active.starts_at)>now) ||
        (active.ends_at!==null && Date.parse(active.ends_at)<=now) ||
        claims.data.exp * 1000 <= now) return null;
    return {identity:{workspaceId:workspace.data,userId,sessionId:claims.data.session_id},client};
  } catch { return null; }
}

export const SHOPEE_ENROLLMENT_ACTION = "affiliate.shopee.link.enroll";

/**
 * Server-only composition. No provider verifier/default, public action or
 * route: missing official evidence still fails closed. A future approved
 * verifier may use this coordinator without trusting browser identity.
 */
export async function enrollShopeeAffiliateForSession(
  input: unknown, verify?: ShopeeEnrollmentVerifier
): Promise<ShopeeEnrollmentResult> {
  let access: Access | null = null;
  return enrollShopeeAffiliate(input,{
    authorize: async()=>{
      access = await resolveShopeeEnrollmentAccess();
      return access?.identity ?? null;
    },
    admit: async identity=>{
      if (!access || access.identity.userId!==identity.userId ||
          access.identity.workspaceId!==identity.workspaceId ||
          access.identity.sessionId!==identity.sessionId ||
          !isAffiliateLinksLocalEnabled()) return false;
      // Server-owned active policy, independent per account, no wallet.
      // Policy absent/denied/error means no provider verification.
      try {
        const result=await access.client.rpc("consume_hub_action_rate_limit",{
          p_workspace_id:identity.workspaceId,p_hub_key:"affiliate",
          p_action_key:SHOPEE_ENROLLMENT_ACTION,p_request_id:randomUUID()
        });
        return !result.error && result.data===true;
      } catch { return false; }
    },
    verify
  });
}
