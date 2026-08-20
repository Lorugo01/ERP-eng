import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Route } from "next";
import { AuthError, type ActiveContext } from "@orcaeng/backend/auth/access";
import {
  getSession as getBackendSession,
  requireContext as requireBackendContext,
} from "@orcaeng/backend/auth/session";

/**
 * Ponte entre o App Router e os helpers de sessao do backend.
 *
 * Existe para que nenhum componente precise lidar com `headers()` na mao e
 * para transformar AuthError em redirect, que e o comportamento esperado em
 * pagina renderizada no servidor.
 */
export async function getCurrentSession() {
  return getBackendSession(await headers());
}

export async function requireContext(): Promise<ActiveContext> {
  try {
    return await requireBackendContext(await headers());
  } catch (error) {
    if (error instanceof AuthError) redirect("/entrar");
    throw error;
  }
}

/**
 * Igual a requireContext, mas propaga AuthError em vez de redirecionar.
 * Server Action nao pode redirecionar sem descartar a resposta que a UI
 * espera para mostrar a mensagem.
 */
export async function requireContextOuErro(): Promise<ActiveContext> {
  return requireBackendContext(await headers());
}

/** Login/cadastro: se a sessao e a organizacao estao validas, vai para o painel. */
export async function redirecionarSeAutenticado(destino: Route = "/") {
  try {
    await requireContextOuErro();
  } catch (error) {
    if (error instanceof AuthError) return;
    throw error;
  }
  redirect(destino);
}
