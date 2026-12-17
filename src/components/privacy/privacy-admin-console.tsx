"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { applyPrivacyReviewAction } from "@/app/actions/privacy-review";
import type { PrivacyAdminPermissions } from "@/lib/privacy/operator-access";
import styles from "./privacy-admin-console.module.css";

type AccessState = "disabled" | "unauthenticated" | "forbidden" | "reauthenticate" | "unavailable" | "ready";

type ReviewRequest = {
  id: string;
  subject_user_id: string | null;
  request_type: string;
  status: string;
  requested_at: string;
  identity_verified_at: string | null;
  completed_at: string | null;
  outcome_code: string | null;
};

type ReviewEvent = {
  id: string;
  privacy_request_id: string;
  actor_user_id: string;
  actor_role: string;
  event_type: string;
  status_before: string;
  status_after: string;
  decision_code: string;
  legal_basis_reference: string | null;
  retention_period_days: number | null;
  created_at: string;
};

const typeLabels: Record<string, string> = {
  access: "Acesso",
  export: "Exportação",
  correction: "Correção",
  deletion: "Exclusão",
  restriction: "Restrição",
  objection: "Oposição"
};

const statusLabels: Record<string, string> = {
  received: "Recebida",
  identity_verification: "Verificação de identidade",
  in_progress: "Em análise",
  awaiting_legal_review: "Aguardando análise jurídica",
  completed: "Concluída",
  rejected: "Recusada"
};

const eventLabels: Record<string, string> = {
  identity_verification_started: "Verificação de identidade iniciada",
  identity_verified: "Identidade confirmada pelo operador",
  legal_review_requested: "Encaminhada à revisão jurídica",
  legal_review_returned: "Retornada pela revisão jurídica",
  manual_fulfillment_authorized: "Cumprimento manual autorizado",
  manual_fulfillment_completed: "Cumprimento manual registrado",
  request_rejected: "Solicitação recusada",
  acceptance_evidence_reviewed: "Avaliação jurídica do aceite registrada"
};

const decisionLabels: Record<string, string> = {
  preserve_acceptance_evidence: "Preservar evidência de aceite",
  preservation_not_required: "Preservação não requerida",
  fulfilled: "Atendida",
  partially_fulfilled: "Atendida parcialmente",
  not_applicable: "Não aplicável",
  legally_retained: "Registro preservado por fundamento informado",
  out_of_scope: "Fora do escopo",
  identity_not_verified: "Identidade não confirmada",
  withdrawn: "Solicitação retirada"
};

