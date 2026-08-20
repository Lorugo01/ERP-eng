export { getSearchClient, searchDisponivel } from "./client";
export {
  INDEX_COMPOSICOES,
  INDEX_INSUMOS,
  type DocumentoComposicao,
  type DocumentoInsumo,
} from "./indexes";
export { garantirIndices, reindexarTudo, type ReindexResult } from "./indexer";
export type {
  BuscaCatalogoParams,
  BuscaCatalogoResposta,
  ResultadoCatalogo,
  TipoCatalogo,
} from "./dto";
export { buscarCatalogo } from "./search";
export {
  escapeFilterValue,
  parseQuery,
  stringifyQuery,
  tokenize,
  tokensToFilters,
  type Operator,
  type ParsedQuery,
  type QueryToken,
  type TokenKey,
} from "./query-parser";
