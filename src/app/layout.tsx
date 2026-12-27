import type { Metadata } from "next";
import "./globals.css";
import { officialScrollCss } from "@/components/official/scroll-policy";

export const metadata: Metadata = {
  title: "Luminar — Inteligência para vender e crescer",
  description: "Plataforma multimarketplace de inteligência comercial e produtividade."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <head><style>{officialScrollCss}</style></head>
      <body>{children}</body>
    </html>
  );
}