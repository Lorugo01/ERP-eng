import type { RoundingModeName } from "../calc/decimal";
import type { BdiModeName } from "../calc/types";

export type NodeKindName = "GROUP" | "ITEM";
export type ReviewStatusName = "PENDENTE" | "APROVADO" | "DIVERGENTE";
export type ItemSourceName = "COMPOSITION" | "INPUT" | "MANUAL";
export type BudgetStatusName = "RASCUNHO" | "EM_REVISAO" | "APROVADO" | "ARQUIVADO";

/**
 * DTOs do orcamento.
 *
 * Decimal do Prisma vira string aqui de proposito: e o unico jeito de o valor
 * atravessar a fronteira servidor -> cliente sem passar por Number e perder
 * precisao no caminho.
 */
export interface BudgetNodeDTO {
  id: string;
  parentId: string | null;
  kind: NodeKindName;
  path: string;
  depth: number;
  sortIndex: number;
  code: string | null;
  description: string;
  unit: string | null;
  quantity: string | null;
  unitCost: string | null;
  bdiPercentOverride: string | null;
  reviewStatus: ReviewStatusName;
  source: ItemSourceName;
  compositionId: string | null;
  compositionCode: string | null;
  baseSlug: string | null;
  /** Referencia da publicacao de preco congelada no item (AAAA-MM). */
  priceReference: string | null;
}

export interface BudgetDTO {
  id: string;
  version: number;
  name: string;
  status: BudgetStatusName;
  notes: string | null;
  bdiMode: BdiModeName;
  bdiPercent: string;
  socialChargesHorista: string;
  socialChargesMensalista: string;
  roundingMode: RoundingModeName;
  roundingScale: number;
  totalDirectCost: string;
  totalWithBdi: string;
  project: {
    id: string;
    code: string | null;
    name: string;
    client: string | null;
    city: string | null;
    uf: string | null;
  };
  nodes: BudgetNodeDTO[];
}

export interface ProjetoResumoDTO {
  id: string;
  code: string | null;
  name: string;
  client: string | null;
  city: string | null;
  uf: string | null;
  status: "RASCUNHO" | "ATIVO" | "ARQUIVADO";
  updatedAt: string;
  orcamentos: number;
  ultimoOrcamento: {
    id: string;
    version: number;
    name: string;
    status: BudgetStatusName;
    totalWithBdi: string;
  } | null;
}
