"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setShopeeFavorite } from "@/app/actions/shopee-garimpo";
import type { FavoritesListResult } from "@/lib/affiliate/favorites-contract";

export function ShopeeAccountFavorites({ result }: { result: FavoritesListResult }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  if (result.status === "error") return <section className="mt-6 rounded-xl border border-neutral-200 bg-white p-4">
    <h2 className="text-sm font-semibold">Favoritos da conta</h2>
    <p role="alert" className="mt-2 text-sm text-neutral-600">{result.message}</p>
  </section>;
  const { rows, workspaceId } = result;
  return <section className="mt-6 rounded-xl border border-neutral-200 bg-white p-5" aria-labelledby="account-favorites-title" aria-busy={pending}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="account-favorites-title" className="text-base font-semibold text-neutral-900">Favoritos da conta ({rows.length}/20)</h2>
      <button type="button" className="min-h-11 px-3 text-sm font-medium text-violet-700" disabled={pending}
        onClick={() => startTransition(() => router.refresh())}>Atualizar lista</button>
    </div>
    <p className="mt-2 text-sm text-neutral-600">Referências salvas por conta neste workspace. Preço, comissão e nome precisam de uma nova consulta à Shopee.</p>
    {message && <p role="status" className="mt-2 text-sm text-neutral-700">{message}</p>}
    {rows.length === 0 ? <p className="mt-4 text-sm text-neutral-600">Nenhum favorito salvo na conta.</p> :
      <ul className="mt-3 divide-y divide-neutral-100">
        {rows.map(row => <li key={row.shop_id + ":" + row.item_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0"><p className="break-all text-sm font-medium text-neutral-900">Produto {row.item_id}</p>
            <p className="break-all text-xs text-neutral-600">Loja {row.shop_id}</p></div>
          <button type="button" aria-label={"Remover produto " + row.item_id + " da conta"} disabled={pending}
            className="min-h-11 px-3 text-sm font-semibold text-violet-700 disabled:opacity-50"
            onClick={() => startTransition(async () => {
              setMessage("");
              try {
                const change = await setShopeeFavorite({ workspaceId, shopId: row.shop_id, itemId: row.item_id, saved: false });
                setMessage(change.status === "success" ? "Favorito removido." : change.message);
                router.refresh();
              } catch { setMessage("Não foi possível alterar o favorito. Tente atualizar a lista."); }
            })}>Remover</button>
        </li>)}
      </ul>}
  </section>;
}
