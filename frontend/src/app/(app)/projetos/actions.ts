"use server";

import { revalidatePath } from "next/cache";
import { AuthError, assertCan, type ActiveContext } from "@orcaeng/backend/auth/access";
import {
  alterarStatusOrcamento,
  BudgetError,
  criarProjeto,
  criarVersao,
} from "@orcaeng/backend/budget";
import { z } from "zod";

import { requireContextOuErro } from "@/lib/session";

/**
 * Actions de projeto e versionamento.
 *
 * Diferente das actions da arvore, estas verificam permissao explicitamente:
 * criar projeto e aprovar orcamento sao acoes que o papel "visualizador" nao
 * pode executar nem por chamada direta.
 */

export interface ProjetoActionResult {
  ok: boolean;
  erro?: string;
  projectId?: string;
  budgetId?: string;
}

const ufSchema = z
  .string()
  .trim()
  .length(2, "UF inválida.")
  .regex(/^[A-Za-z]{2}$/, "UF inválida.")
  .transform((valor) => valor.toUpperCase());

const criarProjetoSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do projeto.").max(160),
  client: z.string().trim().max(160).optional().or(z.literal("")),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  uf: ufSchema.optional().or(z.literal("")),
  code: z.string().trim().max(40).optional().or(z.literal("")),
});

export async function criarProjetoAction(
  entrada: z.input<typeof criarProjetoSchema>,
): Promise<ProjetoActionResult> {
  const parsed = criarProjetoSchema.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  return executar(async (contexto) => {
    assertCan(contexto, "projeto", "criar");

    const { projectId, budgetId } = await criarProjeto({
      organizationId: contexto.organizationId,
      userId: contexto.userId,
      name: parsed.data.name,
      client: parsed.data.client || null,
      city: parsed.data.city || null,
      uf: parsed.data.uf || null,
      code: parsed.data.code || null,
    });

    revalidatePath("/projetos");
    revalidatePath("/");

    return { ok: true, projectId, budgetId };
  });
}

const criarVersaoSchema = z.object({
  budgetId: z.string().min(1).max(40),
  nome: z.string().trim().max(160).optional(),
});

export async function criarVersaoAction(
  entrada: z.input<typeof criarVersaoSchema>,
): Promise<ProjetoActionResult> {
  const parsed = criarVersaoSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Dados inválidos." };

  return executar(async (contexto) => {
    assertCan(contexto, "orcamento", "versionar");

    const { budgetId } = await criarVersao({
      budgetId: parsed.data.budgetId,
      organizationId: contexto.organizationId,
      userId: contexto.userId,
      nome: parsed.data.nome,
    });

    revalidatePath("/projetos");

    return { ok: true, budgetId };
  });
}

const statusSchema = z.object({
  budgetId: z.string().min(1).max(40),
  status: z.enum(["RASCUNHO", "EM_REVISAO", "APROVADO", "ARQUIVADO"]),
});

export async function alterarStatusOrcamentoAction(
  entrada: z.input<typeof statusSchema>,
): Promise<ProjetoActionResult> {
  const parsed = statusSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, erro: "Situação inválida." };

  return executar(async (contexto) => {
    // Aprovar congela o orcamento; e uma decisao de quem responde pela proposta.
    assertCan(
      contexto,
      "orcamento",
      parsed.data.status === "APROVADO" ? "aprovar" : "atualizar",
    );

    await alterarStatusOrcamento({
      budgetId: parsed.data.budgetId,
      organizationId: contexto.organizationId,
      status: parsed.data.status,
    });

    revalidatePath("/projetos");
    revalidatePath(`/orcamentos/${parsed.data.budgetId}`);

    return { ok: true, budgetId: parsed.data.budgetId };
  });
}

async function executar(
  operacao: (contexto: ActiveContext) => Promise<ProjetoActionResult>,
): Promise<ProjetoActionResult> {
  try {
    const contexto = await requireContextOuErro();
    return await operacao(contexto);
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        ok: false,
        erro:
          error.status === 403
            ? "Seu perfil não permite esta ação."
            : "Sua sessão expirou. Entre novamente.",
      };
    }
    if (error instanceof BudgetError) {
      return { ok: false, erro: error.message };
    }

    console.error("Falha em action de projeto:", error);
    return { ok: false, erro: "Não foi possível concluir. Tente novamente." };
  }
}
