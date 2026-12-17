import { z } from "zod";

const controlledReference = z.string().trim().min(3).max(200)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$/);

const schema = z.object({
  policyKey: z.string().regex(/^[a-z][a-z0-9_]{2,63}$/),
  reviewDecision: z.enum(["approved", "rejected", "changes_requested", "withdrawn"]),
  retentionTrigger: z.string().trim().min(8).max(1000),
  retentionPeriodDays: z.number().int().min(1).max(36500).nullable(),
  disposition: z.enum(["delete", "anonymize", "aggregate", "archive", "manual_review"]).nullable(),
  legalBasisReference: controlledReference,
  approvalReference: controlledReference,
  approvalDocumentSha256: z.string().trim().nullable()
}).superRefine((input, context) => {
  if (input.reviewDecision === "approved") {
    if (input.retentionPeriodDays === null) context.addIssue({ code: "custom", path: ["retentionPeriodDays"], message: "Retention period required." });
    if (input.disposition === null) context.addIssue({ code: "custom", path: ["disposition"], message: "Disposition required." });
    if (!input.approvalDocumentSha256 || !/^[0-9a-f]{64}$/.test(input.approvalDocumentSha256)) {
      context.addIssue({ code: "custom", path: ["approvalDocumentSha256"], message: "Approval SHA-256 required." });
    }
  } else if (input.retentionPeriodDays !== null || input.disposition !== null || input.approvalDocumentSha256 !== null) {
    context.addIssue({ code: "custom", path: ["reviewDecision"], message: "Non-approved decisions cannot carry active retention settings." });
  }
});

export type RetentionPolicyReviewInput = z.infer<typeof schema>;
export function parseRetentionPolicyReviewInput(input: unknown) {
  return schema.safeParse(input);
}
