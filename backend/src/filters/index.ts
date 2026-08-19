import { prisma } from "../db";

/**
 * Filtros salvos e memoria de filtro.
 *
 * Dois mecanismos diferentes de proposito:
 *
 *  - SavedFilter e explicito: o usuario nomeia ("Itens divergentes da
 *    fundacao") e reutiliza quando quiser, podendo compartilhar com a equipe;
 *  - FilterMemory e implicito: guarda o ultimo filtro aplicado em cada
 *    orcamento para que reabrir a tela devolva exatamente a visao anterior,
 *    sem o usuario precisar refazer a busca.
 */

export interface FiltroSalvoDTO {
  id: string;
  nome: string;
  consulta: string;
  escopo: "ORGANIZACAO" | "PROJETO";
  compartilhado: boolean;
  projectId: string | null;
  proprio: boolean;
}

/** Guarda apenas a string do command palette; o parser reconstroi o resto. */
interface ConsultaSerializada {
  consulta: string;
}

function lerConsulta(valor: unknown): string {
  if (valor && typeof valor === "object" && "consulta" in valor) {
    const consulta = (valor as ConsultaSerializada).consulta;
    return typeof consulta === "string" ? consulta : "";
  }
  return "";
}

export async function listarFiltrosSalvos(params: {
  organizationId: string;
  userId: string;
  projectId?: string | null;
}): Promise<FiltroSalvoDTO[]> {
  const filtros = await prisma.savedFilter.findMany({
    where: {
      organizationId: params.organizationId,
      AND: [
        // Os proprios sempre; os dos colegas, so os compartilhados.
        { OR: [{ userId: params.userId }, { isShared: true }] },
        // Filtro de projeto nao esconde os globais (projectId null).
        params.projectId
          ? { OR: [{ projectId: params.projectId }, { projectId: null }] }
          : {},
      ],
    },
    orderBy: [{ updatedAt: "desc" }],
    select: {
      id: true,
      name: true,
      query: true,
      scope: true,
      isShared: true,
      projectId: true,
      userId: true,
    },
  });

  return filtros.map((filtro) => ({
    id: filtro.id,
    nome: filtro.name,
    consulta: lerConsulta(filtro.query),
    escopo: filtro.scope,
    compartilhado: filtro.isShared,
    projectId: filtro.projectId,
    proprio: filtro.userId === params.userId,
  }));
}

export async function salvarFiltro(params: {
  organizationId: string;
  userId: string;
  nome: string;
  consulta: string;
  projectId?: string | null;
  compartilhado?: boolean;
}): Promise<FiltroSalvoDTO> {
  const nome = params.nome.trim().slice(0, 80);

  const filtro = await prisma.savedFilter.upsert({
    where: { userId_name: { userId: params.userId, name: nome } },
    update: {
      query: { consulta: params.consulta },
      isShared: params.compartilhado ?? false,
      projectId: params.projectId ?? null,
      scope: params.projectId ? "PROJETO" : "ORGANIZACAO",
    },
    create: {
      organizationId: params.organizationId,
      userId: params.userId,
      name: nome,
      query: { consulta: params.consulta },
      isShared: params.compartilhado ?? false,
      projectId: params.projectId ?? null,
      scope: params.projectId ? "PROJETO" : "ORGANIZACAO",
    },
    select: {
      id: true,
      name: true,
      query: true,
      scope: true,
      isShared: true,
      projectId: true,
    },
  });

  return {
    id: filtro.id,
    nome: filtro.name,
    consulta: lerConsulta(filtro.query),
    escopo: filtro.scope,
    compartilhado: filtro.isShared,
    projectId: filtro.projectId,
    proprio: true,
  };
}

export async function excluirFiltro(params: {
  id: string;
  userId: string;
  organizationId: string;
}): Promise<boolean> {
  // Filtrar por userId no delete garante que ninguem apague o filtro do colega.
  const resultado = await prisma.savedFilter.deleteMany({
    where: {
      id: params.id,
      userId: params.userId,
      organizationId: params.organizationId,
    },
  });

  return resultado.count > 0;
}

export async function lembrarFiltro(params: {
  userId: string;
  budgetId: string;
  projectId: string | null;
  consulta: string;
}): Promise<void> {
  await prisma.filterMemory.upsert({
    where: { userId_budgetId: { userId: params.userId, budgetId: params.budgetId } },
    update: { query: { consulta: params.consulta } },
    create: {
      userId: params.userId,
      budgetId: params.budgetId,
      projectId: params.projectId,
      query: { consulta: params.consulta },
    },
  });
}

export async function recuperarFiltroLembrado(params: {
  userId: string;
  budgetId: string;
}): Promise<string> {
  const memoria = await prisma.filterMemory.findUnique({
    where: { userId_budgetId: { userId: params.userId, budgetId: params.budgetId } },
    select: { query: true },
  });

  return lerConsulta(memoria?.query);
}
