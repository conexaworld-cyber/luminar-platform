import "server-only";

import { createHash } from "node:crypto";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { LegalDocumentType, LegalDocumentVersionRef } from "@/lib/legal/consent-token";

type SupabaseAuthClient = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

export type CurrentLegalDocument = LegalDocumentVersionRef & {
  document_path: "/legal/terms" | "/legal/privacy";
  content_text: string;
  published_at: string;
};

const DOCUMENT_PATHS: Record<LegalDocumentType, CurrentLegalDocument["document_path"]> = {
  terms_of_use: "/legal/terms",
  privacy_notice: "/legal/privacy"
};

export async function getCurrentLegalDocuments(
  supabase: SupabaseAuthClient
): Promise<CurrentLegalDocument[] | null> {
  const { data, error } = await supabase
    .from("legal_document_versions")
    .select("id, document_type, version, content_sha256, document_path, content_text, published_at")
    .eq("status", "published")
    .eq("is_current", true)
    .order("document_type", { ascending: true });

  if (error || !data || data.length !== 2) return null;
  const documents = data as CurrentLegalDocument[];
  const types = new Set(documents.map((document) => document.document_type));

  if (!types.has("terms_of_use") || !types.has("privacy_notice") || types.size !== 2) return null;

  for (const document of documents) {
    if (
      document.document_path !== DOCUMENT_PATHS[document.document_type] ||
      !document.published_at ||
      !document.content_text ||
      createHash("sha256").update(document.content_text, "utf8").digest("hex") !== document.content_sha256
    ) {
      return null;
    }
  }
  return documents;
}

export async function hasCurrentLegalAcceptances(supabase: SupabaseAuthClient): Promise<boolean> {
  const documents = await getCurrentLegalDocuments(supabase);
  if (!documents) return false;

  const documentIds = documents.map((document) => document.id);
  const { data, error } = await supabase
    .from("user_legal_acceptances")
    .select("document_version_id, action_type")
    .in("document_version_id", documentIds);

  if (error || !data) return false;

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
