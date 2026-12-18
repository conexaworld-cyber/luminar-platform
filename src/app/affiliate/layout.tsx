import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

export default function AffiliateLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
