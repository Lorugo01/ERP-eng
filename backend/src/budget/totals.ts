import { computeBudgetTotals } from "../calc/budget";
import type { CalcNode } from "../calc/types";
import { prisma } from "../db";

export interface TotaisOrcamento {
  totalDirectCost: string;
  totalWithBdi: string;
  porNo: Map<string, { directTotal: string; totalWithBdi: string; sharePercent: string }>;
}

/**
 * Recalcula a arvore inteira e grava os totais.
 *
 * Roda em UMA consulta de leitura e um UPDATE em massa: recalcular no banco
 * (com trigger ou CTE recursiva) espalharia a regra de calculo por dois
 * lugares, e o motor em TypeScript e o unico que esta coberto por teste.
 */
export async function recalcularEGravarTotais(
  budgetId: string,
): Promise<TotaisOrcamento> {
  const orcamento = await prisma.budget.findUniqueOrThrow({
    where: { id: budgetId },
    select: {
      bdiMode: true,
      bdiPercent: true,
      roundingMode: true,
      roundingScale: true,
      nodes: {
        select: {
          id: true,
          parentId: true,
          kind: true,
          sortIndex: true,
          quantity: true,
          unitCostSnapshot: true,
          bdiPercentOverride: true,
        },
      },
    },
  });

  const nos: CalcNode[] = orcamento.nodes.map((no) => ({
    id: no.id,
    parentId: no.parentId,
    kind: no.kind,
    sortIndex: no.sortIndex,
    quantity: no.quantity ? String(no.quantity) : null,
    unitCost: no.unitCostSnapshot ? String(no.unitCostSnapshot) : null,
    bdiPercentOverride: no.bdiPercentOverride ? String(no.bdiPercentOverride) : null,
  }));

  const resultado = computeBudgetTotals(nos, {
    bdiMode: orcamento.bdiMode,
    bdiPercent: String(orcamento.bdiPercent),
    rounding: { mode: orcamento.roundingMode, scale: orcamento.roundingScale },
  });

  await prisma.$transaction([
    ...[...resultado.nodes.values()].map((total) =>
      prisma.budgetNode.update({
        where: { id: total.id },
        data: { computedTotal: total.directTotal },
      }),
    ),
    prisma.budget.update({
      where: { id: budgetId },
      data: {
        totalDirectCost: resultado.totalDirectCost,
        totalWithBdi: resultado.totalWithBdi,
        totalsUpdatedAt: new Date(),
      },
    }),
  ]);

  return {
    totalDirectCost: resultado.totalDirectCost,
    totalWithBdi: resultado.totalWithBdi,
    porNo: new Map(
      [...resultado.nodes.entries()].map(([id, total]) => [
        id,
        {
          directTotal: total.directTotal,
          totalWithBdi: total.totalWithBdi,
          sharePercent: total.sharePercent,
        },
      ]),
    ),
  };
}
