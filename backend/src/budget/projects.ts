import { prisma } from "../db";
import { BudgetError } from "./mutations";
import type { BudgetStatusName } from "./types";

/**
 * Ciclo de vida de projeto e orcamento.
 *
 * A versao e a unidade de comparacao do produto: em vez de editar o orcamento
 * aprovado, o orcamentista cria a v2 a partir dele. As duas ficam lado a lado
 * no historico, e o cliente consegue ver o que mudou entre uma proposta e
 * outra.
 */

export interface OrcamentoResumoDTO {
  id: string;
  version: number;
  name: string;
  status: BudgetStatusName;
  totalDirectCost: string;
  totalWithBdi: string;
  itens: number;
  atualizadoEm: string;
}

export interface ProjetoDetalheDTO {
  id: string;
  code: string | null;
  name: string;
  client: string | null;
  city: string | null;
  uf: string | null;
  description: string | null;
  status: "RASCUNHO" | "ATIVO" | "ARQUIVADO";
  orcamentos: OrcamentoResumoDTO[];
}

/** Encargos padrao para um orcamento novo (SINAPI, media nacional). */
const PADRAO = {
  bdiPercent: "22",
  socialChargesHorista: "112",
  socialChargesMensalista: "72",
} as const;

export async function carregarProjeto(
  projectId: string,
  organizationId: string,
): Promise<ProjetoDetalheDTO | null> {
  const projeto = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: {
      id: true,
      code: true,
      name: true,
      client: true,
      city: true,
      uf: true,
      description: true,
      status: true,
      budgets: {
        orderBy: { version: "desc" },
        select: {
          id: true,
          version: true,
          name: true,
          status: true,
          totalDirectCost: true,
          totalWithBdi: true,
          updatedAt: true,
          _count: { select: { nodes: true } },
        },
      },
    },
  });

  if (!projeto) return null;

  return {
    id: projeto.id,
    code: projeto.code,
    name: projeto.name,
    client: projeto.client,
    city: projeto.city,
    uf: projeto.uf,
    description: projeto.description,
    status: projeto.status,
    orcamentos: projeto.budgets.map((orcamento) => ({
      id: orcamento.id,
      version: orcamento.version,
      name: orcamento.name,
      status: orcamento.status,
      totalDirectCost: String(orcamento.totalDirectCost),
      totalWithBdi: String(orcamento.totalWithBdi),
      itens: orcamento._count.nodes,
      atualizadoEm: orcamento.updatedAt.toISOString(),
    })),
  };
}

export interface CriarProjetoInput {
  organizationId: string;
  userId: string;
  name: string;
  client?: string | null;
  city?: string | null;
  uf?: string | null;
  code?: string | null;
}

export async function criarProjeto(
  entrada: CriarProjetoInput,
): Promise<{ projectId: string; budgetId: string }> {
  // Projeto sem orcamento nenhum e um beco sem saida na interface, entao a
  // v1 nasce junto.
  return prisma.$transaction(async (tx) => {
    if (entrada.code) {
      const duplicado = await tx.project.findFirst({
        where: { organizationId: entrada.organizationId, code: entrada.code },
        select: { id: true },
      });

      if (duplicado) {
        throw new BudgetError(
          "VALOR_INVALIDO",
          "Já existe um projeto com este código.",
        );
      }
    }

    const projeto = await tx.project.create({
      data: {
        organizationId: entrada.organizationId,
        createdById: entrada.userId,
        name: entrada.name,
        client: entrada.client ?? null,
        city: entrada.city ?? null,
        uf: entrada.uf ?? null,
        code: entrada.code ?? null,
      },
      select: { id: true },
    });

    const orcamento = await tx.budget.create({
      data: {
        projectId: projeto.id,
        createdById: entrada.userId,
        version: 1,
        name: "Orçamento base",
        ...PADRAO,
      },
      select: { id: true },
    });

    return { projectId: projeto.id, budgetId: orcamento.id };
  });
}

export interface CriarVersaoInput {
  budgetId: string;
  organizationId: string;
  userId: string;
  nome?: string;
}

/**
 * Cria a proxima versao copiando a arvore inteira do orcamento de origem.
 *
 * A copia preserva os snapshots de preco: a v2 comeca identica a v1, e
 * qualquer diferenca posterior e uma decisao consciente de quem editou.
 */
