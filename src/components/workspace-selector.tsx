"use client";

import { useEffect, useId, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { selectActiveWorkspace } from "@/app/actions/workspace";
import type { WorkspaceSwitcherOptions } from "@/lib/workspace-types";

export function WorkspaceSelector({ options }: { options: WorkspaceSwitcherOptions | null }) {
  const router = useRouter();
  const selectorId = useId();
  const workspaces = options?.workspaces ?? [];
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState(options?.selectedWorkspaceId ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setSelectedWorkspaceId(options?.selectedWorkspaceId ?? "");
  }, [options?.selectedWorkspaceId]);

  if (workspaces.length === 0) return null;

  async function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextWorkspaceId = event.target.value;
    const previousWorkspaceId = selectedWorkspaceId;
    setSelectedWorkspaceId(nextWorkspaceId);
    setError("");
    setPending(true);

    try {
      const result = await selectActiveWorkspace({ workspaceId: nextWorkspaceId });
      if (result.status !== "success") {
        setSelectedWorkspaceId(previousWorkspaceId);
        setError(result.message);
        return;
      }
      router.refresh();
    } catch {
      setSelectedWorkspaceId(previousWorkspaceId);
      setError("Não foi possível trocar de workspace. Tente novamente.");
    } finally {
      setPending(false);
    }
  }

  if (workspaces.length === 1) {
    return (
      <div className="max-w-[190px] min-w-0 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5">
        <span className="block text-[10px] font-medium uppercase tracking-wide text-neutral-400">Workspace</span>
        <span className="block truncate text-xs font-semibold text-neutral-700" title={workspaces[0].name}>{workspaces[0].name}</span>
      </div>
    );
  }

  return (
    <div className="max-w-[210px] min-w-[150px]">
      <label htmlFor={selectorId} className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-neutral-400">
        Workspace
      </label>
      <select
        id={selectorId}
        aria-label="Selecionar workspace"
        value={selectedWorkspaceId}
        disabled={pending}
        onChange={handleChange}
        className="min-h-9 w-full rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-semibold text-neutral-700 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100 disabled:cursor-wait disabled:opacity-60"
      >
        {!selectedWorkspaceId ? <option value="">Selecione um workspace</option> : null}
        {workspaces.map((workspace) => (
          <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
        ))}
      </select>
      {error ? <p role="alert" className="mt-1 text-[11px] text-rose-700">{error}</p> : null}
    </div>
  );
}
