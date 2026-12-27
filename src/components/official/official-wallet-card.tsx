import * as React from "react";

export const walletBalanceLabel = "Saldo não sincronizado";
// Zero is a presentation placeholder only until the wallet is connected.
// Never use this value for authorization, credit reservations or billing.
export const walletDisplayBalance = 0;

export function WalletAvatar({ initials }: { initials: string }) {
  return <span className="av"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.5" /></svg><b>{initials}</b></span>;
}

const menuPaths = {
  chevron: "m9 6 6 6-6 6",
  settings: "M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1",
  help: "M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6M12 17h.01",
  community: "M4 5h16v11H9l-5 4z",
  external: "M14 4h6v6m0-6-9 9M19 14v6H4V5h6",
  exit: "M10 4H5v16h5m4-12 4 4-4 4m4-4H9",
} as const;

export function WalletIcon({ name }: { name: keyof typeof menuPaths }) {
  return <svg className="i" viewBox="0 0 24 24" aria-hidden="true">{name === "settings" && <circle cx="12" cy="12" r="3" />}{name === "help" && <circle cx="12" cy="12" r="9" />}<path d={menuPaths[name]} /></svg>;
}

export function OfficialWalletCard({ initials, displayName, open, note, onNote, siteLink, signOut }: {
  initials: string;
  displayName: string;
  open: boolean;
  note: string;
  onNote: (message: string) => void;
  siteLink: React.ReactNode;
  signOut?: React.ReactNode;
}) {
  const manage = () => onNote("Gerenciamento da conta: integração em breve.");
  return <div className="wl-card" id="wl-card" role="dialog" aria-label="Minha conta e créditos" hidden={!open}>
    <button type="button" className="wl-head" onClick={manage}><WalletAvatar initials={initials} /><span><b>Minha conta</b><small>{displayName}</small></span><WalletIcon name="chevron" /></button>
    <div className="wl-box">
      <div className="wl-row"><span>Créditos restantes</span><span className="wl-credit-status" id="wl-balance-status">{walletBalanceLabel}</span></div>
      <div className="wl-stage">
        <span className="wl-dots" aria-hidden="true" />
        <span className="wl-num wl-big" aria-describedby="wl-balance-status">{walletDisplayBalance}</span>
        <span className="wl-dots wl-dots-right" aria-hidden="true" />
      </div>
      <button className="wl-buy" type="button" onClick={() => onNote("Compra de créditos ainda indisponível. Nenhuma cobrança foi realizada.")}>Comprar créditos</button>
      <p className="wl-credit-caption">Créditos apenas para imagens e vídeos Shopee Afiliado.</p>
    </div>
    <div className="wl-menu">
      <button type="button" onClick={manage}><WalletIcon name="settings" />Gerenciar conta</button>
      <button type="button" onClick={() => onNote("Central de ajuda: em breve.")}><WalletIcon name="help" />Central de ajuda</button>
      <button type="button" onClick={() => onNote("Comunidade: em breve.")}><WalletIcon name="community" />Entrar na comunidade</button>
      {siteLink}<hr />{signOut}
    </div>
    {note && <p className="wl-notice" role="status">{note}</p>}
  </div>;
}
