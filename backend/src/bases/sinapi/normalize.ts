import { toDecimal } from "../../calc/decimal";
import type { InputCategoryName, LaborRegimeName } from "../../calc/types";

/**
 * Normalizacao das planilhas oficiais.
 *
 * As publicacoes da Caixa mudam de layout entre meses e entre UFs: cabecalho
 * com acento diferente, coluna renomeada, linha de titulo antes do cabecalho.
 * Em vez de fixar indices de coluna, tudo aqui trabalha com o cabecalho
 * normalizado e uma tabela de sinonimos.
 */

/** Remove acento, pontuacao e espaco duplicado; deixa em caixa alta. */
export function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .toUpperCase();
}

export type CanonicalColumn =
  | "grupo"
  | "codigoComposicao"
  | "descricaoComposicao"
  | "unidadeComposicao"
  | "custoTotal"
  | "tipoItem"
  | "codigoItem"
  | "descricaoItem"
  | "unidadeItem"
  | "coeficiente"
  | "precoUnitario"
  | "codigo"
  | "descricao"
  | "unidade"
  | "preco";

/**
 * Sinonimos aceitos por coluna. A ordem importa: o primeiro alias encontrado
 * no cabecalho vence, entao aliases mais especificos vem antes.
 */
export const COLUMN_ALIASES: Record<CanonicalColumn, string[]> = {
  grupo: ["GRUPO", "CLASSE", "GRUPO SERVICO"],
  codigoComposicao: [
    "CODIGO DA COMPOSICAO",
    "CODIGO COMPOSICAO",
    "COD COMPOSICAO",
    "CODIGO DA COMPOSICAO PRINCIPAL",
  ],
  descricaoComposicao: [
    "DESCRICAO DA COMPOSICAO",
    "DESCRICAO COMPOSICAO",
    "DESCRICAO DA COMPOSICAO PRINCIPAL",
  ],
  unidadeComposicao: ["UNIDADE DA COMPOSICAO", "UNIDADE COMPOSICAO"],
  custoTotal: ["CUSTO TOTAL", "CUSTO TOTAL DA COMPOSICAO", "CUSTO UNITARIO"],
  tipoItem: ["TIPO ITEM", "TIPO DO ITEM", "TIPO"],
  codigoItem: ["CODIGO DO ITEM", "CODIGO ITEM", "COD ITEM"],
  descricaoItem: ["DESCRICAO DO ITEM", "DESCRICAO ITEM"],
  unidadeItem: ["UNIDADE DO ITEM", "UNIDADE ITEM"],
  coeficiente: ["COEFICIENTE", "CONSUMO", "QUANTIDADE"],
  precoUnitario: [
    "PRECO UNITARIO",
    "PRECO UNITARIO DO ITEM",
    "VALOR UNITARIO",
    "CUSTO UNITARIO DO ITEM",
  ],
  codigo: ["CODIGO", "CODIGO DO INSUMO", "COD INSUMO"],
  descricao: ["DESCRICAO", "DESCRICAO DO INSUMO", "DESCRICAO DO ITEM"],
  unidade: ["UNIDADE", "UNIDADE DE MEDIDA", "UN"],
  preco: [
    "PRECO MEDIANO",
    "PRECO MEDIANO R",
    "PRECO MEDIANO DO INSUMO",
    "PRECO",
    "PRECO UNITARIO",
    "VALOR",
  ],
};

export type ColumnMap = Partial<Record<CanonicalColumn, number>>;

/**
 * Casa o cabecalho lido com as colunas canonicas.
 * Devolve o indice (base 1, como o exceljs entrega) de cada coluna achada.
 */
export function mapColumns(
  headerCells: readonly unknown[],
  wanted: readonly CanonicalColumn[],
): ColumnMap {
  const normalized = headerCells.map(normalizeHeader);
  const map: ColumnMap = {};

  for (const column of wanted) {
    for (const alias of COLUMN_ALIASES[column]) {
      const index = normalized.indexOf(alias);
      if (index !== -1) {
        map[column] = index + 1;
        break;
      }
    }
  }

  return map;
}

/**
 * Quantas colunas obrigatorias uma linha precisa conter para ser considerada
 * o cabecalho. Usar contagem em vez de "linha 5 e o cabecalho" e o que
 * sobrevive a mudanca de layout entre publicacoes.
 */
export function isHeaderRow(
  cells: readonly unknown[],
  required: readonly CanonicalColumn[],
  minimo = 3,
): boolean {
  const map = mapColumns(cells, required);
  return Object.keys(map).length >= Math.min(minimo, required.length);
}

/**
 * Le uma celula numerica das planilhas oficiais.
 *
 * Os arquivos misturam numero nativo do Excel com texto "1.234,56", e usam
 * "-" ou vazio para ausencia. Retorna null quando nao ha valor, para o
 * chamador decidir se isso e erro ou apenas uma linha de subtotal.
 */
export function parseNumericCell(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : null;
  }

  // Celula com formula: o exceljs entrega { formula, result }.
  if (typeof value === "object" && value !== null && "result" in value) {
    return parseNumericCell((value as { result: unknown }).result);
  }

  const raw = String(value).trim();
  if (raw === "" || raw === "-" || raw === "--") return null;

  try {
    return toDecimal(raw).toString();
  } catch {
    return null;
  }
}

