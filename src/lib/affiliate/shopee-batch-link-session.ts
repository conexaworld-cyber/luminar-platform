import "server-only";

import { createPersonalShopeeBatchLinks, createPersonalShopeeLink } from "./shopee-personal-link";
import { resolveShopeeEnrollmentAccess } from "./shopee-enrollment-session";
import { recordShopeeLinkHistory } from "./shopee-link-history";
import type { ShopeeBatchLinkResult, ShopeeLinkResult } from "./shopee-link-contract";

/** Resolve the actual authenticated owner on each authorization pass.
 * No browser action is registered: provider ownership/enrollment and
 * operational batch quota must be reviewed before connecting the UI. */
export async function generateShopeeBatchLinksForSession(input: unknown): Promise<ShopeeBatchLinkResult> {
  return createPersonalShopeeBatchLinks(input,authorize,recordShopeeLinkHistory);
}

async function authorize() {
  const access=await resolveShopeeEnrollmentAccess();
  return access ? {...access.identity,client:access.client} : null;
}

/** Future personal single-link route may use the same verified history pipeline. */
export async function generateShopeeSingleLinkForSession(input:unknown):Promise<ShopeeLinkResult> {
  return createPersonalShopeeLink(input,authorize,recordShopeeLinkHistory);
}
