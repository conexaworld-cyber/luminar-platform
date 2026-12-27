import "server-only";

import { createPersonalShopeeBatchLinks } from "./shopee-personal-link";
import { resolveShopeeEnrollmentAccess } from "./shopee-enrollment-session";
import type { ShopeeBatchLinkResult } from "./shopee-link-contract";

/** Resolve the actual authenticated owner on each authorization pass.
 * No browser action is registered: provider ownership/enrollment and
 * operational batch quota must be reviewed before connecting the UI. */
export async function generateShopeeBatchLinksForSession(input: unknown): Promise<ShopeeBatchLinkResult> {
  return createPersonalShopeeBatchLinks(input,async()=>{
    const access=await resolveShopeeEnrollmentAccess();
    return access ? {...access.identity,client:access.client} : null;
  });
}
