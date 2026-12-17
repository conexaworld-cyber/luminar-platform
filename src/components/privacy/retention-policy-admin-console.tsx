"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { recordRetentionPolicyReview } from "@/app/actions/retention-policy-review";
import { RetentionOperationalEvidencePanel } from "@/components/privacy/retention-operational-evidence-panel";
import type {
  RetentionOperationalEvidenceEventRow,
  RetentionOperationalEvidenceRow,
  RetentionReadinessReport
} from "@/lib/privacy/retention-readiness-report";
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
type AccessState =
  | "disabled"
  | "unauthenticated"
  | "forbidden"
  | "reauthenticate"
  | "unavailable"
  | "schema_unavailable"
  | "review_history_unavailable"
  | "ready";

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

export function RetentionPolicyAdminConsole({
  access,
  policies,
  readinessReport,
  operationalEvidenceCurrent,
  operationalEvidenceEvents,
  operationalEvidenceEventCount,
  canRecordReview,
  canSubmitOperationalEvidence,
  canValidateOperationalEvidence,
  operationalEvidenceHistoryAvailable
}: {
  access: AccessState;
  policies: Policy[];
  readinessReport: RetentionReadinessReport | null;
  operationalEvidenceCurrent: RetentionOperationalEvidenceRow[];
  operationalEvidenceEvents: RetentionOperationalEvidenceEventRow[];
  operationalEvidenceEventCount: number;
  canRecordReview: boolean;
  canSubmitOperationalEvidence: boolean;
  canValidateOperationalEvidence: boolean;
  operationalEvidenceHistoryAvailable: boolean;
}) {
  const showGovernanceData = access === "ready" || access === "review_history_unavailable";

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/">luminar<span>.</span></Link>
        <nav aria-label="Navegação administrativa">
          {canSubmitOperationalEvidence || canRecordReview ? (
            <Link href="/admin/privacy">Solicitações de privacidade</Link>
          ) : null}
          <Link href="/privacy">Central de privacidade</Link>
        </nav>
      </header>
      <div className={styles.content}>
        <p className={styles.eyebrow}>AMBIENTE RESTRITO · GOVERNANÇA DE RETENÇÃO</p>
        <h1>Governança de retenção</h1>
        <p className={styles.intro}>
          Histórico versionado das decisões jurídicas e das comprovações operacionais por categoria. A prontidão é calculada apenas com evidências vigentes e validadas por outra pessoa.
        </p>
        {!showGovernanceData ? (
          <section className={styles.notice} role="status">
            <strong>
              {access === "disabled" ? "Autenticação desativada" :
               access === "unauthenticated" ? "Sessão necessária" :
               access === "forbidden" ? "Acesso restrito à governança de retenção" :
               access === "reauthenticate" ? "Renovação de sessão necessária" :
               access === "schema_unavailable" ? "Inventário de retenção indisponível" :
               "Serviço indisponível"}
            </strong>
            <p>
              {access === "disabled"
                ? "A autenticação permanece desligada. Esta área não permite registrar decisões nem consultar o relatório no ambiente atual."
                : access === "unauthenticated"
                ? "Entre com uma conta confirmada e uma função administrativa de privacidade atribuída pelo administrador do projeto."
                : access === "forbidden"
                ? "A área exige uma função interna definida em app_metadata pelo administrador: privacy_operator, privacy_evidence_reviewer ou privacy_legal_reviewer."
                : access === "reauthenticate"
                ? "Por segurança, a sessão administrativa precisa ter sido renovada nos últimos 15 minutos."
                : access === "schema_unavailable"
                ? "O catálogo de categorias não está disponível no banco conectado. Nenhuma decisão foi registrada."
                : "Não foi possível consultar a governança. Nenhuma política foi alterada."}
            </p>
            <Link href="/login">Ir para o acesso</Link>
          </section>
        ) : (
          <>
            {access === "review_history_unavailable" ? (
              <section className={styles.notice} role="status">
                <strong>Histórico jurídico versionado indisponível</strong>
                <p>
                  O inventário foi carregado, mas a view da revisão mais recente não está disponível. As categorias são exibidas como sem revisão verificável e os formulários de decisão permanecem ocultos.
                </p>
              </section>
            ) : null}
            {readinessReport ? <RetentionReadinessPanel report={readinessReport} policies={policies} /> : null}
            <RetentionOperationalEvidencePanel
              policies={policies.map(({ policy_key, data_category }) => ({ policy_key, data_category }))}
              currentEvidence={operationalEvidenceCurrent}
              events={operationalEvidenceEvents}
              historyAvailable={operationalEvidenceHistoryAvailable}
              historyEventCount={operationalEvidenceEventCount}
              canSubmit={canSubmitOperationalEvidence}
              canValidate={canValidateOperationalEvidence}
            />
            {canRecordReview ? (
              <section className={styles.notice}>
                <strong>Registrar decisão não ativa execução</strong>
                <p>
                  Mesmo uma revisão marcada como aprovada não inicia jobs, não calcula datas de expiração, não altera o ledger de aceite e não libera exclusões. A política só poderá ser operacionalizada em uma etapa técnica separada, após revisão de segurança.
                </p>
              </section>
            ) : null}
            <section className={styles.summary}>
              <div><span>Categorias carregadas</span><strong>{policies.length}</strong></div>
              <div><span>Com revisão registrada</span><strong>{policies.filter((policy) => policy.latestReview !== null).length}</strong></div>
              <div><span>Aguardando primeira revisão</span><strong>{policies.filter((policy) => policy.latestReview === null).length}</strong></div>
            </section>
            {policies.length === 0 ? (
              <section className={styles.panel}><p>Nenhuma categoria de retenção foi encontrada.</p></section>
            ) : (
              <div className={styles.list}>
                {policies.map((policy) => (
                  <RetentionPolicyCard
                    key={policy.policy_key}
                    policy={policy}
                    allowLegalReview={canRecordReview}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function RetentionReadinessPanel({
  report,
  policies
}: {
  report: RetentionReadinessReport;
  policies: Policy[];
}) {
  const { readiness, metrics } = report;
  const policyNames = new Map(policies.map((policy) => [policy.policy_key, policy.data_category]));
  const approved = metrics.currentLegalApprovalCount;
  const total = readiness.categoryResults.length;

  return (
    <section className={styles.readinessPanel} aria-labelledby="retention-readiness-title">
      <div className={styles.readinessHeader}>
        <div>
          <p className={styles.readinessEyebrow}>VERIFICAÇÃO CONSOLIDADA</p>
          <h2 id="retention-readiness-title">Prontidão para governança operacional</h2>
          <p>Este painel compara o inventário com a última revisão jurídica disponível e com os controles técnicos que possuem comprovação verificável.</p>
        </div>
        <span className={styles.blockedStatus}>Liberação bloqueada</span>
      </div>

      <div className={styles.readinessStats}>
        <div><span>Categorias no inventário</span><strong>{metrics.registeredCategoryCount}/10</strong></div>
        <div><span>Aprovações jurídicas atuais</span><strong>{approved}/10</strong></div>
        <div><span>Categorias com os cinco controles validados e vigentes</span><strong>{metrics.technicalEvidenceCategoryCount}/10</strong></div>
      </div>

      <div className={styles.operationalEvidenceStats} aria-label="Estado das comprovações operacionais">
        <div><span>Últimas submissões</span><strong>{metrics.operationalEvidenceHistoryAvailable ? metrics.submittedOperationalCheckCount : "Indisponível"}</strong></div>
        <div><span>Validadas e vigentes</span><strong>{metrics.operationalEvidenceHistoryAvailable ? metrics.validatedOperationalCheckCount : "Indisponível"}</strong></div>
        <div><span>Pendentes de revisão</span><strong>{metrics.operationalEvidenceHistoryAvailable ? metrics.pendingOperationalCheckCount : "Indisponível"}</strong></div>
        <div><span>Rejeitadas</span><strong>{metrics.operationalEvidenceHistoryAvailable ? metrics.rejectedOperationalCheckCount : "Indisponível"}</strong></div>
        <div><span>Validações vencidas</span><strong>{metrics.operationalEvidenceHistoryAvailable ? metrics.expiredOperationalCheckCount : "Indisponível"}</strong></div>
      </div>

      <div className={styles.evidenceGrid}>
        <div className={styles.evidenceItem}>
          <span>Arquivo de aceites legais</span>
          <strong>{metrics.archiveSchemaAvailable ? "Tabela acessível" : "Não disponível"}</strong>
          <p>Registros no arquivo: {metrics.archivedEvidenceCount === null ? "indisponível" : metrics.archivedEvidenceCount}</p>
        </div>
        <div className={styles.evidenceItem}>
          <span>Ledger de aceites</span>
          <strong>{metrics.acceptanceLedgerAvailable ? "Tabela disponível" : "Indisponível"}</strong>
          <p>Registros de origem: {metrics.sourceAcceptanceCount === null ? "indisponível" : metrics.sourceAcceptanceCount}</p>
        </div>
        <div className={styles.evidenceItem}>
          <span>Reconciliação criptográfica</span>
          <strong>Não verificada</strong>
          <p>Contagens iguais, quando existirem, não substituem a verificação individual de cada arquivo.</p>
        </div>
        <div className={styles.evidenceItem}>
          <span>Revisão independente / liberação</span>
          <strong>Não registradas</strong>
          <p>Não há evidência auditável dessas duas etapas no fluxo atual.</p>
        </div>
      </div>

      <div className={styles.blockerSection}>
        <h3>Bloqueios globais</h3>
        <ul>
          {readiness.globalBlockers.map((blocker) => <li key={blocker}>{blocker}</li>)}
        </ul>
      </div>

      <details className={styles.categoryDetails}>
        <summary>
          Ver situação das {total} categorias
          <span>{readiness.categoryResults.filter((item) => item.ready).length}/{total} prontas</span>
        </summary>
        <div className={styles.categoryList}>
          {readiness.categoryResults.map((item) => (
            <article className={styles.categoryReadiness} key={item.policyKey}>
              <div className={styles.categoryHeading}>
                <div>
                  <strong>{policyNames.get(item.policyKey) ?? item.policyKey}</strong>
                  <span>{item.policyKey}</span>
                </div>
                <span className={styles.blockedStatus}>Bloqueada</span>
              </div>
              <ul>
                {item.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </details>

      <p className={styles.safetyFootnote}>
        Relatório somente leitura. A avaliação nunca autoriza exclusão de conta: a barreira de exclusão permanece ativa até uma migração separada, revisada e explicitamente liberada.
      </p>
    </section>
  );
}

function RetentionPolicyCard({
  policy,
  allowLegalReview
}: {
  policy: Policy;
  allowLegalReview: boolean;
}) {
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
      {allowLegalReview ? (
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
      ) : (
        <p className={styles.readOnlyNotice}>
          Consulta somente leitura. Registrar decisões jurídicas exige a função privacy_legal_reviewer em app_metadata.
        </p>
      )}
    </article>
  );
}
