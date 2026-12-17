import { z } from "zod";

export const creditOperationKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_.:-]{1,79}$/);

export const creditIdempotencyKeySchema = z
  .string()
  .min(8)
  .max(170)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/);

export const reserveHubCreditsSchema = z.object({
  hub: z.enum(["seller", "affiliate"]),
  operationKey: creditOperationKeySchema,
  idempotencyKey: creditIdempotencyKeySchema,
  credits: z.number().int().positive().max(1_000_000_000_000),
  quantity: z.number().int().positive().max(10_000).default(1),
  sourceRef: z.string().uuid().optional()
}).strict();

export const settleHubCreditReservationSchema = z.object({
  hub: z.enum(["seller", "affiliate"]),
  reservationId: z.string().uuid(),
  outcome: z.enum(["capture", "release"]),
  consumedCredits: z.number().int().nonnegative().max(1_000_000_000_000).optional()
}).strict().superRefine((value, context) => {
  if (value.outcome === "release" && value.consumedCredits !== undefined && value.consumedCredits !== 0) {
    context.addIssue({
      code: "custom",
      message: "Released reservations cannot have consumed credits",
      path: ["consumedCredits"]
    });
  }
});

export type ReserveHubCreditsInput = z.infer<typeof reserveHubCreditsSchema>;
export type SettleHubCreditReservationInput = z.infer<typeof settleHubCreditReservationSchema>;
