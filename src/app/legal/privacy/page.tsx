import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import styles from "@/components/legal/legal-document.module.css";
import { getCurrentLegalDocuments } from "@/lib/legal/legal-documents";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Política de Privacidade — Luminar",
  robots: { index: false, follow: false }
};

export default async function PrivacyNoticePage() {
  const supabase = await createSupabaseServerClient();
  const documents = supabase ? await getCurrentLegalDocuments(supabase) : null;
  const document = documents?.find((item) => item.document_type === "privacy_notice");

  return (
    <AuthShell
      activeStep="account"
      topLinkHref="/register"
      topLinkLabel="Voltar ao cadastro"
      eyebrow="DOCUMENTO LEGAL"
      title="Política de Privacidade"
      description="Consulte a versão vigente para entender como a Luminar trata os dados pessoais."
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
            A Luminar ainda não publicou uma versão final da Política de Privacidade. O cadastro real permanece bloqueado
            até que o inventário de dados, finalidades, bases legais, operadores, retenção e canais de privacidade sejam revisados.
          </p>
          <p>Esta página não representa uma política publicada nem solicita consentimento genérico para tratamentos de dados.</p>
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-4">
        <Link className="text-sm font-semibold text-violet-700 hover:text-violet-900" href="/privacy">
          Privacidade e seus dados
        </Link>
        <Link className="text-sm font-semibold text-violet-700 hover:text-violet-900" href="/register">
          Voltar ao cadastro
        </Link>
      </div>
    </AuthShell>
  );
}
