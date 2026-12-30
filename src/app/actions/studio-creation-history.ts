"use server";

import { resolveMediaLibrary } from "@/lib/affiliate/media-library-access";
import type { CreationHistoryResult } from "@/lib/affiliate/media-creation-history";

// No client-supplied identity, workspace, status or cursor. All access is
// reauthorized by the existing disposable-only gate and the authenticated RPC.
export async function readStudioCreationHistory(): Promise<CreationHistoryResult> {
  const access = await resolveMediaLibrary();
  if (access.status !== "ready") return { status: access.status };
  try {
    return { status: "ready", items: await access.library.listHistory(access.workspaceId) };
  } catch {
    return { status: "unavailable" };
  }
}
