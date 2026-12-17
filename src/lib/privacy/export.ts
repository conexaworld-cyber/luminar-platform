export type ExportSubject = {
  userId: string;
  email: string | null;
  accountCreatedAt: string;
};

export type ExportCollections = {
  profile: Record<string, unknown> | null;
  ownedWorkspaces: Record<string, unknown>[];
  memberships: Record<string, unknown>[];
  legalAcceptances: Record<string, unknown>[];
  privacyRequests: Record<string, unknown>[];
};

const ROW_LIMIT = 1000;

export function buildPersonalDataExport(
  subject: ExportSubject,
  collections: ExportCollections,
  generatedAt = new Date().toISOString()
) {
  const bounded = {
    ownedWorkspaces: collections.ownedWorkspaces.slice(0, ROW_LIMIT),
    memberships: collections.memberships.slice(0, ROW_LIMIT),
    legalAcceptances: collections.legalAcceptances.slice(0, ROW_LIMIT),
    privacyRequests: collections.privacyRequests.slice(0, ROW_LIMIT)
  };
  const truncatedCollections = Object.entries({
    workspaces_created_by_you: collections.ownedWorkspaces,
    your_workspace_memberships: collections.memberships,
    legal_acceptances: collections.legalAcceptances,
    privacy_requests: collections.privacyRequests
  }).filter(([, rows]) => rows.length > ROW_LIMIT).map(([name]) => name);

  return {
    format: "luminar-personal-data-export",
    format_version: 1,
    generated_at: generatedAt,
    subject: {
      user_id: subject.userId,
      email: subject.email,
      account_created_at: subject.accountCreatedAt
    },
    data: {
      profile: collections.profile,
      workspaces_created_by_you: bounded.ownedWorkspaces,
      your_workspace_memberships: bounded.memberships,
      legal_acceptances: bounded.legalAcceptances,
      privacy_requests: bounded.privacyRequests
    },
    coverage: {
      included_sources: [
        "auth.users (basic account identity only)",
        "public.profiles",
        "public.workspaces (only rows created by the account)",
        "public.workspace_members (only the account's own membership rows)",
        "public.user_legal_acceptances",
        "public.legal_document_versions (document metadata referenced by your acceptances)",
        "public.privacy_requests"
      ],
      excluded_not_currently_persisted: [
        "marketplace credentials and tokens",
        "wallets, credits, subscriptions and billing records",
        "generated media and uploaded assets",
        "marketplace operational data",
        "analytics and external-provider logs"
      ],
      truncated_collections: truncatedCollections,
      privacy: "No passwords, session tokens, API keys, secrets, document bodies, or other workspace members' personal data are included.",
      row_limit_per_collection: ROW_LIMIT
    }
  };
}
