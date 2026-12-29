import { z } from "zod";

export const CREATION_HISTORY_LIMIT = 20;
export const creationHistoryItem = z.object({
  jobKey: z.string().regex(/^[a-f0-9]{64}$/),
  productName: z.string().min(1).max(100),
  format: z.enum(["image", "video"]),
  status: z.enum(["reserved", "dispatching", "reconciliation_required", "capture_pending", "release_pending", "succeeded", "failed", "cancelled"]),
  createdAt: z.iso.datetime({ offset: true }),
  creditState: z.enum(["reserved", "captured", "released", "unverified"]),
  assetId: z.string().uuid().transform(value => value.toLowerCase()).nullable(),
}).strict().refine(item => item.assetId === null || (item.status === "succeeded" && item.creditState === "captured"), "Only verified captured jobs can expose an asset")
  .refine(item => item.creditState === "unverified" ||
    (item.creditState === "captured" && item.status === "succeeded") ||
    (item.creditState === "released" && ["failed", "cancelled"].includes(item.status)) ||
    (item.creditState === "reserved" && !["succeeded", "failed", "cancelled"].includes(item.status)),
  "Credit state must match the verified job lifecycle");
export type CreationHistoryItem = z.infer<typeof creationHistoryItem>;
export type CreationHistoryResult =
  | { status: "closed" | "denied" | "unavailable" }
  | { status: "ready"; items: CreationHistoryItem[] };

export const creationStatusLabels: Record<CreationHistoryItem["status"], string> = {
  reserved: "Aguardando processamento",
  dispatching: "Envio em andamento",
  reconciliation_required: "Em verificação",
  capture_pending: "Finalizando criação",
  release_pending: "Finalizando liberação",
  succeeded: "Concluída",
  failed: "Falhou",
  cancelled: "Cancelada",
};

export const creationCreditLabels: Record<CreationHistoryItem["creditState"], string> = {
  reserved: "Créditos reservados",
  captured: "Créditos cobrados",
  released: "Créditos liberados",
  unverified: "Situação dos créditos em verificação",
};
