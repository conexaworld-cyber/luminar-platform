import { z } from "zod";

export const RETENTION_OPERATIONAL_EVIDENCE_KEYS = [
  "implementation_verified",
  "data_inventory_reconciled",
  "lifecycle_tests_passed",
  "accountable_owner_assigned",
  "monitoring_enabled"
] as const;

const policyKey = z.enum([
  "auth_identity",
  "profile_workspace",
  "marketplace_credentials",
  "marketplace_operational",
  "generated_assets",
  "credit_financial_ledger",
  "legal_acceptance_evidence",
  "privacy_request_evidence",
  "security_audit_logs",
  "product_analytics"
]);

const evidenceKey = z.enum(RETENTION_OPERATIONAL_EVIDENCE_KEYS);
const controlledReference = z.string().trim().min(3).max(200)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$/)
  .refine((value) => !/^https?:\/\//i.test(value), "Use a controlled evidence reference, not a URL.");
const sha256 = z.string().trim().regex(/^[0-9a-f]{64}$/);
const validUntil = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
});

const submitSchema = z.object({
  policyKey,
  evidenceKey,
  evidenceReference: controlledReference,
  evidenceSha256: sha256,
  validUntil
});

const reviewSchema = z.object({
  submissionEventId: z.string().uuid(),
  decision: z.enum(["validated", "rejected"]),
  decisionReference: controlledReference
});

export type RetentionOperationalEvidenceKey = (typeof RETENTION_OPERATIONAL_EVIDENCE_KEYS)[number];
export type RetentionOperationalEvidenceSubmission = z.infer<typeof submitSchema>;
export type RetentionOperationalEvidenceDecision = z.infer<typeof reviewSchema>;

export function parseRetentionOperationalEvidenceSubmission(input: unknown) {
  return submitSchema.safeParse(input);
}

export function parseRetentionOperationalEvidenceDecision(input: unknown) {
  return reviewSchema.safeParse(input);
}
