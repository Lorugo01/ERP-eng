/**
 * Parser da busca combinada ("command palette").
 *
 * A ideia do produto: uma unica caixa de texto onde o orcamentista escreve
 * como pensa — `alvenaria bloco un:m2 preço:>80 base:sinapi` — em vez de
 * preencher seis dropdowns. Este modulo transforma essa string em algo que o
 * Meilisearch entende, sem nunca concatenar valor do usuario direto no filtro.
 *
 * Modulo puro: sem I/O, testavel isoladamente.
 */

export type TokenKey =
  | "base"
  | "unidade"
  | "grupo"
  | "preco"
  | "tipo"
  | "origem"
  | "status"
  | "etapa";

/** Aliases digitaveis, com e sem acento. */
const KEY_ALIASES: Record<string, TokenKey> = {
  base: "base",
  fonte: "base",
  un: "unidade",
  und: "unidade",
  unidade: "unidade",
  grupo: "grupo",
  classe: "grupo",
  preco: "preco",
  "preço": "preco",
  valor: "preco",
  custo: "preco",
  tipo: "tipo",
  origem: "origem",
  status: "status",
  situacao: "status",
  "situação": "status",
  etapa: "etapa",
};

export type Operator = "eq" | "gt" | "gte" | "lt" | "lte" | "between";

export interface QueryToken {
  key: TokenKey;
  operator: Operator;
  /** Para "between" ha dois valores; para os demais, um ou mais (OR). */
  values: string[];
  /** Trecho original, para a UI conseguir destacar/remover o token. */
  raw: string;
}

export interface ParsedQuery {
  /** O que sobrou para busca textual. */
  text: string;
  tokens: QueryToken[];
  /** Trechos com sintaxe de token mas chave desconhecida. */
  desconhecidos: string[];
}

/** Chaves cujo valor e numerico e aceita operadores de comparacao. */
const CHAVES_NUMERICAS = new Set<TokenKey>(["preco"]);

/**
 * Quebra a entrada em pedacos respeitando aspas, para que
 * `grupo:"FUNDACOES E ESTRUTURAS"` continue sendo um token so.
 */
export function tokenize(input: string): string[] {
  const pedacos: string[] = [];
  let atual = "";
  let aspas: '"' | "'" | null = null;

  for (const caractere of input) {
    if (aspas) {
      if (caractere === aspas) aspas = null;
      else atual += caractere;
      continue;
    }

    if (caractere === '"' || caractere === "'") {
      aspas = caractere;
      continue;
    }

    if (/\s/.test(caractere)) {
      if (atual) pedacos.push(atual);
      atual = "";
      continue;
    }

    atual += caractere;
  }

  if (atual) pedacos.push(atual);
  return pedacos;
}

export function parseQuery(input: string): ParsedQuery {
  const tokens: QueryToken[] = [];
  const desconhecidos: string[] = [];
  const textoLivre: string[] = [];

  for (const pedaco of tokenize(input)) {
    const separador = pedaco.indexOf(":");

    // Sem ":" ou comecando com ":" -> texto livre.
    if (separador <= 0) {
      textoLivre.push(pedaco);
      continue;
    }

    const chaveBruta = pedaco.slice(0, separador).toLowerCase();
    const valorBruto = pedaco.slice(separador + 1);
    const chave = KEY_ALIASES[chaveBruta];

    if (!chave) {
      desconhecidos.push(pedaco);
      textoLivre.push(pedaco);
      continue;
    }

    if (!valorBruto) continue;

    const token = CHAVES_NUMERICAS.has(chave)
      ? parseTokenNumerico(chave, valorBruto, pedaco)
      : parseTokenTexto(chave, valorBruto, pedaco);

    if (token) tokens.push(token);
    else desconhecidos.push(pedaco);
  }

  return { text: textoLivre.join(" ").trim(), tokens, desconhecidos };
}

function parseTokenTexto(key: TokenKey, valor: string, raw: string): QueryToken {
  return {
    key,
    operator: "eq",
    values: valor
      .split(",")
      .map((parte) => parte.trim())
      .filter(Boolean),
    raw,
  };
}

