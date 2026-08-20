"use server";

import { AuthError } from "@orcaeng/backend/auth/errors";
import {
  excluirFiltro,
  lembrarFiltro,
  listarFiltrosSalvos,
  salvarFiltro,
  type FiltroSalvoDTO,
} from "@orcaeng/backend/filters";
import { z } from "zod";

import { requireContextOuErro } from "@/lib/session";

/**
 * Actions dos filtros salvos e da memoria de filtro.
 *
 * Separadas das actions de mutacao do orcamento porque nao alteram valores nem
 * disparam recalculo — nao faz sentido revalidar a rota por causa delas.
 */

export interface FiltroActionResult {
  ok: boolean;
  erro?: string;
  filtros?: FiltroSalvoDTO[];
}

const consultaSchema = z.string().max(500);

const salvarSchema = z.object({
  nome: z.string().trim().min(1, "Dê um nome ao filtro.").max(80),
  consulta: consultaSchema,
  projectId: z.string().max(40).nullable().optional(),
  compartilhado: z.boolean().optional(),
});

export async function salvarFiltroAction(
  entrada: z.input<typeof salvarSchema>,
): Promise<FiltroActionResult> {
  const parsed = salvarSchema.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  return executar(async (contexto) => {
    await salvarFiltro({
      organizationId: contexto.organizationId,
      userId: contexto.userId,
      ...parsed.data,
    });

    return {
      ok: true,
      filtros: await listarFiltrosSalvos({
        organizationId: contexto.organizationId,
        userId: contexto.userId,
        projectId: parsed.data.projectId ?? null,
      }),
    };
  });
}

const excluirSchema = z.object({
  id: z.string().min(1).max(40),
  projectId: z.string().max(40).nullable().optional(),
});

export async function excluirFiltroAction(
  entrada: z.input<typeof excluirSchema>,
): Promise<FiltroActionResult> {
  const parsed = excluirSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Filtro inválido." };

  return executar(async (contexto) => {
    const removido = await excluirFiltro({
      id: parsed.data.id,
      userId: contexto.userId,
      organizationId: contexto.organizationId,
    });

    if (!removido) {
      return { ok: false, erro: "Este filtro não é seu para excluir." };
    }

    return {
      ok: true,
      filtros: await listarFiltrosSalvos({
        organizationId: contexto.organizationId,
        userId: contexto.userId,
        projectId: parsed.data.projectId ?? null,
      }),
    };
  });
}

const lembrarSchema = z.object({
  budgetId: z.string().min(1).max(40),
  projectId: z.string().max(40).nullable().optional(),
  consulta: consultaSchema,
});

export async function lembrarFiltroAction(
  entrada: z.input<typeof lembrarSchema>,
): Promise<void> {
  const parsed = lembrarSchema.safeParse(entrada);
  if (!parsed.success) return;

  try {
    const contexto = await requireContextOuErro();
    await lembrarFiltro({
      userId: contexto.userId,
      budgetId: parsed.data.budgetId,
      projectId: parsed.data.projectId ?? null,
      consulta: parsed.data.consulta,
    });
  } catch {
    // Memoria de filtro e conveniencia: falhar aqui nao pode atrapalhar quem
    // esta orcando.
  }
}

async function executar(
  operacao: (contexto: {
    organizationId: string;
    userId: string;
  }) => Promise<FiltroActionResult>,
): Promise<FiltroActionResult> {
  try {
    const contexto = await requireContextOuErro();
    return await operacao(contexto);
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, erro: "Sua sessão expirou. Entre novamente." };
    }

    console.error("Falha em action de filtro:", error);
    return { ok: false, erro: "Não foi possível salvar o filtro." };
  }
}
