/**
 * Motor de calculo do OrcaEng.
 *
 * Regras que valem para tudo aqui dentro:
 *  - nenhum acesso a banco, rede ou variavel de ambiente (modulo puro);
 *  - nenhum numero de ponto flutuante em valor monetario ou coeficiente;
 *  - todo arredondamento passa por `round()`, nunca acontece implicitamente.
 *
 * Exemplo de uso:
 *
 * ```ts
 * import { computeCompositionUnitCost, computeBudgetTotals } from "@orcaeng/backend/calc";
 *
 * const unitCost = computeCompositionUnitCost("comp-alvenaria", {
 *   compositions,
 *   inputs,
 *   socialCharges: { horista: 114.5, mensalista: 79.4 },
 * });
 *
 * const totals = computeBudgetTotals(nodes, { bdiMode: "GLOBAL", bdiPercent: 25 });
 * console.log(totals.totalWithBdi);
 * ```
 */
export {
  CalcError,
  DEFAULT_ROUNDING,
  percentToFactor,
  round,
  toDecimal,
  type CalcErrorCode,
  type Decimal,
  type Numeric,
  type RoundingModeName,
  type RoundingPolicy,
} from "./decimal";

export {
  computeCompositionBreakdown,
  computeCompositionUnitCost,
  socialChargeFactor,
} from "./composition";

export { computeBudgetTotals } from "./budget";

export {
  NO_SOCIAL_CHARGES,
  type BdiModeName,
  type BudgetCalcConfig,
  type BudgetCalcResult,
  type CalcComponent,
  type CalcComposition,
  type CalcInput,
  type CalcNode,
  type CompositionBreakdownLine,
  type CompositionCalcOptions,
  type CompositionCostResult,
  type InputCategoryName,
  type LaborRegimeName,
  type NodeKindName,
  type NodeTotals,
  type SocialCharges,
} from "./types";
