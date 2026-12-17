"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { recordRetentionPolicyReview } from "@/app/actions/retention-policy-review";
import styles from "./retention-policy-admin-console.module.css";

type Decision = "approved" | "rejected" | "changes_requested" | "withdrawn";
type Disposition = "delete" | "anonymize" | "aggregate" | "archive" | "manual_review";
type LatestReview = {
  id: string;
  policy_key: string;
  policy_revision: number;
  review_decision: Decision;
  actor_user_id: string;
  actor_role: string;
  retention_trigger: string;
  retention_period_days: number | null;
  disposition: Disposition | null;
  legal_basis_reference: string;
  approval_reference: string;
  approval_document_sha256: string | null;
  reviewed_at: string;
  approved_at: string | null;
};
type Policy = {
  policy_key: string;
  data_category: string;
  system_area: string;
  processing_purpose: string;
  retention_trigger: string;
  latestReview: LatestReview | null;
};
type AccessState = "disabled" | "unauthenticated" | "forbidden" | "reauthenticate" | "unavailable" | "schema_unavailable" | "ready";

const decisionLabels: Record<Decision, string> = {
  approved: "Aprovada",
  rejected: "Rejeitada",
  changes_requested: "Ajustes solicitados",
  withdrawn: "Aprovação retirada"
};
const dispositionLabels: Record<Disposition, string> = {
  delete: "Excluir",
  anonymize: "Anonimizar",
  aggregate: "Agregar",
  archive: "Arquivar",
  manual_review: "Revisão manual"
};

