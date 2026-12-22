import Link from "next/link";
import { ArrowLeft, Clock3, Coins, LockKeyhole, ShieldCheck, Wallet } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { getHubCreditOverview } from "@/app/actions/hub-credits";
import type { HubId } from "@/lib/marketplaces";

const numberFormat = new Intl.NumberFormat("pt-BR");
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" });
const entryLabels: Record<string, string> = {
  grant: "Créditos adicionados",
  adjustment: "Ajuste de saldo",
  reserve: "Créditos reservados",
  capture: "Consumo confirmado",
  release: "Reserva liberada"
};

function CreditsEmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-neutral-300 bg-white px-5 py-10 text-center">
      <span className="mx-auto flex size-11 items-center justify-center rounded-xl bg-neutral-100 text-neutral-500"><Wallet size={20} aria-hidden="true" /></span>
      <h2 className="mt-4 text-sm font-semibold text-neutral-900">{title}</h2>
      <p className="mx-auto mt-1 max-w-lg text-sm leading-6 text-neutral-500">{description}</p>
    </div>
  );
}

export async function HubCreditsPage({ hub }: { hub: HubId }) {
  if (hub === "seller") {
    return (
      <WorkspaceShell hub="seller" activeItem="credits">
        <main className="mx-auto max-w-3xl px-6 py-12">
          <Link href="/seller" className="text-sm font-medium text-violet-700">Voltar ao Seller</Link>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight">Seller sem consumo de créditos</h1>
          <p className="mt-3 leading-7 text-neutral-600">Todas as ferramentas do Seller funcionam sem saldo de créditos, em qualquer marketplace.</p>
        </main>
      </WorkspaceShell>
    );
  }
  const result = await getHubCreditOverview(hub);
  const title = "Créditos do Afiliado";
  const backHref = "/affiliate";

  return (
    <WorkspaceShell hub={hub} activeItem="credits">
      <main className="mx-auto w-full max-w-[1180px] space-y-7 px-4 py-7 sm:px-6 sm:py-9 lg:px-9">
        <div>
          <Link href={backHref} className="inline-flex min-h-9 items-center gap-2 text-sm font-medium text-neutral-500 hover:text-neutral-900">
            <ArrowLeft size={15} aria-hidden="true" /> Voltar ao ambiente
          </Link>
          <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-violet-700">Carteira do workspace</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] text-neutral-950">{title}</h1>
              <p className="mt-2 text-sm leading-6 text-neutral-500">Somente a geração de imagens e vídeos para afiliados da Shopee usa créditos. Garimpo, planejamento e demais marketplaces não consomem saldo.</p>
            </div>
            <span className="inline-flex min-h-8 items-center gap-2 self-start rounded-full border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-500 sm:self-auto">
              <LockKeyhole size={13} aria-hidden="true" /> Consulta somente leitura
            </span>
          </div>
        </div>

        {result.status !== "success" ? (
          <CreditsEmptyState
            title={result.status === "disabled" ? "A carteira será habilitada após a ativação segura da conta" :
              result.status === "unauthenticated" ? "Entre para consultar sua carteira" :
              result.status === "legal_required" ? "Aceite os documentos vigentes para continuar" :
              result.status === "workspace_required" ? "Selecione um workspace" :
              result.status === "forbidden" ? "Você não tem acesso a esta carteira" :
              "Não foi possível carregar a carteira"}
            description="Nenhum saldo ou movimentação é estimado. A consulta depende de autenticação, aceite legal e acesso ativo ao workspace."
          />
        ) : (
          <>
            <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6" aria-label="Resumo de créditos">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-neutral-500">{result.workspaceName}</p>
                  <p className="mt-1 text-xs text-neutral-400">{result.entitlement?.status === "active" ? "Plano ativo" : "Acesso ao hub não ativado"}</p>
                </div>
                <span className="flex size-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><Coins size={19} aria-hidden="true" /></span>
              </div>
              {result.account ? (
                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  <div><p className="text-xs text-neutral-500">Saldo total</p><p className="mt-1 text-2xl font-semibold tabular-nums">{numberFormat.format(result.account.balance)}</p></div>
                  <div><p className="text-xs text-neutral-500">Reservados</p><p className="mt-1 text-2xl font-semibold tabular-nums">{numberFormat.format(result.account.reserved)}</p></div>
                  <div><p className="text-xs text-neutral-500">Disponíveis</p><p className="mt-1 text-2xl font-semibold tabular-nums">{numberFormat.format(result.account.available)}</p></div>
                </div>
              ) : (
                <div className="mt-6 rounded-xl bg-neutral-50 px-4 py-5">
                  <p className="text-sm font-semibold text-neutral-800">Carteira ainda não provisionada</p>
                  <p className="mt-1 text-sm text-neutral-500">Nenhum saldo inicial foi criado para este workspace e ambiente.</p>
                </div>
              )}
              <div className="mt-5 flex items-start gap-2 border-t border-neutral-100 pt-4 text-xs leading-5 text-neutral-500">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-neutral-400" aria-hidden="true" />
                Os créditos são vinculados ao workspace e ao ambiente. Esta tela não permite adicionar, transferir ou alterar saldo.
              </div>
            </section>

            {result.reservations.length > 0 && (
              <section aria-labelledby="reservations-title">
                <div className="mb-3 flex items-center gap-2"><Clock3 size={17} className="text-neutral-500" aria-hidden="true" /><h2 id="reservations-title" className="text-base font-semibold">Consumos pendentes</h2></div>
                <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
                  {result.reservations.map((reservation) => (
                    <div key={reservation.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-4 py-4 last:border-0 sm:px-5">
                      <div><p className="text-sm font-medium text-neutral-800">Reserva em processamento</p><p className="mt-1 text-xs text-neutral-500">{dateFormat.format(new Date(reservation.createdAt))}</p></div>
                      <p className="text-sm font-semibold tabular-nums text-neutral-800">{numberFormat.format(reservation.amount)} créditos</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section aria-labelledby="ledger-title">
              <div className="mb-3 flex items-center justify-between gap-3"><div><h2 id="ledger-title" className="text-base font-semibold">Histórico de movimentações</h2><p className="mt-1 text-xs text-neutral-500">Últimas 20 movimentações registradas.</p></div></div>
              {result.ledger.length ? (
                <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
                  {result.ledger.map((entry) => (
                    <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-4 py-4 last:border-0 sm:px-5">
                      <div><p className="text-sm font-medium text-neutral-800">{entryLabels[entry.type] ?? "Movimentação"}</p><p className="mt-1 text-xs text-neutral-500">{dateFormat.format(new Date(entry.createdAt))}</p></div>
                      <p className={entry.amount < 0 ? "text-sm font-semibold tabular-nums text-neutral-800" : "text-sm font-semibold tabular-nums text-emerald-700"}>{entry.amount > 0 ? "+" : ""}{numberFormat.format(entry.amount)} créditos</p>
                    </div>
                  ))}
                </div>
              ) : (
                <CreditsEmptyState title="Nenhuma movimentação registrada" description="As entradas e os consumos aparecerão aqui quando a carteira for ativada." />
              )}
            </section>
          </>
        )}
        <footer className="border-t border-neutral-200 pt-4 text-xs leading-5 text-neutral-400">A carteira é compartilhada pelos membros autorizados do workspace e mantém um histórico auditável.</footer>
      </main>
    </WorkspaceShell>
  );
}
