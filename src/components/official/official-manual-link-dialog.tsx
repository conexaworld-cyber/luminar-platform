"use client";

import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { generateManualShopeeAffiliateLink } from "@/app/actions/shopee-garimpo-links";
import { garimpoLinkFeedback } from "@/lib/affiliate/shopee-garimpo-link-request";
import { manualShopeeInvalidUrlMessage, parseManualShopeeProductUrl } from "@/lib/affiliate/shopee-manual-link";

const marketplaces = ["Shopee", "Amazon", "Mercado Livre", "Shein", "AliExpress"];
const unavailable = "A geração de links de afiliado ainda não está liberada neste ambiente.";
const uncertain = "Não foi possível confirmar a geração. Verifique antes de tentar novamente.";
const invalidate = (epoch:{current:number}) => {epoch.current++;};

type ManualLinkProps = {open:boolean;enabled:boolean;onClose:()=>void};

export function OfficialManualLinkDialog(props:ManualLinkProps) {
  return <ScopedManualLinkDialog key={String(props.enabled)} {...props} />;
}

function ScopedManualLinkDialog({open,enabled,onClose}:ManualLinkProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const epoch = useRef(0);
  const [busy,setBusy] = useState(false);
  const [url,setUrl] = useState("");
  const [marketplace,setMarketplace] = useState("Shopee");
  const [note,setNote] = useState("");
  const [result,setResult] = useState("");
  useLayoutEffect(()=>{
    const node=dialog.current;
    if (!open || !node) return;
    node.showModal();
    return ()=>{invalidate(epoch); if(node.open) node.close();};
  },[open]);
  // A permission change invalidates an in-flight response as well.
  useLayoutEffect(()=>{return ()=>{invalidate(epoch);};},[enabled]);

  function close() {
    epoch.current++;
    setUrl("");setMarketplace("Shopee");setNote("");setResult("");
    if(dialog.current?.open) dialog.current.close();
    onClose();
  }
  function clearOutput() {setNote("");setResult("");}
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !open) return;
    clearOutput();
    if (marketplace!=="Shopee") {setNote("A geração para este marketplace ainda não está disponível.");return;}
    if (!enabled) {setNote(unavailable);return;}
    const product=parseManualShopeeProductUrl(url);
    if (!product) {setNote(manualShopeeInvalidUrlMessage);return;}
    pending.current=true;setBusy(true);
    const ticket=epoch.current;
    try {
      const response=await generateManualShopeeAffiliateLink({marketplace:"shopee",url});
      if (epoch.current!==ticket) return;
      if (response.status==="error") {setNote(response.message);return;}
      const feedback=garimpoLinkFeedback({mode:"single",products:[product]},response);
      if (!feedback) {setNote(uncertain);return;}
      setResult(feedback.text);setNote(feedback.message);
    } catch {
      if (epoch.current===ticket) setNote(uncertain);
    } finally {pending.current=false;setBusy(false);}
  }
  async function copy() {
    if (!result || !enabled || !open) return;
    const ticket=epoch.current;
    try {
      await navigator.clipboard.writeText(result);
      if (epoch.current===ticket) setNote(previous=>"Link copiado."+(previous.includes("Histórico indisponível.") ? " Histórico indisponível." : ""));
    } catch {
      if (epoch.current===ticket) setNote(previous=>"Não foi possível copiar automaticamente. Selecione e copie o link abaixo."+(previous.includes("Histórico indisponível.") ? " Histórico indisponível." : ""));
    }
  }
  return <dialog ref={dialog} id="manual-link-dialog" className="modal manual-link-dialog" aria-labelledby="manual-link-title"
    aria-describedby="manual-link-description" onCancel={event=>{event.preventDefault();close();}}>
    <h2 id="manual-link-title">Gerar link</h2>
    <p className="sub" id="manual-link-description">Cole o endereço do produto e escolha o marketplace.</p>
    <form className="manual-link-form" onSubmit={submit} noValidate>
      <div><label className="l" htmlFor="lu">Endereço do produto</label>
        <input type="url" id="lu" placeholder="https://" value={url} maxLength={2048} disabled={busy}
          onChange={event=>{setUrl(event.target.value);clearOutput();}} autoFocus required /></div>
      <div><label className="l" htmlFor="lm">Marketplace</label>
        <select id="lm" value={marketplace} disabled={busy} onChange={event=>{setMarketplace(event.target.value);clearOutput();}}>
          {marketplaces.map(name=><option key={name}>{name}</option>)}
        </select></div>
      <div role="status" aria-live="polite" className="sub">{busy ? "Gerando link…" : note || (!enabled ? unavailable : "")}</div>
      {result && enabled && <div className="out"><b>{result}</b><button className="btn btn-dk btn-sm" type="button" onClick={copy}>Copiar</button></div>}
      <div className="row"><button className="btn btn-ln" type="button" onClick={close}>Fechar</button><button className="btn btn-or" type="submit" disabled={busy}>Gerar link</button></div>
    </form>
  </dialog>;
}