export async function criarVersao(
  entrada: CriarVersaoInput,
): Promise<{ budgetId: string }> {
  return prisma.$transaction(async (tx) => {
    const origem = await tx.budget.findFirst({
      where: { id: entrada.budgetId, project: { organizationId: entrada.organizationId } },
      select: {
        id: true,
        projectId: true,
        name: true,
        bdiMode: true,
        bdiPercent: true,
        socialChargesHorista: true,
        socialChargesMensalista: true,
        roundingMode: true,
        roundingScale: true,
        defaultReleaseId: true,
        totalDirectCost: true,
        totalWithBdi: true,
        nodes: {
          orderBy: { path: "asc" },
          select: {
            id: true,
            parentId: true,
            kind: true,
            path: true,
            depth: true,
            sortIndex: true,
            code: true,
            description: true,
            unit: true,
            quantity: true,
            unitCostSnapshot: true,
            computedTotal: true,
            bdiPercentOverride: true,
            source: true,
            compositionId: true,
            inputId: true,
            priceReleaseId: true,
          },
        },
      },
    });

    if (!origem) {
      throw new BudgetError("NAO_ENCONTRADO", "Orçamento não encontrado.");
    }

    const ultima = await tx.budget.findFirst({
      where: { projectId: origem.projectId },
      orderBy: { version: "desc" },
      select: { version: true },
    });

    const novo = await tx.budget.create({
      data: {
        projectId: origem.projectId,
        createdById: entrada.userId,
        parentBudgetId: origem.id,
        version: (ultima?.version ?? 0) + 1,
        name: entrada.nome?.trim() || origem.name,
        bdiMode: origem.bdiMode,
        bdiPercent: origem.bdiPercent,
        socialChargesHorista: origem.socialChargesHorista,
        socialChargesMensalista: origem.socialChargesMensalista,
        roundingMode: origem.roundingMode,
        roundingScale: origem.roundingScale,
        defaultReleaseId: origem.defaultReleaseId,
        totalDirectCost: origem.totalDirectCost,
        totalWithBdi: origem.totalWithBdi,
        totalsUpdatedAt: new Date(),
      },
      select: { id: true },
    });

    if (origem.nodes.length > 0) {
      // Os nos vem ordenados por path, entao o pai sempre ja ganhou id novo
      // quando o filho e criado. createMany nao serve: precisamos religar
      // parentId um a um.
      const idsNovos = new Map<string, string>();

      for (const no of origem.nodes) {
        const criado = await tx.budgetNode.create({
          data: {
            budgetId: novo.id,
            parentId: no.parentId ? (idsNovos.get(no.parentId) ?? null) : null,
            kind: no.kind,
            path: no.path,
            depth: no.depth,
            sortIndex: no.sortIndex,
            code: no.code,
            description: no.description,
            unit: no.unit,
            quantity: no.quantity,
            unitCostSnapshot: no.unitCostSnapshot,
            computedTotal: no.computedTotal,
            bdiPercentOverride: no.bdiPercentOverride,
            source: no.source,
            compositionId: no.compositionId,
            inputId: no.inputId,
            priceReleaseId: no.priceReleaseId,
          },
          select: { id: true },
        });

        idsNovos.set(no.id, criado.id);
      }
    }

    return { budgetId: novo.id };
  });
}

export async function alterarStatusOrcamento(params: {
  budgetId: string;
  organizationId: string;
  status: BudgetStatusName;
}): Promise<void> {
  const atualizados = await prisma.budget.updateMany({
    where: {
      id: params.budgetId,
      project: { organizationId: params.organizationId },
    },
    data: { status: params.status },
  });

  if (atualizados.count === 0) {
    throw new BudgetError("NAO_ENCONTRADO", "Orçamento não encontrado.");
  }
}

export interface OrcamentoRecenteDTO {
  id: string;
  name: string;
  version: number;
  status: BudgetStatusName;
  totalWithBdi: string;
  atualizadoEm: string;
  projeto: { id: string; name: string; client: string | null };
  pendentes: number;
  divergentes: number;
}

export async function listarOrcamentosRecentes(
  organizationId: string,
  limite = 6,
): Promise<OrcamentoRecenteDTO[]> {
  const orcamentos = await prisma.budget.findMany({
    where: { project: { organizationId } },
    orderBy: { updatedAt: "desc" },
    take: limite,
    select: {
      id: true,
      name: true,
      version: true,
      status: true,
      totalWithBdi: true,
      updatedAt: true,
      project: { select: { id: true, name: true, client: true } },
    },
  });

  if (orcamentos.length === 0) return [];

  // Uma agregacao para todos os orcamentos da lista, em vez de uma consulta
  // por card.
  const porStatus = await prisma.budgetNode.groupBy({
    by: ["budgetId", "reviewStatus"],
    where: {
      kind: "ITEM",
      budgetId: { in: orcamentos.map((orcamento) => orcamento.id) },
      reviewStatus: { in: ["PENDENTE", "DIVERGENTE"] },
    },
    _count: { _all: true },
  });

  const contagem = new Map<string, { pendentes: number; divergentes: number }>();
  for (const linha of porStatus) {
    const atual = contagem.get(linha.budgetId) ?? { pendentes: 0, divergentes: 0 };
    if (linha.reviewStatus === "PENDENTE") atual.pendentes = linha._count._all;
    else atual.divergentes = linha._count._all;
    contagem.set(linha.budgetId, atual);
  }

  return orcamentos.map((orcamento) => ({
    id: orcamento.id,
    name: orcamento.name,
    version: orcamento.version,
    status: orcamento.status,
    totalWithBdi: String(orcamento.totalWithBdi),
    atualizadoEm: orcamento.updatedAt.toISOString(),
    projeto: orcamento.project,
    pendentes: contagem.get(orcamento.id)?.pendentes ?? 0,
    divergentes: contagem.get(orcamento.id)?.divergentes ?? 0,
  }));
}
