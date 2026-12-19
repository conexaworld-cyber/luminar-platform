import { z } from "zod";

// Keep the client contract aligned with the server-owned workspace_hub_action_prices catalog.
export const creditOperationKeySchema = z.string().regex(/^[a-z][a-z0-9._-]{2,119}$/);
export const creditIdempotencyKeySchema = z.string().min(8).max(128).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/);

export const reserveHubCreditsSchema = z.object({
  hub: z.enum(["seller", "affiliate"]),
  actionKey: creditOperationKeySchema,
  idempotencyKey: creditIdempotencyKeySchema
}).strict();

export type ReserveHubCreditsInput = z.infer<typeof reserveHubCreditsSchema>;
