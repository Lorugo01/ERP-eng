import DecimalJs from "decimal.js";

/**
 * Construtor Decimal proprio do motor de calculo.
 *
 * Usar um clone em vez de configurar o Decimal global evita que outra parte
 * do sistema (ou uma dependencia) altere a precisao por baixo do calculo de
 * orcamento. 30 digitos significativos cobrem com folga cadeias longas de
 * subcomposicoes sem acumular erro relevante antes do arredondamento final.
 */
export const D = DecimalJs.clone({
  precision: 30,
  toExpNeg: -30,
  toExpPos: 30,
});

export type Decimal = InstanceType<typeof D>;

/** Aceito como entrada em qualquer ponto do motor. */
export type Numeric = string | number | Decimal | { toString(): string };

export const ZERO = new D(0);
export const ONE = new D(1);
export const HUNDRED = new D(100);

/**
 * Converte qualquer entrada para Decimal.
 *
 * Prisma devolve Decimal proprio e a UI devolve string; ambos chegam aqui.
 * Numeros com virgula decimal (digitacao pt-BR) sao normalizados.
 */
export function toDecimal(value: Numeric | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") return ZERO;

  if (value instanceof D) return value;

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new CalcError("VALOR_INVALIDO", `Valor numerico invalido: ${value}`);
    }
    return new D(value);
  }

  const raw = String(value).trim();
  if (raw === "") return ZERO;

  const normalized = normalizeNumericString(raw);

  try {
    return new D(normalized);
  } catch {
    throw new CalcError("VALOR_INVALIDO", `Nao foi possivel interpretar "${raw}" como numero.`);
  }
}

/**
 * Normaliza "1.234,56" (pt-BR) e "1,234.56" (en-US) para o formato aceito
 * pelo decimal.js. Sem isso, um valor colado de planilha vira NaN silencioso.
 */
function normalizeNumericString(raw: string): string {
  const cleaned = raw.replace(/\s|R\$|\u00a0/g, "");

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  if (lastComma === -1) return cleaned;
  if (lastDot === -1) return cleaned.replace(",", ".");

  return lastComma > lastDot
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned.replace(/,/g, "");
}

export type RoundingModeName = "HALF_UP" | "HALF_EVEN" | "DOWN" | "UP";

export interface RoundingPolicy {
  mode: RoundingModeName;
  /** Casas decimais preservadas. Padrao brasileiro de orcamento: 2. */
  scale: number;
}

export const DEFAULT_ROUNDING: RoundingPolicy = { mode: "HALF_UP", scale: 2 };

const ROUNDING_MAP: Record<RoundingModeName, DecimalJs.Rounding> = {
  HALF_UP: DecimalJs.ROUND_HALF_UP,
  HALF_EVEN: DecimalJs.ROUND_HALF_EVEN,
  DOWN: DecimalJs.ROUND_DOWN,
  UP: DecimalJs.ROUND_UP,
};

/**
 * Unico ponto de arredondamento do motor. Nada arredonda "por acidente":
 * divergencia de centavos contra a planilha do cliente quase sempre nasce de
 * arredondamento implicito espalhado pelo codigo.
 */
export function round(value: Decimal, policy: RoundingPolicy = DEFAULT_ROUNDING): Decimal {
  if (!Number.isInteger(policy.scale) || policy.scale < 0 || policy.scale > 12) {
    throw new CalcError(
      "POLITICA_INVALIDA",
      `Escala de arredondamento invalida: ${policy.scale}. Use um inteiro entre 0 e 12.`,
    );
  }
  return value.toDecimalPlaces(policy.scale, ROUNDING_MAP[policy.mode]);
}

/** Converte percentual (25.5 = 25,5%) no fator multiplicador (1.255). */
export function percentToFactor(percent: Numeric | null | undefined): Decimal {
  return ONE.plus(toDecimal(percent).dividedBy(HUNDRED));
}

export type CalcErrorCode =
  | "VALOR_INVALIDO"
  | "POLITICA_INVALIDA"
  | "CICLO_COMPOSICAO"
  | "CICLO_ARVORE"
  | "COMPOSICAO_NAO_ENCONTRADA"
  | "INSUMO_NAO_ENCONTRADO"
  | "NO_ORFAO"
  | "COMPONENTE_INVALIDO";

/**
 * Erro de dominio do motor de calculo.
 *
 * Carrega um codigo estavel para a UI decidir a mensagem, sem depender do
 * texto e sem expor detalhes internos ao usuario final.
 */
export class CalcError extends Error {
  readonly code: CalcErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: CalcErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "CalcError";
    this.code = code;
    this.details = details;
  }
}
