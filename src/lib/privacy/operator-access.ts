export type PrivacyAdminPermissions = {
  canAccessQueue: boolean;
  canManageRequests: boolean;
  canRecordLegalReview: boolean;
  canValidateOperationalEvidence: boolean;
  canAccessRetentionGovernance: boolean;
};

export function getPrivacyAdminPermissions(appMetadata: unknown): PrivacyAdminPermissions {
  if (!appMetadata || typeof appMetadata !== "object" || Array.isArray(appMetadata)) {
    return {
      canAccessQueue: false,
      canManageRequests: false,
      canRecordLegalReview: false,
      canValidateOperationalEvidence: false,
      canAccessRetentionGovernance: false
    };
  }

  const metadata = appMetadata as Record<string, unknown>;
  const canManageRequests = metadata.privacy_operator === true;
  const canRecordLegalReview = metadata.privacy_legal_reviewer === true;
  const canValidateOperationalEvidence = metadata.privacy_evidence_reviewer === true;
  const canAccessRetentionGovernance = canManageRequests || canRecordLegalReview || canValidateOperationalEvidence;

  return {
    canAccessQueue: canManageRequests || canRecordLegalReview,
    canManageRequests,
    canRecordLegalReview,
    canValidateOperationalEvidence,
    canAccessRetentionGovernance
  };
}
