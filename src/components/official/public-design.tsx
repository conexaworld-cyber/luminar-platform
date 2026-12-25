"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { landingMarkup } from "./landing-markup";
import { planosMarkup } from "./planos-markup";
import "./landing.css";
import "./planos.css";

export function OfficialLanding() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const observers: IntersectionObserver[] = [];
    const later = (fn: () => void, delay: number) => timers.push(setTimeout(fn, delay));
    function words(id: string, segments: { text: string; className?: string }[]) {
      const container = el!.querySelector("#" + id);
      if (!container) return;
      container.replaceChildren();
      segments.forEach(segment => {
        segment.text.split(" ").forEach(word => {
          const span = document.createElement("span");
          span.className = "word" + (segment.className ? " " + segment.className : "");
          span.textContent = word;
          container.append(span, document.createTextNode(" "));
        });
      });
      const spans = Array.from(container.querySelectorAll<HTMLElement>(".word"));
      const reveal = () => spans.forEach((word, i) => {
        if (reduced) word.classList.add("visible");
        else later(() => { word.classList.add("visible"); word.style.animationDelay = i * 0.06 + "s"; }, i * 60);
      });
      if (reduced || !("IntersectionObserver" in window)) reveal();
      else {
        const observer = new IntersectionObserver(entries => {
          if (entries.some(entry => entry.isIntersecting)) { reveal(); observer.disconnect(); }
        }, { threshold: 0.3 });
        observer.observe(container);
        observers.push(observer);
      }
    }
    words("about-heading", [
      { text: "Sou Marcus," }, { text: "um afiliado Shopee.", className: "italic-text" },
      { text: "Tenho habilidades em estratégia de produtos, vídeos virais e vendas diárias." }
    ]);
    words("features-title", [{ text: "Fluxos de trabalho de nível de estúdio para criadores visionários." }]);
    words("features-subtitle", [{ text: "Elevando o padrão de criação. O estúdio definitivo para criadores da Shopee." }]);
    const body = el.querySelector("#about-body");
    if (body) {
      body.replaceChildren();
      "Nos últimos sete anos, trabalhei como afiliado na Shopee, mas antes da Luminar enfrentava muitas dificuldades com outras plataformas e várias limitações técnicas. Juntos, superamos cada desafio e hoje conquisto resultados consistentes e vendas reais.".split("").forEach(char => {
        const span = document.createElement("span"); span.className = "char"; span.textContent = char; body.append(span);
      });
    }
    let cardsRevealed = false;
    function update() {
      if (body) {
        const progress = Math.max(0, Math.min(1, (window.innerHeight * 0.8 - body.getBoundingClientRect().top) / (window.innerHeight * 0.6)));
        const chars = Array.from(body.querySelectorAll(".char"));
        chars.forEach((char, i) => char.classList.toggle("lit", reduced || progress >= i / chars.length));
      }
      const grid = el!.querySelector("#features-grid");
      if (grid && !cardsRevealed && (reduced || grid.getBoundingClientRect().top < window.innerHeight - 100)) {
        cardsRevealed = true;
        grid.querySelectorAll(".feature-card").forEach((card, i) => reduced ? card.classList.add("visible") : later(() => card.classList.add("visible"), i * 150));
      }
    }
    window.addEventListener("scroll", update, { passive: true });
    update();
    return () => { window.removeEventListener("scroll", update); observers.forEach(o => o.disconnect()); timers.forEach(clearTimeout); };
  }, []);

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-soon]");
    if (!button) return;
    const status = event.currentTarget.querySelector("#ft-msg");
    if (button.textContent === "Termos de Uso") { window.location.assign("/legal/terms"); return; }
    if (button.textContent === "Política de Privacidade") { window.location.assign("/legal/privacy"); return; }
    if (status) status.textContent = button.textContent + ": em breve.";
  }
  return (
    <div ref={root} className="official-landing" onClick={handleClick}>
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
      if (status) status.textContent = "Plano " + button.dataset.plan + ": o contato com especialista estará disponível em breve.";
    }
  }
  return <div className="official-planos" onClick={handleClick}>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;700;800&display=swap" />
    <div dangerouslySetInnerHTML={{ __html: planosMarkup }} />
  </div>;
}
