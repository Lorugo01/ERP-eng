export type TipoCatalogo = "composicao" | "insumo";

export interface BuscaCatalogoParams {
  consulta: string;
  organizationId: string;
  tipo?: TipoCatalogo;
  pagina?: number;
  porPagina?: number;
}

export interface ResultadoCatalogo {
  id: string;
  code: string;
  description: string;
  unit: string;
  group: string | null;
  /** Categoria do insumo (MATERIAL, MAO_DE_OBRA, …); nulo em composicao. */
  category: string | null;
  baseSlug: string;
  baseName: string;
  origin: "oficial" | "propria";
  kind: TipoCatalogo;
  unitPrice: number | null;
  priceReference: string | null;
  uf: string | null;
  desonerado: boolean | null;
  componentCount: number | null;
}

export interface BuscaCatalogoResposta {
  resultados: ResultadoCatalogo[];
  total: number;
  pagina: number;
  porPagina: number;
  facetas: Record<string, Record<string, number>>;
  desconhecidos: string[];
  degradado: boolean;
}
