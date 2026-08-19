import { describe, expect, it } from "vitest";

import {
  classifyInput,
  isHeaderRow,
  mapColumns,
  normalizeHeader,
  normalizeUnit,
  parseItemType,
  parseNumericCell,
  parseReference,
  parseTextCell,
  parseUf,
} from "./normalize";

describe("normalizeHeader", () => {
  it("remove acento, pontuacao e normaliza espaco", () => {
    expect(normalizeHeader("Descrição da Composição")).toBe("DESCRICAO DA COMPOSICAO");
    expect(normalizeHeader("  PREÇO   MEDIANO (R$) ")).toBe("PRECO MEDIANO R");
    expect(normalizeHeader(null)).toBe("");
  });
});

describe("mapColumns", () => {
  const cabecalho = [
    "GRUPO",
    "CÓDIGO DA COMPOSIÇÃO",
    "DESCRIÇÃO DA COMPOSIÇÃO",
    "UNIDADE DA COMPOSIÇÃO",
    "CUSTO TOTAL",
  ];

  it("acha as colunas independentemente de acento e posicao", () => {
    const mapa = mapColumns(cabecalho, [
      "codigoComposicao",
      "descricaoComposicao",
      "grupo",
    ]);

    expect(mapa.grupo).toBe(1);
    expect(mapa.codigoComposicao).toBe(2);
    expect(mapa.descricaoComposicao).toBe(3);
  });

  it("omite coluna ausente em vez de chutar um indice", () => {
    const mapa = mapColumns(cabecalho, ["coeficiente"]);
    expect(mapa.coeficiente).toBeUndefined();
  });

  it("reconhece o cabecalho por quantidade de colunas casadas", () => {
    expect(
      isHeaderRow(cabecalho, ["codigoComposicao", "descricaoComposicao", "grupo"]),
    ).toBe(true);

    expect(
      isHeaderRow(
        ["SINAPI - Sistema Nacional de Pesquisa de Custos", "", ""],
        ["codigoComposicao", "descricaoComposicao", "grupo"],
      ),
    ).toBe(false);
  });
});

describe("parseNumericCell", () => {
  it("aceita numero nativo, texto pt-BR e celula de formula", () => {
    expect(parseNumericCell(1234.56)).toBe("1234.56");
    expect(parseNumericCell("1.234,56")).toBe("1234.56");
    expect(parseNumericCell({ formula: "A1*B1", result: 42.5 })).toBe("42.5");
  });

  it("devolve null para vazio, traco e texto nao numerico", () => {
    expect(parseNumericCell(null)).toBeNull();
    expect(parseNumericCell("")).toBeNull();
    expect(parseNumericCell("-")).toBeNull();
    expect(parseNumericCell("SEM PREÇO")).toBeNull();
  });
});

describe("parseTextCell", () => {
  it("achata texto rico e colapsa espacos", () => {
    expect(parseTextCell({ richText: [{ text: "ARGAMASSA " }, { text: "TRACO 1:3" }] })).toBe(
      "ARGAMASSA TRACO 1:3",
    );
    expect(parseTextCell("  ALVENARIA   DE   BLOCO ")).toBe("ALVENARIA DE BLOCO");
  });
});

describe("normalizeUnit", () => {
  it("uniformiza grafias de unidade", () => {
    expect(normalizeUnit("m²")).toBe("M2");
    expect(normalizeUnit("M³")).toBe("M3");
    expect(normalizeUnit(" un ")).toBe("UN");
  });
});

describe("classifyInput", () => {
  it("identifica mao de obra horista", () => {
    expect(classifyInput("PEDREIRO COM ENCARGOS COMPLEMENTARES", "H")).toEqual({
      category: "MAO_DE_OBRA",
      laborRegime: "HORISTA",
    });
  });

  it("identifica mao de obra mensalista", () => {
    expect(classifyInput("ENGENHEIRO CIVIL DE OBRA JUNIOR", "MES")).toEqual({
      category: "MAO_DE_OBRA",
      laborRegime: "MENSALISTA",
    });
  });

  it("identifica equipamento por unidade de custo horario", () => {
    expect(classifyInput("BETONEIRA CAPACIDADE 400 L", "CHP").category).toBe("EQUIPAMENTO");
    expect(classifyInput("ESCAVADEIRA HIDRAULICA", "H").category).toBe("EQUIPAMENTO");
  });

  it("cai em material quando nao ha sinal claro", () => {
    expect(classifyInput("CIMENTO PORTLAND CP II-32", "KG")).toEqual({
      category: "MATERIAL",
      laborRegime: null,
    });
  });
});

describe("parseItemType", () => {
  it("reconhece as duas variacoes da coluna TIPO ITEM", () => {
    expect(parseItemType("INSUMO")).toBe("INSUMO");
    expect(parseItemType("Composição")).toBe("COMPOSICAO");
    expect(parseItemType("")).toBeNull();
  });
});

describe("parseReference", () => {
  it("aceita os formatos usados nos nomes de arquivo", () => {
    expect(parseReference("2026-07")).toEqual({ year: 2026, month: 7 });
    expect(parseReference("07/2026")).toEqual({ year: 2026, month: 7 });
    expect(parseReference("072026")).toEqual({ year: 2026, month: 7 });
  });

  it("rejeita mes e formato invalidos", () => {
    expect(() => parseReference("2026-13")).toThrowError(/Mês inválido/);
    expect(() => parseReference("julho de 2026")).toThrowError(/Referência inválida/);
  });
});

describe("parseUf", () => {
  it("aceita sigla valida e rejeita o resto", () => {
    expect(parseUf("sp")).toBe("SP");
    expect(() => parseUf("XX")).toThrowError(/UF inválida/);
  });
});