export function parseTextCell(value: unknown): string {
  if (value === null || value === undefined) return "";

  if (typeof value === "object" && value !== null) {
    // Texto rico do Excel vem como { richText: [{ text }] }.
    if ("richText" in value) {
      const partes = (value as { richText: Array<{ text: string }> }).richText;
      return partes.map((parte) => parte.text).join("").trim();
    }
    if ("result" in value) return parseTextCell((value as { result: unknown }).result);
    if ("text" in value) return String((value as { text: unknown }).text).trim();
  }

  return String(value).replace(/\s+/g, " ").trim();
}

/** Unidades sao publicadas com grafias variadas ("M2", "m²", "M²"). */
export function normalizeUnit(value: unknown): string {
  const texto = parseTextCell(value)
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .toUpperCase();

  return texto.replace(/\s+/g, "");
}

/**
 * Unidades de custo horario de equipamento no SINAPI/SICRO:
 * CHP = custo horario produtivo, CHI = improdutivo.
 */
const UNIDADES_EQUIPAMENTO = new Set(["CHP", "CHI", "CHD", "H/EQUIP"]);

const PALAVRAS_MAO_DE_OBRA = [
  "AJUDANTE",
  "ARMADOR",
  "AUXILIAR",
  "CARPINTEIRO",
  "ELETRICISTA",
  "ENCANADOR",
  "ENCARREGADO",
  "ENGENHEIRO",
  "GESSEIRO",
  "IMPERMEABILIZADOR",
  "MARCENEIRO",
  "MESTRE DE OBRAS",
  "MONTADOR",
  "OPERADOR",
  "PEDREIRO",
  "PINTOR",
  "SERVENTE",
  "SOLDADOR",
  "TECNICO",
  "TOPOGRAFO",
  "VIDRACEIRO",
];

const PALAVRAS_EQUIPAMENTO = [
  "BETONEIRA",
  "CAMINHAO",
  "COMPACTADOR",
  "ESCAVADEIRA",
  "GUINDASTE",
  "MOTONIVELADORA",
  "PA CARREGADEIRA",
  "RETROESCAVADEIRA",
  "ROLO COMPACTADOR",
  "TRATOR",
  "VIBRADOR",
];

/**
 * Classifica o insumo em material / mao de obra / equipamento.
 *
 * O arquivo de insumos do SINAPI nao traz essa categoria, mas o motor de
 * calculo precisa dela para saber sobre o que incidem os encargos sociais.
 * A heuristica combina unidade e palavras da descricao; casos duvidosos caem
 * em MATERIAL, que e o comportamento seguro (nao infla o custo com encargo).
 */
export function classifyInput(
  descricao: string,
  unidade: string,
): { category: InputCategoryName; laborRegime: LaborRegimeName | null } {
  const texto = normalizeHeader(descricao);
  const un = normalizeUnit(unidade);

  if (UNIDADES_EQUIPAMENTO.has(un)) {
    return { category: "EQUIPAMENTO", laborRegime: null };
  }

  if (PALAVRAS_EQUIPAMENTO.some((palavra) => texto.includes(palavra))) {
    return { category: "EQUIPAMENTO", laborRegime: null };
  }

  if (un === "H" && PALAVRAS_MAO_DE_OBRA.some((palavra) => texto.includes(palavra))) {
    // "COM ENCARGOS COMPLEMENTARES" indica que o preco publicado ja embute
    // parte dos encargos; ainda assim o regime e horista.
    return { category: "MAO_DE_OBRA", laborRegime: "HORISTA" };
  }

  if (un === "MES" && PALAVRAS_MAO_DE_OBRA.some((palavra) => texto.includes(palavra))) {
    return { category: "MAO_DE_OBRA", laborRegime: "MENSALISTA" };
  }

  if (un === "H") return { category: "EQUIPAMENTO", laborRegime: null };

  return { category: "MATERIAL", laborRegime: null };
}

/** "INSUMO" / "COMPOSICAO" na coluna TIPO ITEM do arquivo analitico. */
export function parseItemType(value: unknown): "INSUMO" | "COMPOSICAO" | null {
  const texto = normalizeHeader(value);
  if (texto.startsWith("INSUMO")) return "INSUMO";
  if (texto.startsWith("COMPOSICAO")) return "COMPOSICAO";
  return null;
}

/** Aceita "2026-07", "07/2026" e "072026". */
export function parseReference(value: string): { year: number; month: number } {
  const limpo = value.trim();

  const iso = /^(\d{4})-(\d{1,2})$/.exec(limpo);
  if (iso) return validateReference(Number(iso[1]), Number(iso[2]));

  const barra = /^(\d{1,2})\/(\d{4})$/.exec(limpo);
  if (barra) return validateReference(Number(barra[2]), Number(barra[1]));

  const compacto = /^(\d{2})(\d{4})$/.exec(limpo);
  if (compacto) return validateReference(Number(compacto[2]), Number(compacto[1]));

  throw new Error(`Referência inválida: "${value}". Use AAAA-MM (ex.: 2026-07).`);
}

function validateReference(year: number, month: number) {
  if (month < 1 || month > 12) {
    throw new Error(`Mês inválido na referência: ${month}.`);
  }
  if (year < 2000 || year > 2100) {
    throw new Error(`Ano inválido na referência: ${year}.`);
  }
  return { year, month };
}

const UFS = new Set([
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS",
  "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC",
  "SE", "SP", "TO",
]);

export function parseUf(value: string): string {
  const uf = value.trim().toUpperCase();
  if (!UFS.has(uf)) throw new Error(`UF inválida: "${value}".`);
  return uf;
}
