"use server";

import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthFeatureEnabled } from "@/lib/supabase/config";

const privacyRequestSchema = z.object({
  requestType: z.enum(["access", "export", "correction", "deletion", "restriction", "objection"])
});

export type PrivacyRequestActionResult = {
  status: "success" | "preview" | "error";
  message: string;
  protocol?: string;
};

export async function submitPrivacyRequest(input: {
  requestType: string;
}): Promise<PrivacyRequestActionResult> {
  const parsed = privacyRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Selecione um tipo de solicitação válido." };
  }

  if (!isAuthFeatureEnabled()) {
    return {
      status: "preview",
      message: "O envio de solicitações ainda não está habilitado. Nenhum pedido foi registrado."
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { status: "error", message: "Não foi possível validar sua sessão. Entre novamente." };
  }

  try {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = authData.user;

    if (authError || !user || !user.email_confirmed_at) {
      return { status: "error", message: "Entre com uma conta confirmada para registrar uma solicitação." };
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return { status: "error", message: "O serviço de solicitações está temporariamente indisponível." };
    }

    const activeStatuses = ["received", "identity_verification", "in_progress", "awaiting_legal_review"];
    const { data: existing } = await admin
      .from("privacy_requests")
      .select("id")
      .eq("subject_user_id", user.id)
      .eq("request_type", parsed.data.requestType)
      .in("status", activeStatuses)
      .maybeSingle();

    if (existing?.id) {
      return {
        status: "success",
        message: "Já existe uma solicitação deste tipo em andamento. Use o protocolo abaixo para acompanhá-la.",
        protocol: existing.id
      };
    }

    const { data, error } = await admin
      .from("privacy_requests")
      .insert({
        subject_user_id: user.id,
        request_type: parsed.data.requestType,
        status: "received"
      })
      .select("id")
      .single();

    if (error?.code === "23505") {
      const { data: concurrentRequest } = await admin
        .from("privacy_requests")
        .select("id")
        .eq("subject_user_id", user.id)
        .eq("request_type", parsed.data.requestType)
        .in("status", activeStatuses)
        .maybeSingle();
      if (concurrentRequest?.id) {
        return {
          status: "success",
          message: "Já existe uma solicitação deste tipo em andamento. Use o protocolo abaixo para acompanhá-la.",
          protocol: concurrentRequest.id
        };
      }
    }

    if (error || !data?.id) {
      return { status: "error", message: "Não foi possível registrar sua solicitação. Tente novamente mais tarde." };
    }

    return {
      status: "success",
      message: "Solicitação registrada. Guarde o protocolo para acompanhar o atendimento.",
      protocol: data.id
    };
  } catch {
    return { status: "error", message: "Não foi possível registrar sua solicitação agora. Tente novamente." };
  }
}
