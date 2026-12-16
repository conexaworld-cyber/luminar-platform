"use server";

import { z } from "zod";
import { getAuthCallbackUrl, isAuthFeatureEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthActionResult = {
  status: "preview" | "success" | "error";
  message: string;
  redirectTo?: string;
};

const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  termsAccepted: z.literal(true)
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
});

const recoverySchema = z.object({
  email: z.string().trim().email().max(254)
});

const onboardingSchema = z.object({
  startingHub: z.enum(["seller", "affiliate", "both"])
});

const passwordSchema = z.object({
  password: z.string().min(8).max(128),
  confirmPassword: z.string().min(8).max(128)
}).refine((value) => value.password === value.confirmPassword);

function previewResult(message: string): AuthActionResult {
  return { status: "preview", message };
}

function authUnavailableResult(): AuthActionResult {
  return {
    status: "error",
    message: "A autenticação ainda não está habilitada neste ambiente. Nenhum dado foi enviado."
  };
}

export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
  termsAccepted: boolean;
}): Promise<AuthActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Revise os dados do cadastro e tente novamente." };
  }

  if (!isAuthFeatureEnabled()) {
    return previewResult("Prévia validada. Nenhuma conta foi criada e nenhum e-mail foi enviado.");
  }

  const supabase = await createSupabaseServerClient();
  const emailRedirectTo = getAuthCallbackUrl("/onboarding");

  if (!supabase || !emailRedirectTo) return authUnavailableResult();

  try {
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo,
        data: { full_name: parsed.data.name }
      }
    });

    if (error) {
      return {
        status: "error",
        message: "Não foi possível concluir o cadastro. Confira os dados ou tente novamente mais tarde."
      };
    }

    if (data.session && !data.user?.email_confirmed_at) {
      await supabase.auth.signOut();
      return {
        status: "error",
        message: "A confirmação de e-mail obrigatória não está ativa no provedor. O acesso foi interrompido por segurança."
      };
    }

    if (data.session && data.user?.email_confirmed_at) {
      return {
        status: "success",
        message: "Conta criada e e-mail confirmado. Vamos configurar seu ambiente.",
        redirectTo: "/onboarding"
      };
    }

    return {
      status: "success",
      message: "Se o cadastro puder ser concluído, enviaremos as instruções de confirmação para o endereço informado.",
      redirectTo: "/email-confirmation?requested=1"
    };
  } catch {
    return {
      status: "error",
      message: "Não foi possível concluir o cadastro agora. Tente novamente mais tarde."
    };
  }
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Informe um e-mail e uma senha válidos." };
  }

  if (!isAuthFeatureEnabled()) {
    return previewResult("Prévia validada. Nenhuma sessão foi iniciada; o login ainda não está conectado.");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return authUnavailableResult();

  try {
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      return { status: "error", message: "E-mail ou senha inválidos. Confira os dados e tente novamente." };
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData.user;

    if (userError || !user || !user.email_confirmed_at) {
      await supabase.auth.signOut();
      return { status: "error", message: "Confirme seu endereço de e-mail antes de entrar." };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("starting_hub")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      await supabase.auth.signOut();
      return { status: "error", message: "Não foi possível carregar seu ambiente. Tente entrar novamente." };
    }

    const redirectTo =
      profile?.starting_hub === "seller" ? "/seller" :
      profile?.starting_hub === "affiliate" || profile?.starting_hub === "both" ? "/affiliate" :
      "/onboarding";

    return { status: "success", message: "Login realizado.", redirectTo };
  } catch {
    return { status: "error", message: "Não foi possível entrar agora. Tente novamente mais tarde." };
  }
}

export async function requestPasswordRecovery(input: {
  email: string;
}): Promise<AuthActionResult> {
  const parsed = recoverySchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Informe um e-mail válido." };
  }

  if (!isAuthFeatureEnabled()) {
    return previewResult("Prévia: Nenhum e-mail foi enviado. Quando conectado, enviaremos instruções sem revelar se o endereço está cadastrado.");
  }

  const supabase = await createSupabaseServerClient();
  const redirectTo = getAuthCallbackUrl("/update-password");

  if (!supabase || !redirectTo) return authUnavailableResult();

  try {
    // Deliberately return the same response whether the user exists or not.
    await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo });
  } catch {
    // Keep the same public response to avoid account enumeration.
  }

  return {
    status: "success",
    message: "Se existir uma conta associada a esse endereço, enviaremos instruções para recuperar o acesso."
  };
}

export async function completeOnboarding(input: {
  startingHub: "seller" | "affiliate" | "both";
}): Promise<AuthActionResult> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Escolha por onde deseja começar." };
  }

  if (!isAuthFeatureEnabled()) {
    const selected =
      parsed.data.startingHub === "both" ? "Seller e Afiliado" :
      parsed.data.startingHub === "seller" ? "Seller" : "Afiliado";
    return previewResult(
      `Prévia concluída: ${selected}. Essa escolha não ativa nenhuma assinatura; nenhuma assinatura foi ativada.`
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return authUnavailableResult();

  try {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData.user;

    if (userError || !user || !user.email_confirmed_at) {
      return { status: "error", message: "Confirme seu e-mail e entre novamente para continuar." };
    }

    const rawName = user.user_metadata?.full_name;
    const fullName = typeof rawName === "string" ? rawName.trim().slice(0, 120) : null;

    const { error } = await supabase.rpc("provision_personal_workspace", {
      p_starting_hub: parsed.data.startingHub,
      p_full_name: fullName && fullName.length >= 2 ? fullName : null
    });

    if (error) {
      return { status: "error", message: "Não foi possível preparar seu ambiente. Tente novamente." };
    }

    return {
      status: "success",
      message: "Seu ambiente foi preparado. Nenhuma assinatura foi ativada.",
      redirectTo: parsed.data.startingHub === "seller" ? "/seller" : "/affiliate"
    };
  } catch {
    return { status: "error", message: "Não foi possível preparar seu ambiente agora. Tente novamente." };
  }
}

export async function updateAccountPassword(input: {
  password: string;
  confirmPassword: string;
}): Promise<AuthActionResult> {
  const parsed = passwordSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "As senhas precisam coincidir e ter pelo menos 8 caracteres." };
  }

  if (!isAuthFeatureEnabled()) {
    return previewResult("Prévia validada. Nenhuma senha foi alterada.");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return authUnavailableResult();

  try {
    const { data, error: userError } = await supabase.auth.getUser();
    if (userError || !data.user?.email_confirmed_at) {
      return { status: "error", message: "O link de recuperação expirou. Solicite um novo." };
    }

    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) {
      return { status: "error", message: "Não foi possível atualizar a senha. Solicite um novo link e tente novamente." };
    }

    await supabase.auth.signOut();
    return {
      status: "success",
      message: "Senha atualizada. Entre novamente com sua nova senha.",
      redirectTo: "/login"
    };
  } catch {
    return { status: "error", message: "Não foi possível atualizar a senha agora. Tente novamente." };
  }
}
