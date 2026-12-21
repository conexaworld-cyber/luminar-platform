import "server-only";
import type { ShopeeGarimpoSearchResult } from "@/app/actions/shopee-garimpo";

type Page = Extract<ShopeeGarimpoSearchResult, {status:"success"}>;
const pages = new Map<string, { expires: number; value: Page }>();
const TTL = 60_000;
const CAPACITY = 100;

// Instance-local, bounded and short-lived. Callers must reauthorize and consume
// quota before reading. Store only normalized offers, without workspace/link data.
export function getGarimpoPage(key: string): Page | undefined {
  const entry = pages.get(key);
  if (!entry) return undefined;
  if (entry.expires <= Date.now()) {
    pages.delete(key);
    return undefined;
  }
  return structuredClone(entry.value);
}

export function putGarimpoPage(key: string, value: Page): void {
  const now = Date.now();
  for (const [id, entry] of pages) {
    if (entry.expires <= now) pages.delete(id);
  }
  pages.delete(key);
  if (pages.size >= CAPACITY) {
    const oldest = pages.keys().next().value;
    if (oldest !== undefined) pages.delete(oldest);
  }
  const copy = structuredClone(value);
  delete copy.linkWorkspaceId;
  pages.set(key, { expires: now + TTL, value: copy });
}

export function clearGarimpoPages(): void {
  pages.clear();
}
