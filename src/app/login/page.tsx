import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { officialPanelPath } from "@/lib/affiliate/official-route";
import { OfficialLogin } from "@/components/official/official-login";

type LoginPageProps = {
  searchParams: Promise<{ status?: string; auth?: string; tab?: string }>;
};

function getLoginNotice(status?: string, auth?: string): string | null {
  if (status === "signed-out") return "Você saiu da sua conta neste navegador.";
  if (status === "session-expired") return "Sua sessão expirou. Entre novamente para continuar.";
  if (auth === "unavailable") return "Não foi possível validar sua sessão agora. Tente novamente.";
  if (auth === "signout-failed") return "Não foi possível confirmar o encerramento da sessão. Tente novamente.";
  if (auth === "disabled") return "A autenticação ainda não está habilitada neste ambiente.";
  return null;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const notice = getLoginNotice(params.status, params.auth);

  return <OfficialLogin notice={notice} preview={!isAuthFeatureEnabled() && process.env.VERCEL_ENV !== "production"} panelHref={officialPanelPath(params.tab)} />;
}
