"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { submitPrivacyRequest } from "@/app/actions/privacy";
import styles from "./privacy-center.module.css";

export type PrivacyRequestSummary = {
  id: string;
  request_type: string;
  status: string;
  requested_at: string;
  completed_at: string | null;
  outcome_code: string | null;
};

const requestTypes = [
  { value: "access", label: "Acessar meus dados", description: "Solicitar informações sobre os dados pessoais tratados." },
  { value: "export", label: "Exportar meus dados", description: "Solicitar uma cópia dos dados pessoais associados à conta." },
  { value: "correction", label: "Corrigir meus dados", description: "Solicitar a correção de dados pessoais incompletos ou incorretos." },
  { value: "deletion", label: "Excluir meus dados", description: "Solicitar a exclusão, sujeita à análise de retenções aplicáveis." },
  { value: "restriction", label: "Restringir o tratamento", description: "Solicitar a limitação de determinadas operações de tratamento." },
  { value: "objection", label: "Opor-me ao tratamento", description: "Registrar oposição ao tratamento, conforme aplicável." }
] as const;

const statusLabels: Record<string, string> = {
  received: "Recebida",
  identity_verification: "Verificando identidade",
  in_progress: "Em análise",
  awaiting_legal_review: "Aguardando análise legal",
  completed: "Concluída",
  rejected: "Não atendida"
};

const typeLabels = Object.fromEntries(requestTypes.map((item) => [item.value, item.label]));

