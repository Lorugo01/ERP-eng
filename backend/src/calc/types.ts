import type { Numeric, RoundingPolicy } from "./decimal";

/**
 * Tipos do motor de calculo.
 *
 * De proposito NAO importam nada do Prisma: o motor precisa ser testavel sem
 * banco e reutilizavel pelo importador, pela API e por eventuais simulacoes.
 * A conversao a partir das entidades do banco vive em ./adapters.ts.
 */

export type InputCategoryName =
  | "MATERIAL"
  | "MAO_DE_OBRA"
  | "EQUIPAMENTO"
  | "SERVICO"
  | "TRANSPORTE"
  | "OUTRO";

export type LaborRegimeName = "HORISTA" | "MENSALISTA";

export interface CalcInput {
  id: string;
  category: InputCategoryName;
  /** Relevante apenas quando category === "MAO_DE_OBRA". */
  laborRegime?: LaborRegimeName | null;
  /** Preco unitario na release de referencia, sem encargos. */
  unitPrice: Numeric;
}

/** Um componente aponta para um insumo OU para uma subcomposicao. */
export interface CalcComponent {
  coefficient: Numeric;
  inputId?: string | null;
  compositionId?: string | null;
}

export interface CalcComposition {
  id: string;
  components: CalcComponent[];
}

/** Percentuais de encargos sociais, em percentual (114.5 = 114,5%). */
export interface SocialCharges {
  horista: Numeric;
  mensalista: Numeric;
}

export const NO_SOCIAL_CHARGES: SocialCharges = { horista: 0, mensalista: 0 };

export interface CompositionCalcOptions {
  compositions: ReadonlyMap<string, CalcComposition>;
  inputs: ReadonlyMap<string, CalcInput>;
  socialCharges?: SocialCharges;
  rounding?: RoundingPolicy;
  /**
   * Arredonda o custo unitario de cada subcomposicao antes de multiplicar pelo
   * coeficiente. As planilhas analiticas do SINAPI fazem exatamente isso, entao
   * o padrao e `true` — desligar produz totais que nao batem com a base oficial.
   */
  roundSubCompositions?: boolean;
}

export interface CompositionBreakdownLine {
  kind: "INPUT" | "COMPOSITION";
  refId: string;
  coefficient: string;
  /** Preco unitario ja com encargos sociais aplicados, quando cabe. */
  unitPrice: string;
  total: string;
}

export interface CompositionCostResult {
  compositionId: string;
  unitCost: string;
  lines: CompositionBreakdownLine[];
}

export type NodeKindName = "GROUP" | "ITEM";
export type BdiModeName = "GLOBAL" | "POR_ITEM";

export interface CalcNode {
  id: string;
  parentId: string | null;
  kind: NodeKindName;
  sortIndex?: number;
  /** Somente para ITEM. */
  quantity?: Numeric | null;
  /** Custo unitario congelado do item (snapshot). */
  unitCost?: Numeric | null;
  /** Sobrepoe o BDI do orcamento neste item. */
  bdiPercentOverride?: Numeric | null;
}

export interface BudgetCalcConfig {
  bdiMode: BdiModeName;
  bdiPercent: Numeric;
  rounding?: RoundingPolicy;
}

export interface NodeTotals {
  id: string;
  /** Custo direto, sem BDI. */
  directTotal: string;
  /** Custo com BDI aplicado. */
  totalWithBdi: string;
  /** Percentual de BDI efetivamente usado neste no. */
  appliedBdiPercent: string;
  /** Participacao do no no custo direto total do orcamento, em percentual. */
  sharePercent: string;
}

export interface BudgetCalcResult {
  nodes: Map<string, NodeTotals>;
  totalDirectCost: string;
  totalWithBdi: string;
  /** Nos raiz na ordem em que devem ser exibidos. */
  rootIds: string[];
}
