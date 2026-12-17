import { z } from "zod";

export const marketplaceCapabilityKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_.:-]{1,99}$/);

export const marketplaceCapabilityInputSchema = z.object({
  hub: z.enum(["seller", "affiliate"]),
  connectionId: z.string().uuid(),
  capabilityKey: marketplaceCapabilityKeySchema
}).strict();

export type MarketplaceCapabilityInput = z.infer<typeof marketplaceCapabilityInputSchema>;
