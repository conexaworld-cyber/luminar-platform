"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  reviewRetentionOperationalEvidence,
  submitRetentionOperationalEvidence
} from "@/app/actions/retention-operational-evidence";
import { RETENTION_POLICY_KEYS } from "@/lib/privacy/retention-release-readiness";
import { RETENTION_OPERATIONAL_EVIDENCE_KEYS } from "@/lib/privacy/retention-operational-evidence-input";
import type {
  RetentionOperationalEvidenceEventRow,
  RetentionOperationalEvidenceRow
} from "@/lib/privacy/retention-readiness-report";
import styles from "./retention-operational-evidence-panel.module.css";

const evidenceLabels: Record<(typeof RETENTION_OPERATIONAL_EVIDENCE_KEYS)[number], string> = {
  implementation_verified: "Implementação técnica verificada",
  data_inventory_reconciled: "Inventário de dados reconciliado",
  lifecycle_tests_passed: "Testes do ciclo de vida aprovados",
  accountable_owner_assigned: "Responsável operacional atribuído",
  monitoring_enabled: "Monitoramento operacional comprovado"
};

const statusLabels: Record<RetentionOperationalEvidenceRow["current_status"], string> = {
  pending_review: "Aguardando validação",
  validated: "Validada",
  rejected: "Rejeitada"
};

function shortActor(id: string | null | undefined) {
  return id ? id.slice(0, 8) + "…" : "não informado";
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(date)
    : "data indisponível";
}

