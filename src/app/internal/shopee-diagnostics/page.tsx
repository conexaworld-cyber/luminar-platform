import { notFound } from "next/navigation";
import { ShopeeDiagnosticPanel } from "./diagnostic-panel";

export const dynamic = "force-dynamic";

export default function ShopeeDiagnosticsPage() {
  if (process.env.VERCEL_ENV !== "preview") {
    notFound();
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 py-16">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted-foreground)]">
        Luminar · Ferramentas internas
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[var(--foreground)]">
        Diagnóstico Shopee Affiliate
      </h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-[var(--muted-foreground)]">
        Esta página existe somente em prévias protegidas pela autenticação SSO da
        Vercel. A consulta é somente de leitura, usa limite de um produto e não
        reserva nem consome créditos de workspaces.
      </p>
      <ShopeeDiagnosticPanel />
    </main>
  );
}
