import { z } from "zod";

export const marketplaceCapabilityKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_.:-]{1,99}$/);

export const marketplaceCapabilityInputSchema = z.object({
  hub: z.enum(["seller", "affiliate"]),
  connectionId: z.string().uuid(),
  capabilityKey: marketplaceCapabilityKeySchema,
  operation: z.enum(["read", "write"])
}).strict();

export type MarketplaceCapabilityInput = z.infer<typeof marketplaceCapabilityInputSchema>;


export function canRoleUseMarketplaceOperation(
  role: "owner" | "admin" | "member" | "analyst",
  operation: "read" | "write"
): boolean {
  return operation === "read" || role !== "analyst";
}
