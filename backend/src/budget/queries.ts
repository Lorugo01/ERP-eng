import { prisma } from "../db";
import type { BudgetDTO, BudgetNodeDTO, ProjetoResumoDTO } from "./types";

/**
 * Leituras do orcamento.
 *
 * Toda consulta recebe `organizationId` e filtra por ele na propria clausula
 * where — nunca busca por id e checa depois. Assim um id valido de outra
 * organizacao simplesmente nao encontra nada, em vez de vazar a existencia do
 * registro pela diferenca entre 403 e 404.
 */

function decimalParaString(valor: unknown): string {
  return valor === null || valor === undefined ? "0" : String(valor);
}

function decimalOpcional(valor: unknown): string | null {
  return valor === null || valor === undefined ? null : String(valor);
}

export async function carregarOrcamento(
  budgetId: string,
  organizationId: string,
): Promise<BudgetDTO | null> {
  const orcamento = await prisma.budget.findFirst({
    where: { id: budgetId, project: { organizationId } },
    select: {
      id: true,
      version: true,
      name: true,
      status: true,
      notes: true,
      bdiMode: true,
      bdiPercent: true,
      socialChargesHorista: true,
      socialChargesMensalista: true,
      roundingMode: true,
      roundingScale: true,
      totalDirectCost: true,
      totalWithBdi: true,
      project: {
        select: { id: true, code: true, name: true, client: true, city: true, uf: true },
      },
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
          bdiPercentOverride: true,
          reviewStatus: true,
          source: true,
          compositionId: true,
          composition: {
            select: { code: true, priceBase: { select: { slug: true } } },
          },
          priceRelease: {
            select: { referenceYear: true, referenceMonth: true },
          },
        },
      },
    },
  });

  if (!orcamento) return null;

  const nodes: BudgetNodeDTO[] = orcamento.nodes.map((no) => ({
    id: no.id,
    parentId: no.parentId,
    kind: no.kind,
    path: no.path,
    depth: no.depth,
    sortIndex: no.sortIndex,
    code: no.code,
    description: no.description,
    unit: no.unit,
    quantity: decimalOpcional(no.quantity),
    unitCost: decimalOpcional(no.unitCostSnapshot),
    bdiPercentOverride: decimalOpcional(no.bdiPercentOverride),
    reviewStatus: no.reviewStatus,
    source: no.source,
    compositionId: no.compositionId,
    compositionCode: no.composition?.code ?? null,
    baseSlug: no.composition?.priceBase?.slug ?? null,
    priceReference: no.priceRelease
      ? `${no.priceRelease.referenceYear}-${String(no.priceRelease.referenceMonth).padStart(2, "0")}`
      : null,
  }));

  return {
    id: orcamento.id,
    version: orcamento.version,
    name: orcamento.name,
    status: orcamento.status,
    notes: orcamento.notes,
    bdiMode: orcamento.bdiMode,
    bdiPercent: decimalParaString(orcamento.bdiPercent),
    socialChargesHorista: decimalParaString(orcamento.socialChargesHorista),
    socialChargesMensalista: decimalParaString(orcamento.socialChargesMensalista),
    roundingMode: orcamento.roundingMode,
    roundingScale: orcamento.roundingScale,
    totalDirectCost: decimalParaString(orcamento.totalDirectCost),
    totalWithBdi: decimalParaString(orcamento.totalWithBdi),
    project: orcamento.project,
    nodes,
  };
}

export async function listarProjetos(
  organizationId: string,
): Promise<ProjetoResumoDTO[]> {
  const projetos = await prisma.project.findMany({
    where: { organizationId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      code: true,
      name: true,
      client: true,
      city: true,
      uf: true,
      status: true,
      updatedAt: true,
      _count: { select: { budgets: true } },
      budgets: {
        orderBy: { version: "desc" },
        take: 1,
        select: {
          id: true,
          version: true,
          name: true,
          status: true,
          totalWithBdi: true,
        },
      },
    },
  });

  return projetos.map((projeto) => ({
    id: projeto.id,
    code: projeto.code,
    name: projeto.name,
    client: projeto.client,
    city: projeto.city,
    uf: projeto.uf,
    status: projeto.status,
    updatedAt: projeto.updatedAt.toISOString(),
    orcamentos: projeto._count.budgets,
    ultimoOrcamento: projeto.budgets[0]
      ? {
          id: projeto.budgets[0].id,
          version: projeto.budgets[0].version,
          name: projeto.budgets[0].name,
          status: projeto.budgets[0].status,
          totalWithBdi: decimalParaString(projeto.budgets[0].totalWithBdi),
        }
      : null,
  }));
}

export interface ResumoOrganizacao {
  projetos: number;
  orcamentos: number;
  itensPendentes: number;
  itensDivergentes: number;
  valorEmOrcamento: string;
  basesImportadas: Array<{
    slug: string;
    nome: string;
    referencia: string;
    uf: string;
    desonerado: boolean;
    itens: number;
  }>;
}

export async function carregarResumo(
  organizationId: string,
): Promise<ResumoOrganizacao> {
  const [projetos, orcamentos, statusPorItem, somaOrcamentos, releases] =
    await Promise.all([
      prisma.project.count({ where: { organizationId } }),
      prisma.budget.count({ where: { project: { organizationId } } }),
      prisma.budgetNode.groupBy({
        by: ["reviewStatus"],
        where: { kind: "ITEM", budget: { project: { organizationId } } },
        _count: { _all: true },
      }),
      prisma.budget.aggregate({
        where: { project: { organizationId } },
        _sum: { totalWithBdi: true },
      }),
      prisma.priceBaseRelease.findMany({
        orderBy: [{ referenceYear: "desc" }, { referenceMonth: "desc" }],
        take: 6,
        select: {
          uf: true,
          referenceYear: true,
          referenceMonth: true,
          desonerado: true,
          itemCount: true,
          priceBase: { select: { slug: true, name: true } },
        },
      }),
    ]);

  const contagem = (status: string) =>
    statusPorItem.find((linha) => linha.reviewStatus === status)?._count._all ?? 0;

  return {
    projetos,
    orcamentos,
    itensPendentes: contagem("PENDENTE"),
    itensDivergentes: contagem("DIVERGENTE"),
    valorEmOrcamento: decimalParaString(somaOrcamentos._sum.totalWithBdi),
    basesImportadas: releases.map((release) => ({
      slug: release.priceBase.slug,
      nome: release.priceBase.name,
      referencia: `${String(release.referenceMonth).padStart(2, "0")}/${release.referenceYear}`,
      uf: release.uf,
      desonerado: release.desonerado,
      itens: release.itemCount,
    })),
  };
}
