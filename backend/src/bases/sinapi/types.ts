import type { InputCategoryName, LaborRegimeName } from "../../calc/types";

/** Um insumo lido da planilha, ja normalizado. */
export interface ParsedInput {
  code: string;
  description: string;
  unit: string;
  category: InputCategoryName;
  laborRegime: LaborRegimeName | null;
  /** Preco na publicacao lida; null quando a planilha nao traz preco. */
  price: string | null;
}

/** Um componente de composicao lido do arquivo analitico. */
export interface ParsedComponent {
  type: "INSUMO" | "COMPOSICAO";
  code: string;
  description: string;
  unit: string;
  coefficient: string;
  unitPrice: string | null;
}

export interface ParsedComposition {
  code: string;
  description: string;
  unit: string;
  group: string | null;
  totalCost: string | null;
  components: ParsedComponent[];
}

export type SinapiFileKind = "insumos" | "composicoes";

export interface ImportOptions {
  filePath: string;
  kind: SinapiFileKind;
  uf: string;
  referenceYear: number;
  referenceMonth: number;
  desonerado: boolean;
  /** Slug da base em `price_base`. Padrao: "sinapi". */
  baseSlug?: string;
  /** Le e valida sem gravar nada. */
  dryRun?: boolean;
  /** Interrompe apos N registros; util para inspecionar um arquivo novo. */
  limit?: number;
  onProgress?: (progresso: ImportProgress) => void;
}

export interface ImportProgress {
  fase: "lendo" | "gravando" | "indexando";
  processados: number;
  total?: number;
}

export interface ImportReport {
  releaseId: string | null;
  base: string;
  uf: string;
  referencia: string;
  desonerado: boolean;
  insumos: number;
  composicoes: number;
  componentes: number;
  precos: number;
  ignorados: number;
  avisos: string[];
  duracaoMs: number;
  dryRun: boolean;
}
