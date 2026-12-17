"use client";
import { useEffect, useState } from "react";
import { ChevronDown, Layers3 } from "lucide-react";
import { listAvailableWorkspaces, selectActiveWorkspace } from "@/app/actions/workspace";
type WorkspaceOption = { id: string; name: string; role: string };
export function WorkspaceSelector() {
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void listAvailableWorkspaces().then((result) => {
      if (!active) return;
      if (result.status === "success") {
        setWorkspaces(result.workspaces);
        setSelectedId(result.selectedWorkspaceId ?? "");
      } else if (result.status === "unavailable") {
        setError("Não foi possível carregar seus workspaces.");
      }
    }).catch(() => {
      if (active) setError("Não foi possível carregar seus workspaces.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  if (loading) return null;
  if (workspaces.length === 0) {
    return error ? <span role="alert" className="max-w-[190px] text-xs text-red-600">{error}</span> : null;
  }
  const selected = workspaces.find((workspace) => workspace.id === selectedId);
  async function changeWorkspace(workspaceId: string) {
    setSaving(true);
    setError("");
    try {
      const result = await selectActiveWorkspace({ workspaceId });
      if (result.status !== "success") {
        setError(result.message);
        return;
      }
      setSelectedId(result.workspaceId);
      window.location.reload();
    } catch {
      setError("Não foi possível trocar de workspace. Tente novamente.");
    } finally { setSaving(false); }
  }
  return <div className="flex min-w-0 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5">
    <Layers3 size={15} className="shrink-0 text-violet-700" aria-hidden="true" />
    {workspaces.length === 1 ? <span className="max-w-[120px] truncate text-xs font-medium text-neutral-700 sm:max-w-[180px]" title={selected?.name}>{selected?.name ?? workspaces[0].name}</span> :
      <label className="flex min-w-0 items-center gap-1"><span className="sr-only">Workspace ativo</span>
        <select aria-label="Workspace ativo" value={selectedId} disabled={saving} onChange={(event) => void changeWorkspace(event.target.value)} className="max-w-[132px] truncate appearance-none bg-transparent pr-4 text-xs font-semibold text-neutral-700 outline-none disabled:opacity-60 sm:max-w-[190px]">
          {!selectedId ? <option value="">Selecione workspace</option> : null}
          {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
        </select><ChevronDown size={13} className="pointer-events-none -ml-4 shrink-0 text-neutral-400" aria-hidden="true" />
      </label>}
    {error ? <span role="alert" className="max-w-[190px] text-xs text-red-600">{error}</span> : null}
  </div>;
}
