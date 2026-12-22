import { z } from "zod";

export const LIBRARY_PATH = "/affiliate/studio/biblioteca";
export const LIBRARY_PAGE_SIZE = 20;
export const libraryAssetId = z.string().uuid().transform(value => value.toLowerCase());
const filter = z.enum(["todos", "imagens", "videos"]);
export type LibraryFilter = z.infer<typeof filter>;
const cursor = z.object({ registeredAt: z.iso.datetime({ offset: true }), assetId: libraryAssetId }).strict();
export type LibraryCursor = z.infer<typeof cursor>;
export type LibraryItem = {
  assetId: string; productName: string; mime: "image/png" | "image/jpeg" | "video/mp4";
  byteLength: number; registeredAt: string;
};
export function parseLibraryQuery(query: Record<string, string | string[] | undefined>) {
  const kind = filter.safeParse(query.tipo ?? "todos");
  if (!kind.success) return null;
  if (query.antes === undefined && query.id === undefined) return { filter: kind.data, cursor: null };
  const parsed = cursor.safeParse({ registeredAt: query.antes, assetId: query.id });
  return parsed.success ? { filter: kind.data, cursor: parsed.data } : null;
}
export function libraryHref(kind: LibraryFilter, before: LibraryCursor | null = null) {
  const params = new URLSearchParams();
  if (kind !== "todos") params.set("tipo", kind);
  if (before) { params.set("antes", before.registeredAt); params.set("id", before.assetId); }
  const query = params.toString();
  return LIBRARY_PATH + (query ? "?" + query : "");
}
export function libraryPage(rows: LibraryItem[], kind: LibraryFilter) {
  const page = rows.slice(0, LIBRARY_PAGE_SIZE);
  const last = page.at(-1);
  const next = rows.length > LIBRARY_PAGE_SIZE && last ? { registeredAt: last.registeredAt, assetId: last.assetId } : null;
  return { items: page.filter(row => kind === "todos" || (kind === "videos" ? row.mime === "video/mp4" : row.mime.startsWith("image/"))), next };
}
