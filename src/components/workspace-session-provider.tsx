"use client";

import { createContext, useContext, type ReactNode } from "react";

export type WorkspaceShellAccount = {
  displayName: string;
};

const WorkspaceShellAccountContext = createContext<WorkspaceShellAccount | null | undefined>(undefined);

export function WorkspaceSessionProvider({
  account,
  children
}: {
  account: WorkspaceShellAccount | null;
  children: ReactNode;
}) {
  return (
    <WorkspaceShellAccountContext.Provider value={account}>
      {children}
    </WorkspaceShellAccountContext.Provider>
  );
}

export function useWorkspaceShellAccount(): WorkspaceShellAccount | null {
  const account = useContext(WorkspaceShellAccountContext);
  if (account === undefined) {
    throw new Error("WorkspaceSessionProvider is required inside Seller and Affiliate routes.");
  }
  return account;
}
