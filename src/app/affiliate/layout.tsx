import type { ReactNode } from "react";
import { WorkspaceSessionProvider } from "@/components/workspace-session-provider";
import { getWorkspaceShellAccount } from "@/lib/supabase/workspace-account";

export const dynamic = "force-dynamic";

export default async function AffiliateLayout({ children }: Readonly<{ children: ReactNode }>) {
  const account = await getWorkspaceShellAccount();
  return (
    <WorkspaceSessionProvider key={account?.scopeKey ?? "preview"} account={account ? { displayName: account.displayName } : null}>
      {children}
    </WorkspaceSessionProvider>
  );
}
