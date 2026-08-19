import {
  parseQuery,
  type ParsedQuery,
  type QueryToken,
  type TokenKey,
} from "../search/query-parser";
import type { BudgetNodeDTO } from "./types";

/**
 * Aplicacao dos tokens do command palette sobre a arvore do orcamento.
 *
 * O mesmo parser que monta os filtros do Meilisearch alimenta este modulo — uma
 * gramatica so para o usuario aprender. A diferenca e que o resultado aqui e um
 * predicado JavaScript, nao uma expressao de filtro: o orcamento inteiro cabe
 * na memoria do navegador, entao filtrar no cliente e instantaneo enquanto ir
 * ao servidor a cada tecla nao seria.
 *
 * Modulo puro, sem I/O — roda igual nos dois lados.
 */

/** Tokens que fazem sentido dentro de um orcamento. */
export const CHAVES_ORCAMENTO: ReadonlySet<TokenKey> = new Set<TokenKey>([
  "unidade",
  "preco",
  "status",
  "origem",
  "base",
  "etapa",
  "tipo",
]);

export interface FiltroOrcamento {
  consulta: ParsedQuery;
  /** Tokens digitados que nao se aplicam a um orcamento. */
  ignorados: string[];
  ativo: boolean;
  predicado?: (no: BudgetNodeDTO) => boolean;
}

const SEM_FILTRO: FiltroOrcamento = {
  consulta: { text: "", tokens: [], desconhecidos: [] },
  ignorados: [],
  ativo: false,
};

/** Remove acentos e caixa para o texto livre casar como o usuario espera. */
export function normalizarTexto(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function construirFiltro(
  entrada: string,
  nos: readonly BudgetNodeDTO[],
): FiltroOrcamento {
  const bruto = entrada.trim();
  if (!bruto) return SEM_FILTRO;

  const consulta = parseQuery(bruto);

  const aplicaveis = consulta.tokens.filter((token) =>
    CHAVES_ORCAMENTO.has(token.key),
  );
  const ignorados = consulta.tokens
    .filter((token) => !CHAVES_ORCAMENTO.has(token.key))
    .map((token) => token.raw);

  const termos = normalizarTexto(consulta.text).split(/\s+/).filter(Boolean);

  if (aplicaveis.length === 0 && termos.length === 0) {
    return { consulta, ignorados, ativo: false };
  }

  const etapas = aplicaveis.some((token) => token.key === "etapa")
    ? nomesDeEtapa(nos)
    : null;

  return {
    consulta,
    ignorados,
    ativo: true,
    predicado: (no) =>
      casaTexto(no, termos) && aplicaveis.every((token) => casaToken(no, token, etapas)),
  };
}

/**
 * Nome das etapas acima de cada no, concatenado e normalizado.
 *
 * Permite `etapa:fundacoes` trazer todos os itens da etapa, nao apenas a linha
 * da etapa. Os nos chegam ordenados por `path`, entao o pai sempre ja foi
 * visitado quando o filho aparece.
 */
function nomesDeEtapa(nos: readonly BudgetNodeDTO[]): Map<string, string> {
  const caminhos = new Map<string, string>();

  for (const no of nos) {
    const doPai = no.parentId ? (caminhos.get(no.parentId) ?? "") : "";
    caminhos.set(
      no.id,
      no.kind === "GROUP" ? `${doPai} ${normalizarTexto(no.description)}`.trim() : doPai,
    );
  }

  return caminhos;
}

/** Todos os termos precisam aparecer (AND), em codigo ou descricao. */
function casaTexto(no: BudgetNodeDTO, termos: readonly string[]): boolean {
  if (termos.length === 0) return true;

  const alvo = normalizarTexto(
    `${no.code ?? ""} ${no.compositionCode ?? ""} ${no.description}`,
  );

  return termos.every((termo) => alvo.includes(termo));
}

function casaToken(
  no: BudgetNodeDTO,
  token: QueryToken,
  etapas: Map<string, string> | null,
): boolean {
  if (token.key === "preco") return casaNumero(no, token);

  const valores = token.values.map((valor) => normalizarTexto(valor));

  switch (token.key) {
    case "unidade":
      return valores.some(
        (valor) => normalizarTexto(no.unit ?? "") === normalizarUnidade(valor),
      );

    // Prefixo: "status:diverg" ja resolve, sem exigir a palavra inteira.
    case "status":
      return valores.some((valor) =>
        normalizarTexto(no.reviewStatus).startsWith(valor),
      );

    // Etapa e um titulo: nao tem origem nem base. Deixar o grupo passar aqui
    // encheria o resultado de cabecalho sem item correspondente.
    case "origem":
      return (
        no.kind === "ITEM" && valores.some((valor) => ORIGEM_ALIASES[valor] === no.source)
      );

    case "base":
      return (
        no.kind === "ITEM" &&
        valores.some((valor) => normalizarTexto(no.baseSlug ?? "") === valor)
      );

    case "tipo":
      return valores.some((valor) => TIPO_ALIASES[valor] === no.kind);

    case "etapa": {
      const caminho = etapas?.get(no.id) ?? "";
      return valores.some((valor) => caminho.includes(valor));
    }

    default:
      return true;
  }
}

function casaNumero(no: BudgetNodeDTO, token: QueryToken): boolean {
  // Grupo nao tem custo unitario proprio; compara-lo esconderia a etapa inteira.
  if (no.kind !== "ITEM" || no.unitCost === null) return false;

  const valor = Number(no.unitCost);
  const alvo = Number(token.values[0]);
  if (!Number.isFinite(valor) || !Number.isFinite(alvo)) return false;

  switch (token.operator) {
    case "gt":
      return valor > alvo;
    case "gte":
      return valor >= alvo;
    case "lt":
      return valor < alvo;
    case "lte":
      return valor <= alvo;
    case "between": {
      const teto = Number(token.values[1]);
      return Number.isFinite(teto) && valor >= alvo && valor <= teto;
    }
    default:
      return valor === alvo;
  }
}

/** "m²" e "M2" descrevem a mesma unidade. */
function normalizarUnidade(valor: string): string {
  return valor.replace(/²/g, "2").replace(/³/g, "3");
}

const ORIGEM_ALIASES: Record<string, BudgetNodeDTO["source"]> = {
  base: "COMPOSITION",
  oficial: "COMPOSITION",
  composicao: "COMPOSITION",
  insumo: "INPUT",
  manual: "MANUAL",
  propria: "MANUAL",
};

const TIPO_ALIASES: Record<string, BudgetNodeDTO["kind"]> = {
  etapa: "GROUP",
  grupo: "GROUP",
  item: "ITEM",
  servico: "ITEM",
};
