import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import styles from "@/components/legal/legal-document.module.css";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Termos de Uso — Luminar",
  robots: { index: false, follow: false }
};

export default async function TermsOfUsePage() {
  const supabase = await createSupabaseServerClient();
  const documents = supabase ? await getCurrentLegalDocuments(supabase) : null;
  const document = documents?.find((item) => item.document_type === "terms_of_use");

  return (
    <AuthShell
      activeStep="account"
      topLinkHref="/register"
      topLinkLabel="Voltar ao cadastro"
      eyebrow="DOCUMENTO LEGAL"
      title="Termos de Uso"
      description="Consulte a versão vigente antes de aceitar os termos da Luminar."
    >
      {document ? (
        <>
          <p className={styles.draftNotice}>
            Versão {document.version} · Publicada em {new Intl.DateTimeFormat("pt-BR").format(new Date(document.published_at))}
          </p>
          <pre className={styles.documentText}>{document.content_text}</pre>
        </>
      ) : (
        <div className={styles.draftNotice}>
          <strong>Documento em elaboração — ainda não vigente.</strong>
          <p>
            A Luminar ainda não publicou uma versão final dos Termos de Uso. O cadastro real permanece bloqueado
            até que o documento seja preenchido, revisado e aprovado.
          </p>
          <p>Esta página não representa um contrato nem cria obrigações entre as partes.</p>
        </div>
      )}
      <div className="mt-6">
        <Link className="text-sm font-semibold text-violet-700 hover:text-violet-900" href="/register">
          Voltar ao cadastro
        </Link>
      </div>
    </AuthShell>
  );
}
