import { headers } from "next/headers";

// An operator-attested, single-owner pilot is separate from public release.
export async function canUseHostedShopeeOwnerPilot(): Promise<boolean> {
  const branchHost = process.env.VERCEL_BRANCH_URL;
  return process.env.LUMINAR_SHOPEE_OWNER_PILOT === "true" &&
    process.env.VERCEL_ENV === "preview" &&
    process.env.VERCEL_GIT_COMMIT_REF === "integration/shopee-workspaces" &&
    !!branchHost && /^[a-z0-9-]+\.vercel\.app$/.test(branchHost) &&
    (await headers()).get("host") === branchHost &&
    process.env.NEXT_PUBLIC_SITE_URL === `https://${branchHost}`;
}

export async function canPreviewGarimpo(): Promise<boolean> {
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "integration/shopee-workspaces" ||
    process.env.LUMINAR_GARIMPO_INTERNAL_PREVIEW !== "true" ||
    process.env.LUMINAR_SHOPEE_OWNER_PILOT === "true" ||
    process.env.LUMINAR_AFFILIATE_SEARCH_RELEASED === "true"
  ) return false;

  // The project protects Vercel preview domains with SSO. Exclude custom domains.
  const host = (await headers()).get("host");
  return !!host && host.endsWith(".vercel.app") &&
    (host === process.env.VERCEL_URL || host === process.env.VERCEL_BRANCH_URL);
}