export function RetentionOperationalEvidencePanel({
  policies,
  currentEvidence,
  events,
  historyAvailable,
  historyEventCount,
  canSubmit,
  canValidate
}: {
  policies: Array<{ policy_key: string; data_category: string }>;
  currentEvidence: RetentionOperationalEvidenceRow[];
  events: RetentionOperationalEvidenceEventRow[];
  historyAvailable: boolean;
  historyEventCount: number;
  canSubmit: boolean;
  canValidate: boolean;
}) {
  const [policyKey, setPolicyKey] = useState<(typeof RETENTION_POLICY_KEYS)[number]>(RETENTION_POLICY_KEYS[0]);
  const [evidenceKey, setEvidenceKey] = useState<(typeof RETENTION_OPERATIONAL_EVIDENCE_KEYS)[number]>(RETENTION_OPERATIONAL_EVIDENCE_KEYS[0]);
  const [reference, setReference] = useState("");
  const [digest, setDigest] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const policyNames = new Map(policies.map((policy) => [policy.policy_key, policy.data_category]));
  const currentByKey = new Map(
    currentEvidence.map((item) => [item.policy_key + ":" + item.evidence_key, item])
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    startTransition(() => {
      void submitRetentionOperationalEvidence({
        policyKey,
        evidenceKey,
        evidenceReference: reference.trim(),
        evidenceSha256: digest.trim(),
        validUntil
      }).then((result) => {
        setFeedback(result.message);
        if (result.status === "success") {
          setReference("");
          setDigest("");
          setValidUntil("");
          router.refresh();
        }
      }).catch(() => setFeedback("Não foi possível enviar a comprovação. Atualize a página."));
    });
  }

  return (
    <section className={styles.panel} aria-labelledby="operational-evidence-title">
      <div className={styles.header}>
        <div>
          <p className={styles.eyebrow}>TRILHA OPERACIONAL VERSIONADA</p>
          <h2 id="operational-evidence-title">Comprovações por categoria</h2>
          <p>O operador responsável registra a referência e o SHA-256 da evidência. Um revisor operacional diferente valida ou rejeita cada versão.</p>
        </div>
        <span className={styles.status}>Sem liberação automática</span>
      </div>

      {!historyAvailable ? (
        <div className={styles.notice} role="status">
          <strong>Registro operacional indisponível</strong>
          <p>A migração da trilha versionada ainda não está acessível neste ambiente. As evidências permanecem ausentes para o cálculo de prontidão e nenhuma ação de gravação é exibida.</p>
        </div>
      ) : (
        <>
          <div className={styles.stats}>
            <div><span>Últimas comprovações</span><strong>{currentEvidence.length}</strong></div>
            <div><span>Eventos preservados</span><strong>{historyEventCount}</strong></div>
            <div><span>Histórico carregado</span><strong>{events.length}</strong></div>
          </div>

          {canSubmit ? (
            <form className={styles.form} onSubmit={submit}>
              <h3>Enviar nova comprovação</h3>
              <div className={styles.fields}>
                <label>
                  Categoria de retenção
                  <select value={policyKey} onChange={(event) => setPolicyKey(event.target.value as typeof policyKey)}>
                    {RETENTION_POLICY_KEYS.map((key) => (
                      <option key={key} value={key}>{policyNames.get(key) ?? key}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Controle operacional
                  <select value={evidenceKey} onChange={(event) => setEvidenceKey(event.target.value as typeof evidenceKey)}>
                    {RETENTION_OPERATIONAL_EVIDENCE_KEYS.map((key) => (
                      <option key={key} value={key}>{evidenceLabels[key]}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Referência controlada da evidência
                  <input
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    minLength={3}
                    maxLength={200}
                    pattern="[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}"
                    placeholder="Ex.: EVID-RET-2026-001"
                    required
                  />
                </label>
                <label>
                  SHA-256 do artefato
                  <input
                    value={digest}
                    onChange={(event) => setDigest(event.target.value)}
                    minLength={64}
                    maxLength={64}
                    pattern="[0-9a-f]{64}"
                    placeholder="64 caracteres hexadecimais minúsculos"
                    required
                  />
                </label>
                <label>
                  Evidência válida até
                  <input type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} required />
                </label>
              </div>
              <p className={styles.hint}>O usuário que envia assume a responsabilidade operacional dessa comprovação. Não anexe nem cole tokens, segredos, dados pessoais ou conteúdo confidencial; use uma referência controlada e o hash do artefato mantido no repositório documental autorizado.</p>
              <button type="submit" disabled={pending}>{pending ? "Enviando…" : "Registrar comprovação"}</button>
              {feedback ? <p className={styles.feedback} role="status">{feedback}</p> : null}
            </form>
          ) : null}

          {!canSubmit && !canValidate ? (
            <p className={styles.readOnly}>Consulta somente leitura. O envio exige privacy_operator; a validação exige privacy_evidence_reviewer em app_metadata.</p>
          ) : null}

          <div className={styles.currentList}>
            <h3>Estado atual por controle</h3>
            {policies.map((policy) => (
              <details className={styles.category} key={policy.policy_key}>
                <summary>
                  <span><strong>{policy.data_category}</strong><small>{policy.policy_key}</small></span>
                  <small>{currentEvidence.filter((item) => item.policy_key === policy.policy_key && item.current_status === "validated" && Date.parse(item.valid_until) > Date.now()).length}/5 validadas e vigentes</small>
                </summary>
                <div className={styles.checkList}>
                  {RETENTION_OPERATIONAL_EVIDENCE_KEYS.map((key) => {
                    const item = currentByKey.get(policy.policy_key + ":" + key);
                    const expired = !!item && Date.parse(item.valid_until) <= Date.now();
                    return (
                      <article className={styles.check} key={key}>
                        <div className={styles.checkHeading}>
                          <strong>{evidenceLabels[key]}</strong>
                          <span className={item?.current_status === "validated" && !expired ? styles.validated : styles.pending}>
                            {!item ? "Sem comprovação" : expired && item.current_status === "validated" ? "Validação vencida" : statusLabels[item.current_status]}
                          </span>
                        </div>
                        {item ? (
                          <div className={styles.metadata}>
                            <span>Revisão {item.attestation_revision} · responsável {shortActor(item.accountable_owner_user_id)}</span>
                            <span>Referência: {item.evidence_reference}</span>
                            <code>SHA-256: {item.evidence_sha256}</code>
                            <span>Válida até: {formatDate(item.valid_until)}</span>
                            {item.reviewed_at ? <span>Revisada por {shortActor(item.reviewer_user_id)} em {formatDate(item.reviewed_at)}</span> : null}
                          </div>
                        ) : <p className={styles.muted}>Nenhuma versão registrada.</p>}
                        {canValidate && item?.current_status === "pending_review" ? (
                          <EvidenceDecisionForm submissionEventId={item.submission_event_id} />
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              </details>
            ))}
          </div>

          <details className={styles.history}>
            <summary>Histórico de auditoria append-only ({historyEventCount} eventos)</summary>
            {historyEventCount > events.length ? (
              <p className={styles.muted}>Exibindo os {events.length} eventos mais recentes de {historyEventCount}. O histórico completo permanece no banco.</p>
            ) : null}
            {events.length === 0 ? <p className={styles.muted}>Nenhum evento operacional foi registrado.</p> : (
              <ol>
                {events.map((event) => (
                  <li key={event.id}>
                    <div>
                      <strong>{event.event_type === "submitted" ? "Comprovação enviada" : event.event_type === "validated" ? "Comprovação validada" : "Comprovação rejeitada"}</strong>
                      <span>{event.policy_key} · {evidenceLabels[event.evidence_key]}</span>
                      <small>Versão {event.attestation_revision} · ator {shortActor(event.actor_user_id)} ({event.actor_role}) · {formatDate(event.created_at)}</small>
                      {event.evidence_reference ? <small>Referência: {event.evidence_reference}</small> : null}
                      {event.decision_reference ? <small>Referência da decisão: {event.decision_reference}</small> : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </details>
        </>
      )}
    </section>
  );
}

function EvidenceDecisionForm({ submissionEventId }: { submissionEventId: string }) {
  const [decision, setDecision] = useState<"validated" | "rejected">("validated");
  const [reference, setReference] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    startTransition(() => {
      void reviewRetentionOperationalEvidence({
        submissionEventId,
        decision,
        decisionReference: reference.trim()
      }).then((result) => {
        setFeedback(result.message);
        if (result.status === "success") router.refresh();
      }).catch(() => setFeedback("Não foi possível validar a versão. Atualize a página."));
    });
  }

  return (
    <form className={styles.reviewForm} onSubmit={submit}>
      <label>
        Decisão administrativa
        <select value={decision} onChange={(event) => setDecision(event.target.value as typeof decision)}>
          <option value="validated">Validar</option>
          <option value="rejected">Rejeitar</option>
        </select>
      </label>
      <label>
        Referência da revisão
        <input value={reference} onChange={(event) => setReference(event.target.value)} minLength={3} maxLength={200} pattern="[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}" required />
      </label>
      <button type="submit" disabled={pending}>{pending ? "Registrando…" : "Registrar decisão"}</button>
      {feedback ? <p className={styles.feedback} role="status">{feedback}</p> : null}
    </form>
  );
}
