"use server";

import { revalidatePath } from "next/cache";
import { AuthError } from "@orcaeng/backend/auth/errors";
import {
  atualizarNo,
  BudgetError,
  inserirNo,
  removerNo,
} from "@orcaeng/backend/budget";
import { z } from "zod";

import { requireContextOuErro } from "@/lib/session";

/**
 * Server actions da tela de orcamento.
 *
 * Todas seguem o mesmo contrato: validam a entrada com zod, resolvem o
 * contexto (sessao + organizacao) no servidor e devolvem
 * `{ ok, erro?, totais? }`. Nunca lancam para o cliente — erro virado excecao
 * em Server Action vira mensagem generica e a UI perde a chance de explicar o
 * que aconteceu.
 */

export interface ActionResult {
  ok: boolean;
  erro?: string;
  totais?: { totalDirectCost: string; totalWithBdi: string };
  nodeId?: string;
}

const numeroOpcional = z
  .string()
  .max(24)
  .regex(/^-?\d*\.?\d*$/, "Valor numérico inválido.")
  .nullable();

const atualizarSchema = z.object({
  nodeId: z.string().min(1).max(40),
  quantity: numeroOpcional.optional(),
  unitCost: numeroOpcional.optional(),
  description: z.string().trim().min(1).max(500).optional(),
  unit: z.string().trim().max(12).nullable().optional(),
  bdiPercentOverride: numeroOpcional.optional(),
  reviewStatus: z.enum(["PENDENTE", "APROVADO", "DIVERGENTE"]).optional(),
});

export async function atualizarNoAction(
  entrada: z.input<typeof atualizarSchema>,
): Promise<ActionResult> {
  const parsed = atualizarSchema.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  return executar(async (organizationId) => {
    const { budgetId, totais } = await atualizarNo({ ...parsed.data, organizationId });
    revalidatePath(`/orcamentos/${budgetId}`);
    return {
      ok: true,
      totais: {
        totalDirectCost: totais.totalDirectCost,
        totalWithBdi: totais.totalWithBdi,
      },
    };
  });
}

const inserirSchema = z.object({
  budgetId: z.string().min(1).max(40),
  parentId: z.string().min(1).max(40).nullable(),
  kind: z.enum(["GROUP", "ITEM"]),
  description: z.string().trim().min(1).max(500),
  unit: z.string().trim().max(12).nullable().optional(),
  quantity: numeroOpcional.optional(),
  compositionId: z.string().min(1).max(40).nullable().optional(),
});

export async function inserirNoAction(
  entrada: z.input<typeof inserirSchema>,
): Promise<ActionResult> {
  const parsed = inserirSchema.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  return executar(async (organizationId) => {
    const { nodeId, totais } = await inserirNo({ ...parsed.data, organizationId });
    revalidatePath(`/orcamentos/${parsed.data.budgetId}`);
    return {
      ok: true,
      nodeId,
      totais: {
        totalDirectCost: totais.totalDirectCost,
        totalWithBdi: totais.totalWithBdi,
      },
    };
  });
}

const removerSchema = z.object({ nodeId: z.string().min(1).max(40) });

export async function removerNoAction(
  entrada: z.input<typeof removerSchema>,
): Promise<ActionResult> {
  const parsed = removerSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Item inválido." };

  return executar(async (organizationId) => {
    const { budgetId, totais } = await removerNo(parsed.data.nodeId, organizationId);
    revalidatePath(`/orcamentos/${budgetId}`);
    return {
      ok: true,
      totais: {
        totalDirectCost: totais.totalDirectCost,
        totalWithBdi: totais.totalWithBdi,
      },
    };
  });
}

/**
 * Traduz as excecoes conhecidas em mensagem para o usuario.
 * Qualquer outra vira texto generico: mensagem de erro nao pode revelar
 * estrutura interna do sistema.
 */
async function executar(
  operacao: (organizationId: string) => Promise<ActionResult>,
): Promise<ActionResult> {
  try {
    const contexto = await requireContextOuErro();
    return await operacao(contexto.organizationId);
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, erro: "Sua sessão expirou. Entre novamente." };
    }
    if (error instanceof BudgetError) {
      return { ok: false, erro: error.message };
    }

    console.error("Falha em action de orçamento:", error);
    return { ok: false, erro: "Não foi possível salvar. Tente novamente." };
  }
}
