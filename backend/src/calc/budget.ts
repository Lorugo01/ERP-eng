import {
  CalcError,
  DEFAULT_ROUNDING,
  HUNDRED,
  ONE,
  percentToFactor,
  round,
  toDecimal,
  ZERO,
  type Decimal,
  type RoundingPolicy,
} from "./decimal";
import type {
  BudgetCalcConfig,
  BudgetCalcResult,
  CalcNode,
  NodeTotals,
} from "./types";

/** Casas usadas em percentuais de participacao. Nao afeta valores monetarios. */
const PERCENT_SCALE = 4;

interface Accumulator {
  direct: Decimal;
  withBdi: Decimal;
}

/**
 * Calcula os totais de toda a arvore do orcamento.
 *
 * Fluxo:
 *  1. valida a arvore (pais existentes, sem ciclo);
 *  2. calcula os ITEMs (quantidade x custo unitario, depois BDI);
 *  3. propaga de baixo para cima somando nos GROUPs.
 *
 * A propagacao e iterativa, ordenada por profundidade decrescente, para nao
 * depender da pilha de recursao: orcamentos reais chegam a milhares de nos.
 */
export function computeBudgetTotals(
  nodes: readonly CalcNode[],
  config: BudgetCalcConfig,
): BudgetCalcResult {
  const rounding = config.rounding ?? DEFAULT_ROUNDING;
  const nodeMap = indexNodes(nodes);
  const depths = computeDepths(nodes, nodeMap);

  const accumulators = new Map<string, Accumulator>();
  const appliedBdi = new Map<string, Decimal>();

  for (const node of nodes) {
    if (node.kind === "ITEM") {
      const { direct, withBdi, bdiPercent } = computeItem(node, config, rounding);
      accumulators.set(node.id, { direct, withBdi });
      appliedBdi.set(node.id, bdiPercent);
    } else {
      accumulators.set(node.id, { direct: ZERO, withBdi: ZERO });
    }
  }

  // Profundidade decrescente garante que todo filho ja esteja somado antes de
  // o pai ser lido.
  const byDepthDesc = [...nodes].sort(
    (a, b) => (depths.get(b.id) ?? 0) - (depths.get(a.id) ?? 0),
  );

  for (const node of byDepthDesc) {
    if (!node.parentId) continue;

    const own = accumulators.get(node.id)!;
    const parent = accumulators.get(node.parentId)!;

    parent.direct = parent.direct.plus(own.direct);
    parent.withBdi = parent.withBdi.plus(own.withBdi);
  }

  let totalDirect = ZERO;
  let totalWithBdi = ZERO;
  for (const node of nodes) {
    if (node.parentId) continue;
    const acc = accumulators.get(node.id)!;
    totalDirect = totalDirect.plus(acc.direct);
    totalWithBdi = totalWithBdi.plus(acc.withBdi);
  }

  const totals = new Map<string, NodeTotals>();
  for (const node of nodes) {
    const acc = accumulators.get(node.id)!;
    totals.set(node.id, {
      id: node.id,
      directTotal: acc.direct.toString(),
      totalWithBdi: acc.withBdi.toString(),
      appliedBdiPercent: (
        appliedBdi.get(node.id) ?? effectiveBdi(acc)
      ).toString(),
      sharePercent: computeShare(acc.direct, totalDirect).toString(),
    });
  }

  const rootIds = nodes
    .filter((node) => !node.parentId)
    .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
    .map((node) => node.id);

  return {
    nodes: totals,
    totalDirectCost: totalDirect.toString(),
    totalWithBdi: totalWithBdi.toString(),
    rootIds,
  };
}

function computeItem(
  node: CalcNode,
  config: BudgetCalcConfig,
  rounding: RoundingPolicy,
): { direct: Decimal; withBdi: Decimal; bdiPercent: Decimal } {
  const quantity = toDecimal(node.quantity);
  const unitCost = toDecimal(node.unitCost);

  if (quantity.isNegative()) {
    throw new CalcError("VALOR_INVALIDO", `Quantidade negativa no item ${node.id}.`, {
      nodeId: node.id,
    });
  }

  const direct = round(quantity.times(unitCost), rounding);
  const bdiPercent = resolveBdiPercent(node, config);
  const withBdi = round(direct.times(percentToFactor(bdiPercent)), rounding);

  return { direct, withBdi, bdiPercent };
}

/**
 * No modo GLOBAL o percentual do orcamento vale para todos os itens; o
 * override so e respeitado no modo POR_ITEM. Aplicar o BDI item a item da o
 * mesmo total de aplicar uma vez no fim, mas permite a UI mostrar o preco de
 * venda de cada linha.
 */
function resolveBdiPercent(node: CalcNode, config: BudgetCalcConfig): Decimal {
  if (config.bdiMode === "GLOBAL") return toDecimal(config.bdiPercent);

  return node.bdiPercentOverride === null || node.bdiPercentOverride === undefined
    ? toDecimal(config.bdiPercent)
    : toDecimal(node.bdiPercentOverride);
}

/** BDI medio de um grupo, deduzido dos totais ja somados. */
function effectiveBdi(acc: Accumulator): Decimal {
  if (acc.direct.isZero()) return ZERO;
  return acc.withBdi
    .dividedBy(acc.direct)
    .minus(ONE)
    .times(HUNDRED)
    .toDecimalPlaces(PERCENT_SCALE);
}

function computeShare(value: Decimal, total: Decimal): Decimal {
  if (total.isZero()) return ZERO;
  return value.dividedBy(total).times(HUNDRED).toDecimalPlaces(PERCENT_SCALE);
}

function indexNodes(nodes: readonly CalcNode[]): Map<string, CalcNode> {
  const map = new Map<string, CalcNode>();
  for (const node of nodes) map.set(node.id, node);

  for (const node of nodes) {
    if (node.parentId && !map.has(node.parentId)) {
      throw new CalcError(
        "NO_ORFAO",
        `No ${node.id} referencia um pai inexistente (${node.parentId}).`,
        { nodeId: node.id, parentId: node.parentId },
      );
    }
  }

  return map;
}

/**
 * Profundidade de cada no, com deteccao de ciclo no caminho ate a raiz.
 * Memoiza para nao repetir a subida em arvores largas.
 */
function computeDepths(
  nodes: readonly CalcNode[],
  nodeMap: ReadonlyMap<string, CalcNode>,
): Map<string, number> {
  const depths = new Map<string, number>();

  for (const node of nodes) {
    if (depths.has(node.id)) continue;

    const chain: string[] = [];
    const seen = new Set<string>();
    let current: CalcNode | undefined = node;

    while (current && !depths.has(current.id)) {
      if (seen.has(current.id)) {
        throw new CalcError(
          "CICLO_ARVORE",
          `Ciclo na arvore do orcamento: ${[...chain, current.id].join(" -> ")}`,
          { cycle: [...chain, current.id] },
        );
      }
      seen.add(current.id);
      chain.push(current.id);
      current = current.parentId ? nodeMap.get(current.parentId) : undefined;
    }

    let depth = current ? (depths.get(current.id) ?? 0) + 1 : 0;
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      depths.set(chain[i]!, depth);
      depth += 1;
    }
  }

  return depths;
}
