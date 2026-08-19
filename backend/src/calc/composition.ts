import {
  CalcError,
  D,
  DEFAULT_ROUNDING,
  ONE,
  percentToFactor,
  round,
  toDecimal,
  ZERO,
  type Decimal,
  type RoundingPolicy,
} from "./decimal";
import {
  NO_SOCIAL_CHARGES,
  type CalcComposition,
  type CalcInput,
  type CompositionBreakdownLine,
  type CompositionCalcOptions,
  type CompositionCostResult,
  type SocialCharges,
} from "./types";

/**
 * Fator de encargos sociais aplicavel a um insumo.
 *
 * Encargo so incide sobre mao de obra. Quando o regime nao foi informado,
 * assume-se horista, que e o caso dominante em composicao de obra e o mais
 * conservador (percentual maior nas tabelas SINAPI).
 */
export function socialChargeFactor(
  input: CalcInput,
  charges: SocialCharges = NO_SOCIAL_CHARGES,
): Decimal {
  if (input.category !== "MAO_DE_OBRA") return ONE;

  const regime = input.laborRegime ?? "HORISTA";
  return percentToFactor(regime === "MENSALISTA" ? charges.mensalista : charges.horista);
}

interface ResolveContext {
  compositions: ReadonlyMap<string, CalcComposition>;
  inputs: ReadonlyMap<string, CalcInput>;
  charges: SocialCharges;
  rounding: RoundingPolicy;
  roundSubCompositions: boolean;
  memo: Map<string, Decimal>;
  visiting: string[];
}

/**
 * Custo unitario de uma composicao, resolvendo subcomposicoes em profundidade.
 *
 * Complexidade: cada composicao e resolvida uma unica vez por chamada
 * (memoizacao), entao arvores com muito reuso nao explodem.
 */
export function computeCompositionUnitCost(
  compositionId: string,
  options: CompositionCalcOptions,
): Decimal {
  const ctx = buildContext(options);
  return resolve(compositionId, ctx);
}

/**
 * Igual a computeCompositionUnitCost, mas devolve tambem a memoria de calculo
 * linha a linha. A UI usa isto para explicar de onde veio o custo, que e o
 * antidoto para a sensacao de "caixa preta".
 */
export function computeCompositionBreakdown(
  compositionId: string,
  options: CompositionCalcOptions,
): CompositionCostResult {
  const ctx = buildContext(options);
  const composition = requireComposition(compositionId, ctx);

  const lines: CompositionBreakdownLine[] = [];
  let total = ZERO;

  for (const component of composition.components) {
    const coefficient = toDecimal(component.coefficient);
    const { kind, refId, unitPrice } = resolveComponentPrice(component, ctx);
    const lineTotal = coefficient.times(unitPrice);

    total = total.plus(lineTotal);
    lines.push({
      kind,
      refId,
      coefficient: coefficient.toString(),
      unitPrice: unitPrice.toString(),
      total: round(lineTotal, ctx.rounding).toString(),
    });
  }

  return {
    compositionId,
    unitCost: round(total, ctx.rounding).toString(),
    lines,
  };
}

function buildContext(options: CompositionCalcOptions): ResolveContext {
  return {
    compositions: options.compositions,
    inputs: options.inputs,
    charges: options.socialCharges ?? NO_SOCIAL_CHARGES,
    rounding: options.rounding ?? DEFAULT_ROUNDING,
    roundSubCompositions: options.roundSubCompositions ?? true,
    memo: new Map(),
    visiting: [],
  };
}

function resolve(compositionId: string, ctx: ResolveContext): Decimal {
  const cached = ctx.memo.get(compositionId);
  if (cached) return cached;

  // Ciclo (A contem B que contem A) travaria a recursao. Detectar aqui e
  // reportar o caminho e muito mais util do que estourar a pilha.
  const cycleStart = ctx.visiting.indexOf(compositionId);
  if (cycleStart !== -1) {
    const cycle = [...ctx.visiting.slice(cycleStart), compositionId];
    throw new CalcError(
      "CICLO_COMPOSICAO",
      `Composicao ciclica detectada: ${cycle.join(" -> ")}`,
      { cycle },
    );
  }

  const composition = requireComposition(compositionId, ctx);

  ctx.visiting.push(compositionId);
  let total = ZERO;
  try {
    for (const component of composition.components) {
      const coefficient = toDecimal(component.coefficient);
      const { unitPrice } = resolveComponentPrice(component, ctx);
      total = total.plus(coefficient.times(unitPrice));
    }
  } finally {
    ctx.visiting.pop();
  }

  const unitCost = round(total, ctx.rounding);
  ctx.memo.set(compositionId, unitCost);
  return unitCost;
}

function resolveComponentPrice(
  component: { coefficient: unknown; inputId?: string | null; compositionId?: string | null },
  ctx: ResolveContext,
): { kind: "INPUT" | "COMPOSITION"; refId: string; unitPrice: Decimal } {
  const hasInput = Boolean(component.inputId);
  const hasComposition = Boolean(component.compositionId);

  if (hasInput === hasComposition) {
    throw new CalcError(
      "COMPONENTE_INVALIDO",
      "Cada componente deve apontar para exatamente um insumo ou uma subcomposicao.",
    );
  }

  if (hasInput) {
    const inputId = component.inputId as string;
    const input = ctx.inputs.get(inputId);
    if (!input) {
      throw new CalcError("INSUMO_NAO_ENCONTRADO", `Insumo ${inputId} nao encontrado.`, {
        inputId,
      });
    }
    const price = toDecimal(input.unitPrice).times(socialChargeFactor(input, ctx.charges));
    return { kind: "INPUT", refId: inputId, unitPrice: price };
  }

  const childId = component.compositionId as string;
  const childCost = resolve(childId, ctx);

  return {
    kind: "COMPOSITION",
    refId: childId,
    // resolve() ja devolve arredondado; quando o usuario desliga o
    // arredondamento por nivel, recalculamos sem a etapa intermediaria.
    unitPrice: ctx.roundSubCompositions ? childCost : resolveUnrounded(childId, ctx),
  };
}

/**
 * Custo da subcomposicao sem o arredondamento por nivel. Usado apenas quando
 * roundSubCompositions === false, para orcamentos que exigem precisao plena.
 */
function resolveUnrounded(compositionId: string, ctx: ResolveContext): Decimal {
  const composition = requireComposition(compositionId, ctx);

  let total = new D(0);
  for (const component of composition.components) {
    const coefficient = toDecimal(component.coefficient);
    const { unitPrice } = resolveComponentPrice(component, ctx);
    total = total.plus(coefficient.times(unitPrice));
  }
  return total;
}

function requireComposition(compositionId: string, ctx: ResolveContext): CalcComposition {
  const composition = ctx.compositions.get(compositionId);
  if (!composition) {
    throw new CalcError(
      "COMPOSICAO_NAO_ENCONTRADA",
      `Composicao ${compositionId} nao encontrada.`,
      { compositionId },
    );
  }
  return composition;
}
