import type { Settings } from "meilisearch";

/**
 * Definicao dos indices.
 *
 * Um indice por tipo de objeto buscavel. Os documentos guardam apenas o que a
 * lista de resultados mostra ou filtra — nada de dado sensivel de projeto
 * dentro do indice de catalogo, que e compartilhado entre organizacoes.
 */
export const INDEX_COMPOSICOES = "composicoes";
export const INDEX_INSUMOS = "insumos";

export interface DocumentoComposicao {
  id: string;
  code: string;
  description: string;
  unit: string;
  group: string | null;
  baseSlug: string;
  baseName: string;
  /** "oficial" para composicao de base publica, "propria" para a da organizacao. */
  origin: "oficial" | "propria";
  /** Preenchido apenas em composicao propria; usado para isolar por organizacao. */
  organizationId: string | null;
  kind: "composicao";
  unitPrice: number | null;
  /** Referencia do preco indexado, no formato AAAA-MM. */
  priceReference: string | null;
  uf: string | null;
  desonerado: boolean | null;
  componentCount: number;
}

export interface DocumentoInsumo {
  id: string;
  code: string;
  description: string;
  unit: string;
  category: string;
  baseSlug: string;
  baseName: string;
  origin: "oficial";
  kind: "insumo";
  unitPrice: number | null;
  priceReference: string | null;
  uf: string | null;
  desonerado: boolean | null;
}

/**
 * `code` vem antes de `description` em searchableAttributes porque quem digita
 * "103324" quer aquele codigo exato no topo, nao uma descricao que por acaso
 * contenha o numero.
 */
export const SETTINGS_COMPOSICOES: Settings = {
  searchableAttributes: ["code", "description", "group"],
  filterableAttributes: [
    "baseSlug",
    "unit",
    "group",
    "origin",
    "organizationId",
    "unitPrice",
    "uf",
    "desonerado",
    "priceReference",
  ],
  sortableAttributes: ["code", "description", "unitPrice"],
  displayedAttributes: ["*"],
  rankingRules: ["words", "typo", "proximity", "attribute", "exactness"],
  typoTolerance: {
    enabled: true,
    // Codigo de composicao e numero: tolerar typo aqui traria ruido.
    disableOnAttributes: ["code"],
    minWordSizeForTypos: { oneTypo: 5, twoTypos: 9 },
  },
  pagination: { maxTotalHits: 5000 },
  faceting: { maxValuesPerFacet: 200 },
  // Termos frequentes nas descricoes oficiais que nao ajudam a discriminar.
  stopWords: ["de", "da", "do", "das", "dos", "e", "com", "para", "em", "ou"],
  synonyms: {
    argamassa: ["massa"],
    alvenaria: ["parede"],
    concreto: ["betão", "beton"],
    "mao de obra": ["mdo"],
  },
};

export const SETTINGS_INSUMOS: Settings = {
  searchableAttributes: ["code", "description"],
  filterableAttributes: [
    "baseSlug",
    "unit",
    "category",
    "origin",
    "unitPrice",
    "uf",
    "desonerado",
    "priceReference",
  ],
  sortableAttributes: ["code", "description", "unitPrice"],
  displayedAttributes: ["*"],
  rankingRules: ["words", "typo", "proximity", "attribute", "exactness"],
  typoTolerance: {
    enabled: true,
    disableOnAttributes: ["code"],
    minWordSizeForTypos: { oneTypo: 5, twoTypos: 9 },
  },
  pagination: { maxTotalHits: 5000 },
  faceting: { maxValuesPerFacet: 200 },
  stopWords: ["de", "da", "do", "das", "dos", "e", "com", "para", "em", "ou"],
};
