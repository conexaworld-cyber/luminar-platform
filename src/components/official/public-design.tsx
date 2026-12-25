"use client";

import type { MouseEvent } from "react";
import { landingMarkup } from "./landing-markup";
import { planosMarkup } from "./planos-markup";
import "./landing.css";
import "./planos.css";

export function OfficialLanding() {
  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-soon]");
    if (!button) return;
    const status = event.currentTarget.querySelector("#ft-msg");
    if (status) status.textContent = "Recurso ainda não disponível.";
  }
  return (
    <div className="official-landing" onClick={handleClick}>
      {/* The official asset already declares the Figtree family. */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:ital,wght@0,300;0,400;0,500;0,700;0,800;1,500&display=swap" />
      <div dangerouslySetInnerHTML={{ __html: landingMarkup }} />
    </div>
  );
}

export function OfficialPlans() {
  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const root = event.currentTarget;
    const button = (event.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    if (button.dataset.who === "a" || button.dataset.who === "v") {
      const audience = button.dataset.who;
      root.querySelectorAll<HTMLButtonElement>("[data-who]").forEach((element) => {
        element.setAttribute("aria-pressed", String(element === button));
      });
      root.querySelectorAll<HTMLElement>("[data-a][data-v]").forEach((price) => {
        price.textContent = price.dataset[audience] ?? "";
      });
    } else if (button.dataset.plan) {
      const status = root.querySelector("#msg");
      if (status) status.textContent = "Contato para contratação ainda não disponível. Nenhum pagamento foi iniciado.";
    }
  }
  return <div className="official-planos" onClick={handleClick}>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;700;800&display=swap" />
    <div dangerouslySetInnerHTML={{ __html: planosMarkup }} />
  </div>;
}