export function PrivacyAdminConsole({
  access,
  permissions,
  requests,
  events
}: {
  access: AccessState;
  permissions?: PrivacyAdminPermissions;
  requests: ReviewRequest[];
  events: ReviewEvent[];
}) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/">luminar<span>.</span></Link>
        <nav className={styles.backLinkGroup}><Link className={styles.backLink} href="/privacy">Central de privacidade</Link>{permissions?.canAccessRetentionGovernance ? <Link className={styles.backLink} href="/admin/retention">Governança de retenção</Link> : null}</nav>
      </header>
      <div className={styles.content}>
        <p className={styles.eyebrow}>AMBIENTE RESTRITO · GOVERNANÇA</p>
        <h1 className={styles.title}>Análise de solicitações</h1>
        <p className={styles.intro}>
          Fila interna para verificar identidade, encaminhar revisões e registrar decisões. Cada mudança é auditada.
        </p>

        {access !== "ready" ? (
          <section className={styles.notice} role="status">
            <strong>
              {access === "disabled" ? "Autenticação desativada" :
               access === "unauthenticated" ? "Entre para continuar" :
               access === "forbidden" ? "Acesso restrito" :
               access === "reauthenticate" ? "Entre novamente" :
               "Serviço indisponível"}
            </strong>
            <p>
              {access === "disabled"
                ? "A autenticação ainda não está habilitada. A fila administrativa não está disponível."
                : access === "unauthenticated"
                ? "É necessário entrar com uma conta confirmada e autorizada."
                : access === "forbidden"
                ? "Sua conta não possui uma função administrativa de privacidade atribuída no cadastro seguro do provedor."
                : access === "reauthenticate"
                ? "Por segurança, a sessão administrativa precisa ter sido renovada nos últimos 15 minutos."
                : "Não foi possível carregar a fila administrativa. Nenhuma solicitação foi alterada."}
            </p>
            <Link href="/login">Ir para o acesso</Link>
          </section>
        ) : (
          <>
            <section className={styles.summary}>
              <div>
                <span>Solicitações carregadas</span>
                <strong>{requests.length}</strong>
              </div>
              <div>
                <span>Funções desta conta</span>
                <strong>
                  {permissions?.canManageRequests && permissions.canRecordLegalReview
                    ? "Operador + jurídico"
                    : permissions?.canRecordLegalReview
                    ? "Revisor jurídico"
                    : "Operador"}
                </strong>
              </div>
            </section>
            <section className={styles.notice}>
              <strong>Exclusões continuam bloqueadas</strong>
              <p>
                A fila não executa apagamentos. O registro de uma decisão sobre evidências de aceite não altera a
                política de retenção nem corrige o vínculo atual ON DELETE CASCADE do ledger legal. A exclusão real
                continuará indisponível até uma etapa técnica e jurídica separada.
              </p>
            </section>
            {requests.length === 0 ? (
              <section className={styles.panel}>
                <p className={styles.empty}>Nenhuma solicitação foi registrada.</p>
              </section>
            ) : (
              <div className={styles.queue}>
                {requests.map((request) => (
                  <PrivacyReviewCard
                    key={request.id}
                    request={request}
                    events={events.filter((event) => event.privacy_request_id === request.id)}
                    permissions={permissions!}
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

function PrivacyReviewCard({
  request,
  events,
  permissions
}: {
  request: ReviewRequest;
  events: ReviewEvent[];
  permissions: PrivacyAdminPermissions;
}) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState("");
  const [decisionCode, setDecisionCode] = useState<"preserve_acceptance_evidence" | "preservation_not_required">("preserve_acceptance_evidence");
  const [legalBasisReference, setLegalBasisReference] = useState("");
  const [retentionPeriodDays, setRetentionPeriodDays] = useState("");
  const [outcomeCode, setOutcomeCode] = useState<"fulfilled" | "partially_fulfilled" | "not_applicable" | "legally_retained">("fulfilled");
  const router = useRouter();

  const active = ["received", "identity_verification", "in_progress", "awaiting_legal_review"].includes(request.status);
  const manualAuthorized = events.some((event) => event.event_type === "manual_fulfillment_authorized");
  const acceptanceReviewRecorded = events.some((event) => event.event_type === "acceptance_evidence_reviewed");

  function runAction(action: string, extra: Record<string, unknown> = {}) {
    setFeedback("");
    startTransition(() => {
      void applyPrivacyReviewAction({ requestId: request.id, action, ...extra } as {
        requestId: string;
        action: string;
        decisionCode?: string;
        legalBasisReference?: string;
        retentionPeriodDays?: number | null;
        outcomeCode?: string;
      }).then((result) => {
        setFeedback(result.message);
        if (result.status === "success") router.refresh();
      }).catch(() => {
        setFeedback("A ação não pôde ser concluída. Atualize a página e tente novamente.");
      });
    });
  }

  function submitAcceptanceReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const days = decisionCode === "preserve_acceptance_evidence" ? Number(retentionPeriodDays) : null;
    runAction("record_acceptance_evidence_review", {
      decisionCode,
      legalBasisReference,
      retentionPeriodDays: days
    });
  }

  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div>
          <p className={styles.sectionEyebrow}>PROTOCOLO · {request.id}</p>
          <h2>{typeLabels[request.request_type] ?? "Solicitação de privacidade"}</h2>
          <p className={styles.meta}>Titular: {request.subject_user_id ?? "Referência não disponível"}</p>
          <p className={styles.meta}>
            Recebida em {new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(request.requested_at))}
          </p>
        </div>
        <span className={styles.status}>{statusLabels[request.status] ?? request.status}</span>
      </div>

      {request.request_type === "deletion" ? (
        <p className={styles.warning}>
          Exclusão bloqueada. Esta solicitação pode ser analisada e ter decisões documentadas, mas não pode ser
          autorizada para cumprimento manual nesta versão.
        </p>
      ) : null}

      {active && permissions.canManageRequests ? (
        <div className={styles.actions}>
          {request.status === "received" ? (
            <button type="button" disabled={isPending} onClick={() => runAction("begin_identity_verification")}>
              Iniciar verificação
            </button>
          ) : null}
          {request.status === "identity_verification" ? (
            <button type="button" disabled={isPending} onClick={() => runAction("confirm_identity")}>
              Confirmar identidade após checagem
            </button>
          ) : null}
          {request.status === "in_progress" ? (
            <button type="button" disabled={isPending} onClick={() => runAction("request_legal_review")}>
              Encaminhar à revisão jurídica
            </button>
          ) : null}
          {request.status === "awaiting_legal_review" && request.request_type !== "deletion" && permissions.canRecordLegalReview ? (
            <button type="button" disabled={isPending} onClick={() => runAction("resume_after_legal_review")}>
              Retornar após revisão jurídica
            </button>
          ) : null}
          {request.status !== "completed" && request.status !== "rejected" ? (
            <>
              <button type="button" disabled={isPending} onClick={() => runAction("reject_request", { decisionCode: "out_of_scope" })}>
                Recusar fora do escopo
              </button>
              <button type="button" disabled={isPending} onClick={() => runAction("reject_request", { decisionCode: "withdrawn" })}>
                Registrar desistência
              </button>
            </>
          ) : null}
          {request.status === "in_progress" && request.request_type !== "deletion" && !manualAuthorized ? (
            <button type="button" disabled={isPending} onClick={() => runAction("authorize_manual_fulfillment")}>
              Autorizar cumprimento manual
            </button>
          ) : null}
          {request.status === "in_progress" && request.request_type !== "deletion" && manualAuthorized ? (
            <form className={styles.inlineForm} onSubmit={(event) => { event.preventDefault(); runAction("complete_manual_fulfillment", { outcomeCode }); }}>
              <label>
                Resultado manual
                <select value={outcomeCode} onChange={(event) => setOutcomeCode(event.target.value as typeof outcomeCode)}>
                  <option value="fulfilled">Atendida</option>
                  <option value="partially_fulfilled">Atendida parcialmente</option>
                  <option value="not_applicable">Não aplicável</option>
                  <option value="legally_retained">Registro preservado por fundamento informado</option>
                </select>
              </label>
              <button type="submit" disabled={isPending}>Registrar conclusão manual</button>
            </form>
          ) : null}
        </div>
      ) : null}

      {request.status === "awaiting_legal_review" && request.request_type === "deletion" ? (
        permissions.canRecordLegalReview && !acceptanceReviewRecorded ? (
          <form className={styles.legalForm} onSubmit={submitAcceptanceReview}>
            <h3>Avaliação jurídica da evidência de aceite</h3>
            <p>
              Registre somente a decisão e a referência documental fornecida pela revisão jurídica. Isso não altera
              a política de retenção e não libera a exclusão.
            </p>
            <label>
              Decisão registrada
              <select value={decisionCode} onChange={(event) => setDecisionCode(event.target.value as typeof decisionCode)}>
                <option value="preserve_acceptance_evidence">Preservar evidências de aceite</option>
                <option value="preservation_not_required">Preservação não requerida</option>
              </select>
            </label>
            <label>
              Referência jurídica (ex.: artigo, parecer ou código interno)
              <input
                value={legalBasisReference}
                onChange={(event) => setLegalBasisReference(event.target.value)}
                minLength={3}
                maxLength={200}
                pattern="[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}"
                required
              />
            </label>
            {decisionCode === "preserve_acceptance_evidence" ? (
              <label>
                Prazo de preservação definido pela revisão jurídica (dias)
                <input
                  type="number"
                  min={1}
                  max={36500}
                  step={1}
                  value={retentionPeriodDays}
                  onChange={(event) => setRetentionPeriodDays(event.target.value)}
                  required
                />
              </label>
            ) : null}
            <button type="submit" disabled={isPending}>Registrar avaliação jurídica</button>
          </form>
        ) : acceptanceReviewRecorded ? (
          <p className={styles.warning}>A avaliação jurídica da evidência de aceite já foi registrada. A solicitação permanece aguardando a revisão das demais categorias de retenção e da implementação técnica.</p>
        ) : (
          <p className={styles.meta}>Aguardando revisor jurídico autorizado para avaliar a evidência de aceite.</p>
        )
      ) : null}

      {feedback ? <p className={styles.feedback} role="status">{feedback}</p> : null}

      <div className={styles.timeline}>
        <h3>Trilha de auditoria</h3>
        {events.length === 0 ? (
          <p className={styles.meta}>Nenhuma ação administrativa registrada.</p>
        ) : (
          <ol>
            {events.map((event) => (
              <li key={event.id}>
                <strong>{eventLabels[event.event_type] ?? event.event_type}</strong>
                <span>{decisionLabels[event.decision_code] ?? event.decision_code}</span>
                {event.legal_basis_reference ? <span>Referência: {event.legal_basis_reference}</span> : null}
                {event.retention_period_days ? <span>Preservação indicada: {event.retention_period_days} dias</span> : null}
                <small>
                  {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(event.created_at))}
                  {" · "}{event.actor_role === "privacy_legal_reviewer" ? "Revisor jurídico" : "Operador"}
                </small>
              </li>
            ))}
          </ol>
        )}
      </div>
    </article>
  );
}