export function PrivacyCenter({
  authEnabled,
  isAuthenticated,
  requests
}: {
  authEnabled: boolean;
  isAuthenticated: boolean;
  requests: PrivacyRequestSummary[];
}) {
  const [requestType, setRequestType] = useState<(typeof requestTypes)[number]["value"]>("access");
  const [message, setMessage] = useState("");
  const [protocol, setProtocol] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setProtocol("");

    startTransition(() => {
      void submitPrivacyRequest({ requestType }).then((result) => {
        setMessage(result.message);
        if (result.protocol) {
          setProtocol(result.protocol);
          if (result.status === "success") router.refresh();
        }
      }).catch(() => {
        setMessage("Não foi possível registrar sua solicitação agora. Tente novamente.");
      });
    });
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/">luminar<span>.</span></Link>
        <Link className={styles.backLink} href="/">Voltar à plataforma</Link>
      </header>

      <div className={styles.content}>
        <p className={styles.eyebrow}>CONTA · PRIVACIDADE</p>
        <h1 className={styles.title}>Privacidade e seus dados</h1>
        <p className={styles.intro}>
          Consulte e registre solicitações relacionadas aos seus dados pessoais. Cada pedido passa por validação
          de identidade e análise do escopo aplicável.
        </p>

        <section className={styles.panel} aria-labelledby="deletion-preflight-heading">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionEyebrow}>TRANSPARÊNCIA</p>
              <h2 id="deletion-preflight-heading">Antes de solicitar exclusão</h2>
            </div>
          </div>
          <p className={styles.helper}>
            O schema atual da Luminar mantém estas categorias de dados associadas à conta:
          </p>
          <ul className={styles.deletionList}>
            <li>
              <strong>Conta e perfil</strong>
              <span>Identidade da conta, nome e preferência de ambiente inicial.</span>
            </li>
            <li>
              <strong>Workspaces e vínculos</strong>
              <span>Workspaces criados pela conta e os próprios registros de participação.</span>
            </li>
            <li>
              <strong>Registros legais</strong>
              <span>Referências de versão dos documentos e ações de aceite vinculadas à conta.</span>
            </li>
            <li>
              <strong>Solicitações de privacidade</strong>
              <span>Protocolos, tipos de pedido, status e datas de acompanhamento.</span>
            </li>
          </ul>
          <p className={styles.helper}>
            O catálogo interno de retenção possui 10 categorias. Todas aguardam revisão jurídica e nenhuma tem
            prazo de retenção aprovado. Algumas categorias do catálogo descrevem integrações futuras e não significam
            que esses dados já estejam sendo armazenados.
          </p>
          <p className={styles.preflightNote} role="note">
            Registrar um pedido de exclusão não encerra sua conta nem apaga dados. Antes de qualquer operação real,
            será necessário validar a identidade, avaliar os registros afetados e documentar eventuais obrigações
            de preservação. A exclusão automática permanece desativada.
          </p>
        </section>

        {!authEnabled ? (
          <section className={styles.notice} role="status">
            <strong>Central em preparação</strong>
            <p>
              A autenticação da Luminar ainda não está habilitada. Por isso, esta prévia não recebe nem registra
              solicitações. Nenhum dado foi enviado.
            </p>
            <Link href="/login">Ir para a área de acesso</Link>
          </section>
        ) : !isAuthenticated ? (
          <section className={styles.notice}>
            <strong>Entre para continuar</strong>
            <p>Para proteger seus dados, as solicitações precisam ser feitas em uma sessão autenticada e confirmada.</p>
            <Link href="/login">Entrar na Luminar</Link>
          </section>
        ) : (
          <>
            <section className={styles.panel} aria-labelledby="export-heading">
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.sectionEyebrow}>CÓPIA DOS SEUS DADOS</p>
                  <h2 id="export-heading">Baixar meus dados</h2>
                </div>
              </div>
              <p className={styles.helper}>
                Gere um arquivo JSON com os dados atualmente associados à sua conta. Por segurança, é necessário
                entrar novamente antes da exportação. O arquivo é entregue diretamente, sem ficar armazenado na Luminar.
              </p>
              <a className={styles.submitButton} href="/api/privacy/export">
                Baixar cópia dos meus dados
              </a>
            </section>

            <section className={styles.panel} aria-labelledby="new-request-heading">
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.sectionEyebrow}>NOVA SOLICITAÇÃO</p>
                  <h2 id="new-request-heading">O que você precisa?</h2>
                </div>
              </div>
              <form className={styles.form} onSubmit={handleSubmit}>
                <label className={styles.label} htmlFor="privacy-request-type">Tipo de solicitação</label>
                <select
                  className={styles.select}
                  id="privacy-request-type"
                  value={requestType}
                  onChange={(event) => setRequestType(event.target.value as typeof requestType)}
                  disabled={isPending}
                >
                  {requestTypes.map((item) => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>
                <p className={styles.helper}>
                  {requestTypes.find((item) => item.value === requestType)?.description}
                </p>
                {requestType === "deletion" ? (
                  <p className={styles.preflightNote} role="note">
                    Este registro cria apenas um protocolo para análise. Não apaga sua conta nem altera os dados
                    automaticamente; a execução depende de validação de identidade e revisão das regras aplicáveis.
                  </p>
                ) : null}
                <p className={styles.helper}>
                  Não inclua senhas, tokens ou documentos nesta etapa. A central registra o tipo do pedido; detalhes
                  e comprovação de identidade serão tratados por um fluxo seguro quando disponibilizado.
                </p>
                <button className={styles.submitButton} type="submit" disabled={isPending}>
                  {isPending ? "Registrando..." : "Registrar solicitação"}
                </button>
                {message ? (
                  <p className={styles.feedback} role="status" aria-live="polite">
                    {message}
                    {protocol ? <span className={styles.protocol}>Protocolo: {protocol}</span> : null}
                  </p>
                ) : null}
              </form>
            </section>

            <section className={styles.panel} aria-labelledby="history-heading">
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.sectionEyebrow}>ACOMPANHAMENTO</p>
                  <h2 id="history-heading">Suas solicitações</h2>
                </div>
                <span className={styles.count}>{requests.length}</span>
              </div>
              {requests.length === 0 ? (
                <p className={styles.empty}>Você ainda não possui solicitações registradas.</p>
              ) : (
                <ul className={styles.requestList}>
                  {requests.map((request) => (
                    <li className={styles.requestItem} key={request.id}>
                      <div>
                        <strong>{typeLabels[request.request_type] ?? "Solicitação de privacidade"}</strong>
                        <span>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(request.requested_at))}</span>
                      </div>
                      <span className={styles.status}>{statusLabels[request.status] ?? "Em análise"}</span>
                      <small>Protocolo: {request.id}</small>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        <section className={styles.info}>
          <h2>Como tratamos os pedidos</h2>
          <p>
            Alguns registros podem precisar ser preservados quando houver obrigação legal, prevenção a fraude,
            segurança ou defesa de direitos. Se isso ocorrer, a análise deverá identificar o motivo e limitar a
            preservação ao necessário.
          </p>
          <p>
            A exportação direta inclui apenas as fontes de dados atualmente implementadas. Solicitações de exclusão,
            correção, restrição ou oposição continuam sujeitas à análise e não executam alterações automáticas.
          </p>
          <Link href="/legal/privacy">Consultar a Política de Privacidade</Link>
        </section>
      </div>
    </main>
  );
}