export function RetentionPolicyAdminConsole({ access, policies }: { access: AccessState; policies: Policy[] }) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/">luminar<span>.</span></Link>
        <nav aria-label="Navegação administrativa">
          <Link href="/admin/privacy">Solicitações de privacidade</Link>
          <Link href="/privacy">Central de privacidade</Link>
        </nav>
      </header>
      <div className={styles.content}>
        <p className={styles.eyebrow}>AMBIENTE RESTRITO · REVISÃO JURÍDICA</p>
        <h1>Governança de retenção</h1>
        <p className={styles.intro}>
          Histórico versionado das decisões jurídicas por categoria de dados. Cada nova decisão substitui a anterior para fins de política atual, sem apagar o histórico.
        </p>
        {access !== "ready" ? (
          <section className={styles.notice} role="status">
            <strong>
              {access === "disabled" ? "Autenticação desativada" :
               access === "unauthenticated" ? "Sessão necessária" :
               access === "forbidden" ? "Acesso restrito ao revisor jurídico" :
               access === "reauthenticate" ? "Renovação de sessão necessária" :
               access === "schema_unavailable" ? "Migração de governança ainda não disponível" :
               "Serviço indisponível"}
            </strong>
            <p>
              {access === "disabled"
                ? "A autenticação permanece desligada. Esta área não permite registrar decisões no ambiente atual."
                : access === "unauthenticated"
                ? "Entre com uma conta confirmada e autorizada para revisão jurídica."
                : access === "forbidden"
                ? "A área exige a função privacy_legal_reviewer definida em app_metadata pelo administrador do Supabase."
                : access === "reauthenticate"
                ? "Por segurança, a sessão administrativa precisa ter sido renovada nos últimos 15 minutos."
                : access === "schema_unavailable"
                ? "A migração versionada ainda não está disponível no banco conectado. Nenhuma decisão foi gravada."
                : "Não foi possível carregar o histórico. Nenhuma política foi alterada."}
            </p>
            <Link href="/login">Ir para o acesso</Link>
          </section>
        ) : (
          <>
            <section className={styles.notice}>
              <strong>Registro de decisão não ativa execução</strong>
              <p>
                Mesmo uma revisão marcada como aprovada não inicia jobs, não calcula datas de expiração, não altera o ledger de aceite e não libera exclusões. A política de retenção só poderá ser operacionalizada em uma etapa técnica separada, após revisão de segurança.
              </p>
            </section>
            <section className={styles.summary}>
              <div><span>Categorias carregadas</span><strong>{policies.length}</strong></div>
              <div><span>Com revisão registrada</span><strong>{policies.filter((policy) => policy.latestReview !== null).length}</strong></div>
              <div><span>Aguardando primeira revisão</span><strong>{policies.filter((policy) => policy.latestReview === null).length}</strong></div>
            </section>
            {policies.length === 0 ? (
              <section className={styles.panel}><p>Nenhuma categoria de retenção foi encontrada.</p></section>
            ) : (
              <div className={styles.list}>
                {policies.map((policy) => <RetentionPolicyCard key={policy.policy_key} policy={policy} />)}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function RetentionPolicyCard({ policy }: { policy: Policy }) {
  const [decision, setDecision] = useState<Decision>("changes_requested");
  const [trigger, setTrigger] = useState(policy.latestReview?.retention_trigger ?? policy.retention_trigger);
  const [periodDays, setPeriodDays] = useState("");
  const [disposition, setDisposition] = useState<Disposition>("manual_review");
  const [legalBasisReference, setLegalBasisReference] = useState("");
  const [approvalReference, setApprovalReference] = useState("");
  const [approvalDigest, setApprovalDigest] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const latest = policy.latestReview;
  const canWithdraw = latest?.review_decision === "approved";
  const statusClass = latest?.review_decision === "approved" ? styles.status + " " + styles.approved : styles.status;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    startTransition(() => {
      void recordRetentionPolicyReview({
        policyKey: policy.policy_key,
        reviewDecision: decision,
        retentionTrigger: trigger,
        retentionPeriodDays: decision === "approved" ? Number(periodDays) : null,
        disposition: decision === "approved" ? disposition : null,
        legalBasisReference,
        approvalReference,
        approvalDocumentSha256: decision === "approved" ? approvalDigest : null
      }).then((result) => {
        setFeedback(result.message);
        if (result.status === "success") router.refresh();
      }).catch(() => setFeedback("Não foi possível registrar. Atualize a página e tente novamente."));
    });
  }

  return (
    <article className={styles.card}>
      <div className={styles.cardTop}>
        <div>
          <p className={styles.key}>{policy.policy_key}</p>
          <h2>{policy.data_category}</h2>
          <p className={styles.meta}>{policy.system_area}</p>
        </div>
        <span className={statusClass}>{latest ? decisionLabels[latest.review_decision] : "Sem revisão"}</span>
      </div>
      <p className={styles.purpose}>{policy.processing_purpose}</p>
      {latest ? (
        <div className={styles.latest}>
          <span>Revisão {latest.policy_revision}</span>
          <span>Referência: {latest.approval_reference}</span>
          {latest.approved_at ? <span>Aprovada em {new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(latest.approved_at))}</span> : null}
          {latest.retention_period_days !== null ? <span>Prazo registrado: {latest.retention_period_days} dias · {latest.disposition ? dispositionLabels[latest.disposition] : ""}</span> : null}
        </div>
      ) : <p className={styles.meta}>Nenhuma decisão jurídica registrada para esta categoria.</p>}
      <form className={styles.form} onSubmit={submit}>
        <h3>Registrar nova revisão</h3>
        <label>
          Decisão
          <select value={decision} onChange={(event) => setDecision(event.target.value as Decision)}>
            <option value="changes_requested">Solicitar ajustes</option>
            <option value="approved">Aprovar política</option>
            <option value="rejected">Rejeitar política</option>
            {canWithdraw ? <option value="withdrawn">Retirar aprovação vigente</option> : null}
          </select>
        </label>
        <label>
          Gatilho de retenção definido na revisão
          <textarea value={trigger} onChange={(event) => setTrigger(event.target.value)} minLength={8} maxLength={1000} required rows={3} />
        </label>
        {decision === "approved" ? (
          <div className={styles.approvalFields}>
            <label>
              Prazo aprovado (dias)
              <input type="number" min={1} max={36500} step={1} value={periodDays} onChange={(event) => setPeriodDays(event.target.value)} required />
            </label>
            <label>
              Destino dos dados
              <select value={disposition} onChange={(event) => setDisposition(event.target.value as Disposition)}>
                <option value="archive">Arquivar</option>
                <option value="delete">Excluir</option>
                <option value="anonymize">Anonimizar</option>
                <option value="aggregate">Agregar</option>
                <option value="manual_review">Revisão manual</option>
              </select>
            </label>
            <label className={styles.full}>
              SHA-256 do documento de aprovação jurídica
              <input value={approvalDigest} onChange={(event) => setApprovalDigest(event.target.value)} pattern="[0-9a-f]{64}" minLength={64} maxLength={64} required />
            </label>
          </div>
        ) : null}
        <div className={styles.approvalFields}>
          <label>
            Referência da base legal
            <input value={legalBasisReference} onChange={(event) => setLegalBasisReference(event.target.value)} pattern="[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}" minLength={3} maxLength={200} required />
          </label>
          <label>
            Referência do parecer/aprovação
            <input value={approvalReference} onChange={(event) => setApprovalReference(event.target.value)} pattern="[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}" minLength={3} maxLength={200} required />
          </label>
        </div>
        <p className={styles.hint}>
          O sistema guarda referências e o hash, não o documento jurídico. O revisor deve validar o parecer fora da plataforma antes de registrar uma aprovação.
        </p>
        <button type="submit" disabled={isPending}>
          {isPending ? "Registrando…" : "Registrar revisão jurídica"}
        </button>
        {feedback ? <p className={styles.feedback} role="status">{feedback}</p> : null}
      </form>
    </article>
  );
}
