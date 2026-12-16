import "server-only";

import type { CurrentLegalDocument } from "@/lib/legal/legal-documents";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function recordLegalAcceptancesForUser(
  userId: string,
  documents: CurrentLegalDocument[],
  occurredAt?: string
): Promise<boolean> {
  if (documents.length !== 2) return false;

  const admin = createSupabaseAdminClient();
  if (!admin) return false;

  const rows = documents.map((document) => ({
    user_id: userId,
    document_version_id: document.id,
    action_type: document.document_type === "terms_of_use"
      ? "accepted_terms"
      : "acknowledged_privacy",
    locale: "pt-BR",
    ...(occurredAt ? { occurred_at: occurredAt } : {})
  }));

  const { error: insertError } = await admin
    .from("user_legal_acceptances")
    .upsert(rows, {
      onConflict: "user_id,document_version_id",
      ignoreDuplicates: true
    });

  if (insertError) return false;

  const documentIds = documents.map((document) => document.id);
  const { data, error: readError } = await admin
    .from("user_legal_acceptances")
    .select("document_version_id, action_type")
    .eq("user_id", userId)
    .in("document_version_id", documentIds);

  if (readError || !data) return false;

  return documents.every((document) => {
    const expectedAction = document.document_type === "terms_of_use"
      ? "accepted_terms"
      : "acknowledged_privacy";

    return data.some(
      (acceptance) =>
        acceptance.document_version_id === document.id &&
        acceptance.action_type === expectedAction
    );
  });
}
