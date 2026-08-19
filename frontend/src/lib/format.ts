/**
 * Formatacao pt-BR.
 *
 * Os formatadores do Intl sao criados uma vez e reaproveitados: instanciar
 * `Intl.NumberFormat` dentro de uma celula de tabela custa caro quando ha
 * milhares de linhas virtualizadas.
 */
const MOEDA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const MOEDA_COMPACTA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

const QUANTIDADE = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

const PERCENTUAL = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

const DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

/**
 * Os valores chegam do servidor como string decimal para nao perder precisao.
 * A conversao para Number acontece apenas aqui, na hora de exibir.
 */
export function formatarMoeda(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  const numero = Number(valor);
  return Number.isFinite(numero) ? MOEDA.format(numero) : "—";
}

export function formatarMoedaCompacta(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  const numero = Number(valor);
  return Number.isFinite(numero) ? MOEDA_COMPACTA.format(numero) : "—";
}

export function formatarQuantidade(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  const numero = Number(valor);
  return Number.isFinite(numero) ? QUANTIDADE.format(numero) : "—";
}

export function formatarPercentual(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  const numero = Number(valor);
  return Number.isFinite(numero) ? `${PERCENTUAL.format(numero)}%` : "—";
}

export function formatarData(valor: string | Date | null | undefined): string {
  if (!valor) return "—";
  const data = typeof valor === "string" ? new Date(valor) : valor;
  return Number.isNaN(data.getTime()) ? "—" : DATA.format(data);
}

/**
 * Converte o que o usuario digitou ("1.234,56") em string decimal canonica
 * ("1234.56"), aceita pelo motor de calculo e pelo Prisma.
 */
export function parseNumeroDigitado(entrada: string): string | null {
  const limpo = entrada.trim().replace(/\s|R\$/g, "");
  if (limpo === "") return null;

  const ultimaVirgula = limpo.lastIndexOf(",");
  const ultimoPonto = limpo.lastIndexOf(".");

  let normalizado = limpo;
  if (ultimaVirgula !== -1) {
    normalizado =
      ultimaVirgula > ultimoPonto
        ? limpo.replace(/\./g, "").replace(",", ".")
        : limpo.replace(/,/g, "");
  }

  return /^-?\d*\.?\d*$/.test(normalizado) && normalizado !== "" && normalizado !== "-"
    ? normalizado
    : null;
}
