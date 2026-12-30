"use client";

import { useEffect, useRef, useState } from "react";
import { creationCreditLabels, creationStatusLabels, type CreationHistoryResult } from "@/lib/affiliate/media-creation-history";

const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

export function OfficialCreationHistory({ load }: { load: () => Promise<CreationHistoryResult> }) {
  const [snapshot, setSnapshot] = useState<{ source: typeof load; value: CreationHistoryResult } | null>(null);
  const result = snapshot?.source === load ? snapshot.value : null;
  const lifecycle = useRef({ version: 0, refreshing: false });
  // Invalidate before unmount and on loader change; never publish late data.
  useEffect(() => {
    let active = true;
    const scope = lifecycle.current;
    const epoch = ++scope.version;
    void load().then(value => { if (active && scope.version === epoch) setSnapshot({ source: load, value }); },
      () => { if (active && scope.version === epoch) setSnapshot({ source: load, value: { status: "unavailable" } }); });
    return () => { active = false; scope.version++; scope.refreshing = false; };
  }, [load]);
  async function refresh() {
    const scope = lifecycle.current;
    if (scope.refreshing || !result) return;
    scope.refreshing = true;
    const epoch = ++scope.version;
    setSnapshot(null);
    try {
      const value = await load();
      if (scope.version === epoch) setSnapshot({ source: load, value });
    } catch {
      if (scope.version === epoch) setSnapshot({ source: load, value: { status: "unavailable" } });
    } finally {
      if (scope.version === epoch) scope.refreshing = false;
    }
  }
  const message = !result ? "Consultando suas criações…" :
    result.status === "closed" ? "Histórico de mídia em preparação." :
    result.status === "denied" ? "Acesso às criações indisponível." :
    result.status === "unavailable" ? "Não foi possível consultar suas criações." :
    result.status === "ready" && result.items.length ? "Até 20 criações recentes da sua conta." : "Nenhuma criação de mídia encontrada.";
  return <div className="studio-history" aria-label="Histórico privado de mídia">
    <div className="card-h"><p className="sub" role="status">{message}</p>
      <button className="btn btn-ln btn-sm" type="button" disabled={!result} onClick={() => void refresh()}>Atualizar</button>
    </div>
    {result?.status === "ready" && result.items.length > 0 && <div className="hist">
      {result.items.map(item => <div key={item.jobKey}>
        <span className="two"><b>{item.productName}</b><span>{item.format === "video" ? "Vídeo" : "Imagem"} · {creationStatusLabels[item.status]} · <time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time></span><span className="credit-state">{creationCreditLabels[item.creditState]}</span></span>
        {item.status === "succeeded" && (item.assetId ?
          <a className="btn btn-ln btn-sm" href={"/api/affiliate/studio/library/" + item.assetId} aria-label={"Baixar " + item.productName}>Baixar</a> :
          <span className="sub">Arquivo indisponível</span>)}
      </div>)}
    </div>}
  </div>;
}
