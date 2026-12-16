import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { LegalReviewForm } from "@/components/auth/legal-review-form";
import { getCurrentLegalDocuments, hasCurrentLegalAcceptances } from "@/lib/legal/legal-documents";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import styles from "@/components/legal/legal-document.module.css";

export const dynamic = "force-dynamic";

export default async function LegalReviewPage() {
  if (!isAuthFeatureEnabled()) redirect("/login");

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login");

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email_confirmed_at) redirect("/login");

  const documents = await getCurrentLegalDocuments(supabase);
  if (documents && await hasCurrentLegalAcceptances(supabase)) redirect("/onboarding");

  return (
    <AuthShell
      activeStep="email"
      topLinkHref="/login"
      topLinkLabel="Voltar ao login"
      eyebrow="REVISÃO DE DOCUMENTOS"
      title="Antes de continuar, revise os documentos."
      description="As confirmações ficam associadas às versões exatas dos documentos vigentes."
      isAuthEnabled
    >
      {documents ? (
        <LegalReviewForm />
      ) : (
        <div className={styles.draftNotice}>
          <strong>Não há documentos legais vigentes disponíveis.</strong>
          <p>
            O acesso aos ambientes permanece bloqueado até que os Termos de Uso e a Política de Privacidade sejam publicados.
            Entre em contato com o suporte quando a Luminar disponibilizar as versões finais.
          </p>
        </div>
      )}
    </AuthShell>
  );
}
