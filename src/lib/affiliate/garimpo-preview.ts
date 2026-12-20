import { headers } from "next/headers";

export async function canPreviewGarimpo(): Promise<boolean> {
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "integration/shopee-workspaces" ||
    process.env.LUMINAR_GARIMPO_INTERNAL_PREVIEW !== "true" ||
    process.env.LUMINAR_AFFILIATE_SEARCH_RELEASED === "true"
  ) return false;

  // The project protects Vercel preview domains with SSO. Exclude custom domains.
  const host = (await headers()).get("host");
  return !!host && host.endsWith(".vercel.app") &&
    (host === process.env.VERCEL_URL || host === process.env.VERCEL_BRANCH_URL);
}
