import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Luminar — Inteligência para vender e crescer",
  description: "Plataforma multimarketplace de inteligência comercial e produtividade."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}