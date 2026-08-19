import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";

import ExcelJS from "exceljs";

import {
  classifyInput,
  isHeaderRow,
  mapColumns,
  normalizeUnit,
  parseItemType,
  parseNumericCell,
  parseTextCell,
  type CanonicalColumn,
  type ColumnMap,
} from "./normalize";
import type { ParsedComposition, ParsedInput } from "./types";

/**
 * Leitura das planilhas oficiais em streaming.
 *
 * O arquivo analitico do SINAPI passa de 100 mil linhas; carregar a pasta de
 * trabalho inteira na memoria derruba o processo. Por isso usamos
 * `ExcelJS.stream.xlsx.WorkbookReader`, que entrega linha a linha, e todo o
 * modulo trabalha com generators — quem consome decide o que acumular.
 */

/** Cabecalho pode estar em qualquer uma das primeiras linhas de titulo. */
const MAX_LINHAS_ATE_CABECALHO = 30;

export class SinapiParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SinapiParseError";
  }
}

async function abrirPlanilha(filePath: string) {
  const info = await stat(filePath).catch(() => null);
  if (!info?.isFile()) {
    throw new SinapiParseError(`Arquivo não encontrado: ${filePath}`);
  }

  return new ExcelJS.stream.xlsx.WorkbookReader(createReadStream(filePath), {
    entries: "emit",
    sharedStrings: "cache",
    worksheets: "emit",
    styles: "ignore",
    hyperlinks: "ignore",
  });
}

function valoresDaLinha(row: ExcelJS.Row): unknown[] {
  // row.values e 1-based com um buraco no indice 0.
  const valores = row.values as unknown[];
  return Array.isArray(valores) ? valores.slice(1) : [];
}

function celula(valores: readonly unknown[], indice: number | undefined): unknown {
  if (!indice) return null;
  return valores[indice - 1] ?? null;
}

const COLUNAS_INSUMOS: CanonicalColumn[] = ["codigo", "descricao", "unidade", "preco"];

/**
 * Le o arquivo de precos de insumos (SINAPI_Preco_Ref_Insumos_*).
 * Cada linha vira um insumo com preco na publicacao lida.
 */
export async function* parseInsumos(
  filePath: string,
  limite?: number,
): AsyncGenerator<ParsedInput> {
  const workbook = await abrirPlanilha(filePath);

  let emitidos = 0;

  for await (const worksheet of workbook) {
    let colunas: ColumnMap | null = null;
    let linhasLidas = 0;

    for await (const row of worksheet) {
      const valores = valoresDaLinha(row);
      linhasLidas += 1;

      if (!colunas) {
        if (linhasLidas > MAX_LINHAS_ATE_CABECALHO) break;
        if (!isHeaderRow(valores, COLUNAS_INSUMOS)) continue;
        colunas = mapColumns(valores, COLUNAS_INSUMOS);
        continue;
      }

      const code = parseTextCell(celula(valores, colunas.codigo));
      const description = parseTextCell(celula(valores, colunas.descricao));
      if (!code || !description) continue;

      const unit = normalizeUnit(celula(valores, colunas.unidade));
      const { category, laborRegime } = classifyInput(description, unit);

      yield {
        code,
        description,
        unit: unit || "UN",
        category,
        laborRegime,
        price: parseNumericCell(celula(valores, colunas.preco)),
      };

      emitidos += 1;
      if (limite && emitidos >= limite) return;
    }

    if (colunas) return;
  }

  throw new SinapiParseError(
    "Cabeçalho de insumos não encontrado. Confirme se o arquivo é o SINAPI de preços de insumos.",
  );
}

const COLUNAS_COMPOSICOES: CanonicalColumn[] = [
  "codigoComposicao",
  "descricaoComposicao",
  "unidadeComposicao",
  "tipoItem",
  "codigoItem",
  "descricaoItem",
  "unidadeItem",
  "coeficiente",
  "precoUnitario",
  "grupo",
  "custoTotal",
];

/**
 * Le o arquivo analitico de composicoes.
 *
 * O layout repete o codigo da composicao em cada linha de componente. Este
 * generator agrupa: acumula os componentes e so emite a composicao quando o
 * codigo muda, mantendo o consumo de memoria proporcional a UMA composicao,
 * nao ao arquivo inteiro.
 */
export async function* parseComposicoes(
  filePath: string,
  limite?: number,
): AsyncGenerator<ParsedComposition> {
  const workbook = await abrirPlanilha(filePath);

  let emitidas = 0;

  for await (const worksheet of workbook) {
    let colunas: ColumnMap | null = null;
    let linhasLidas = 0;
    let atual: ParsedComposition | null = null;

    for await (const row of worksheet) {
      const valores = valoresDaLinha(row);
      linhasLidas += 1;

      if (!colunas) {
        if (linhasLidas > MAX_LINHAS_ATE_CABECALHO) break;
        if (!isHeaderRow(valores, COLUNAS_COMPOSICOES, 5)) continue;
        colunas = mapColumns(valores, COLUNAS_COMPOSICOES);
        continue;
      }

      const codigoComposicao = parseTextCell(celula(valores, colunas.codigoComposicao));
      if (!codigoComposicao) continue;

      if (!atual || atual.code !== codigoComposicao) {
        if (atual) {
          yield atual;
          emitidas += 1;
          if (limite && emitidas >= limite) return;
        }

        atual = {
          code: codigoComposicao,
          description: parseTextCell(celula(valores, colunas.descricaoComposicao)),
          unit: normalizeUnit(celula(valores, colunas.unidadeComposicao)) || "UN",
          group: parseTextCell(celula(valores, colunas.grupo)) || null,
          totalCost: parseNumericCell(celula(valores, colunas.custoTotal)),
          components: [],
        };
      }

      const tipo = parseItemType(celula(valores, colunas.tipoItem));
      const codigoItem = parseTextCell(celula(valores, colunas.codigoItem));
      const coeficiente = parseNumericCell(celula(valores, colunas.coeficiente));

      // Linhas de subtotal repetem o codigo da composicao sem item; ignoramos.
      if (!tipo || !codigoItem || coeficiente === null) continue;

      atual.components.push({
        type: tipo,
        code: codigoItem,
        description: parseTextCell(celula(valores, colunas.descricaoItem)),
        unit: normalizeUnit(celula(valores, colunas.unidadeItem)) || "UN",
        coefficient: coeficiente,
        unitPrice: parseNumericCell(celula(valores, colunas.precoUnitario)),
      });
    }

    if (colunas) {
      if (atual) yield atual;
      return;
    }
  }

  throw new SinapiParseError(
    "Cabeçalho de composições não encontrado. Confirme se o arquivo é o SINAPI analítico de composições.",
  );
}
