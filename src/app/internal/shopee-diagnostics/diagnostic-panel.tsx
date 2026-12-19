"use client";

import { useState } from "react";

type DiagnosticReport = {
  status: "success" | "error";
  elapsedMs: number;
  returnedProductCount?: number;
  page?: number;
  hasNextPage?: boolean;
  sampleFields?: string[];
  message?: string;
  providerCode?: number | string | null;
  providerMessage?: string | null;
};

export function ShopeeDiagnosticPanel() {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<DiagnosticReport | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  async function runDiagnostic() {
    setLoading(true);
    setReport(null);
    setRequestError(null);

    try {
      const response = await fetch("/api/internal/shopee-affiliate/diagnostic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "RUN_SINGLE_READ_ONLY_SHOPEE_TEST" }),
        cache: "no-store"
      });
      const result = await response.json() as DiagnosticReport;

      if (!response.ok) {
        // Preserve the sanitized provider code returned by the server.
        // The API response contains no credentials or signed request material.
        setReport(result);
        return;
      }

      setReport(result);
    } catch {
      setRequestError("Falha de comunicação ao executar o diagnóstico.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-[var(--border)] bg-white p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[var(--foreground)]">
            Verificar conexão
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">
            Executa uma única consulta GraphQL com limite de um produto. O relatório
            mostra somente status, latência e nomes dos campos recebidos.
          </p>
        </div>
        <button
          type="button"
          onClick={runDiagnostic}
          disabled={loading}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#6558d3] px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Consultando Shopee…" : "Executar diagnóstico"}
        </button>
      </div>

      {requestError ? (
        <p role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-700">
          {requestError}
        </p>
      ) : null}

      {report?.status === "success" ? (
        <div role="status" className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <p className="text-sm font-semibold text-[var(--foreground)]">
            Conexão autenticada e consulta concluída
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-[var(--muted)]">Latência</dt>
              <dd className="mt-1 font-medium tabular-nums">{report.elapsedMs} ms</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Produtos retornados</dt>
              <dd className="mt-1 font-medium tabular-nums">{report.returnedProductCount ?? 0}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Página</dt>
              <dd className="mt-1 font-medium tabular-nums">{report.page ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Próxima página</dt>
              <dd className="mt-1 font-medium">{report.hasNextPage ? "Sim" : "Não"}</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-[var(--muted)]">
            Campos recebidos: {(report.sampleFields ?? []).join(", ") || "nenhum"}.
          </p>
        </div>
      ) : null}

      {report?.status === "error" ? (
        <p role="alert" className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-[var(--foreground)]">
          {report.message} Código do provedor: {report.providerCode ?? "não informado"}. {report.providerMessage ? `Detalhe: ${report.providerMessage}` : ""}
        </p>
      ) : null}
    </section>
  );
}