function parseTokenNumerico(
  key: TokenKey,
  valor: string,
  raw: string,
): QueryToken | null {
  const intervalo = /^(-?[\d.,]+)\.\.(-?[\d.,]+)$/.exec(valor);
  if (intervalo) {
    const de = paraNumero(intervalo[1]!);
    const ate = paraNumero(intervalo[2]!);
    if (de === null || ate === null) return null;
    return {
      key,
      operator: "between",
      values: de <= ate ? [String(de), String(ate)] : [String(ate), String(de)],
      raw,
    };
  }

  const comparacao = /^(>=|<=|>|<|=)?\s*(-?[\d.,]+)$/.exec(valor);
  if (!comparacao) return null;

  const numero = paraNumero(comparacao[2]!);
  if (numero === null) return null;

  const operadores: Record<string, Operator> = {
    ">": "gt",
    ">=": "gte",
    "<": "lt",
    "<=": "lte",
    "=": "eq",
  };

  return {
    key,
    operator: operadores[comparacao[1] ?? "="] ?? "eq",
    values: [String(numero)],
    raw,
  };
}

/** Aceita "1.234,56" e "1234.56". */
function paraNumero(valor: string): number | null {
  const limpo = valor.trim();
  const ultimaVirgula = limpo.lastIndexOf(",");
  const ultimoPonto = limpo.lastIndexOf(".");

  let normalizado = limpo;
  if (ultimaVirgula !== -1) {
    normalizado =
      ultimaVirgula > ultimoPonto
        ? limpo.replace(/\./g, "").replace(",", ".")
        : limpo.replace(/,/g, "");
  }

  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : null;
}

/**
 * Escapa um valor para uso dentro de um filtro do Meilisearch.
 *
 * Sem isso, um valor com aspas quebraria a expressao e permitiria injetar
 * condicoes — o equivalente a SQL injection no filtro de busca.
 */
export function escapeFilterValue(valor: string): string {
  return `"${valor.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** Campo indexado correspondente a cada chave de token. */
const CAMPO_POR_CHAVE: Record<TokenKey, string> = {
  base: "baseSlug",
  unidade: "unit",
  grupo: "group",
  preco: "unitPrice",
  tipo: "kind",
  origem: "origin",
  status: "reviewStatus",
  etapa: "etapa",
};

const OPERADOR_MEILI: Record<Exclude<Operator, "between" | "eq">, string> = {
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
};

/**
 * Converte os tokens em expressoes de filtro do Meilisearch.
 * Cada token vira um item da lista; a lista inteira e combinada com AND,
 * enquanto multiplos valores de um mesmo token viram OR.
 */
export function tokensToFilters(
  tokens: readonly QueryToken[],
  camposPermitidos?: ReadonlySet<TokenKey>,
): string[] {
  const filtros: string[] = [];

  for (const token of tokens) {
    if (camposPermitidos && !camposPermitidos.has(token.key)) continue;

    const campo = CAMPO_POR_CHAVE[token.key];

    if (token.operator === "between") {
      filtros.push(`${campo} ${token.values[0]} TO ${token.values[1]}`);
      continue;
    }

    if (token.operator !== "eq") {
      filtros.push(`${campo} ${OPERADOR_MEILI[token.operator]} ${token.values[0]}`);
      continue;
    }

    if (CHAVES_NUMERICAS.has(token.key)) {
      filtros.push(`${campo} = ${token.values[0]}`);
      continue;
    }

    const alternativas = token.values.map(
      (valor) => `${campo} = ${escapeFilterValue(normalizeValor(token.key, valor))}`,
    );

    if (alternativas.length === 1) filtros.push(alternativas[0]!);
    else if (alternativas.length > 1) filtros.push(`(${alternativas.join(" OR ")})`);
  }

  return filtros;
}

/** Normaliza valores que o usuario digita em caixa livre. */
function normalizeValor(key: TokenKey, valor: string): string {
  switch (key) {
    case "unidade":
      return valor.toUpperCase().replace(/²/g, "2").replace(/³/g, "3");
    case "base":
    case "tipo":
    case "origem":
      return valor.toLowerCase();
    case "status":
      return valor.toUpperCase();
    default:
      return valor;
  }
}

/** Remonta a string de busca a partir de tokens — usado nos filtros salvos. */
export function stringifyQuery(query: ParsedQuery): string {
  const partes = query.tokens.map((token) => token.raw);
  if (query.text) partes.unshift(query.text);
  return partes.join(" ").trim();
}
