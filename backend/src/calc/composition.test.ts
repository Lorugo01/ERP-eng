import { describe, expect, it } from "vitest";

import {
  computeCompositionBreakdown,
  computeCompositionUnitCost,
  socialChargeFactor,
} from "./composition";
import { CalcError } from "./decimal";
import type { CalcComposition, CalcInput, SocialCharges } from "./types";

const CHARGES: SocialCharges = { horista: 114.5, mensalista: 79.4 };

function makeInputs(list: CalcInput[]): ReadonlyMap<string, CalcInput> {
  return new Map(list.map((input) => [input.id, input]));
}

function makeCompositions(
  list: CalcComposition[],
): ReadonlyMap<string, CalcComposition> {
  return new Map(list.map((composition) => [composition.id, composition]));
}

describe("socialChargeFactor", () => {
  const cases: Array<[CalcInput, string]> = [
    [{ id: "a", category: "MATERIAL", unitPrice: 10 }, "1"],
    [{ id: "b", category: "EQUIPAMENTO", unitPrice: 10 }, "1"],
    [{ id: "c", category: "MAO_DE_OBRA", laborRegime: "HORISTA", unitPrice: 10 }, "2.145"],
    [{ id: "d", category: "MAO_DE_OBRA", laborRegime: "MENSALISTA", unitPrice: 10 }, "1.794"],
  ];

  it.each(cases)("aplica o fator correto por categoria e regime", (input, expected) => {
    expect(socialChargeFactor(input, CHARGES).toString()).toBe(expected);
  });

  it("assume horista quando o regime nao foi informado", () => {
    const input: CalcInput = { id: "e", category: "MAO_DE_OBRA", unitPrice: 10 };
    expect(socialChargeFactor(input, CHARGES).toString()).toBe("2.145");
  });
});

describe("computeCompositionUnitCost", () => {
  it("soma coeficiente x preco dos insumos", () => {
    const inputs = makeInputs([
      { id: "cimento", category: "MATERIAL", unitPrice: "0.75" },
      { id: "areia", category: "MATERIAL", unitPrice: "0.10" },
    ]);
    const compositions = makeCompositions([
      {
        id: "argamassa",
        components: [
          { coefficient: "320", inputId: "cimento" },
          { coefficient: "1.05", inputId: "areia" },
        ],
      },
    ]);

    // 320 x 0,75 = 240,00 | 1,05 x 0,10 = 0,105 -> total 240,105 -> 240,11
    const cost = computeCompositionUnitCost("argamassa", { compositions, inputs });
    expect(cost.toString()).toBe("240.11");
  });

  it("aplica encargos sociais somente sobre mao de obra", () => {
    const inputs = makeInputs([
      { id: "pedreiro", category: "MAO_DE_OBRA", laborRegime: "HORISTA", unitPrice: "20" },
      { id: "tijolo", category: "MATERIAL", unitPrice: "1" },
    ]);
    const compositions = makeCompositions([
      {
        id: "alvenaria",
        components: [
          { coefficient: "1", inputId: "pedreiro" },
          { coefficient: "10", inputId: "tijolo" },
        ],
      },
    ]);

    // 20 x 2,145 = 42,90 | 10 x 1 = 10 -> 52,90
    const cost = computeCompositionUnitCost("alvenaria", {
      compositions,
      inputs,
      socialCharges: CHARGES,
    });
    expect(cost.toString()).toBe("52.9");
  });

  it("resolve subcomposicoes aninhadas em varios niveis", () => {
    const inputs = makeInputs([
      { id: "insumo", category: "MATERIAL", unitPrice: "1" },
    ]);
    const compositions = makeCompositions([
      { id: "nivel3", components: [{ coefficient: "2", inputId: "insumo" }] },
      { id: "nivel2", components: [{ coefficient: "3", compositionId: "nivel3" }] },
      { id: "nivel1", components: [{ coefficient: "4", compositionId: "nivel2" }] },
    ]);

    // 2 -> x3 = 6 -> x4 = 24
    const cost = computeCompositionUnitCost("nivel1", { compositions, inputs });
    expect(cost.toString()).toBe("24");
  });

  it("arredonda a subcomposicao por nivel, como o SINAPI analitico", () => {
    const inputs = makeInputs([
      { id: "insumo", category: "MATERIAL", unitPrice: "0.333" },
    ]);
    const compositions = makeCompositions([
      { id: "filha", components: [{ coefficient: "1", inputId: "insumo" }] },
      { id: "mae", components: [{ coefficient: "1000", compositionId: "filha" }] },
    ]);

    // Com arredondamento por nivel: 0,333 -> 0,33 -> x1000 = 330,00
    const comArredondamento = computeCompositionUnitCost("mae", { compositions, inputs });
    expect(comArredondamento.toString()).toBe("330");

    // Sem arredondamento por nivel: 0,333 x 1000 = 333,00
    const semArredondamento = computeCompositionUnitCost("mae", {
      compositions,
      inputs,
      roundSubCompositions: false,
    });
    expect(semArredondamento.toString()).toBe("333");
  });

  it("detecta ciclo direto e informa o caminho", () => {
    const compositions = makeCompositions([
      { id: "a", components: [{ coefficient: "1", compositionId: "b" }] },
      { id: "b", components: [{ coefficient: "1", compositionId: "a" }] },
    ]);

    try {
      computeCompositionUnitCost("a", { compositions, inputs: new Map() });
      expect.unreachable("deveria ter lancado CalcError");
    } catch (error) {
      expect(error).toBeInstanceOf(CalcError);
      expect((error as CalcError).code).toBe("CICLO_COMPOSICAO");
      expect((error as CalcError).details?.cycle).toEqual(["a", "b", "a"]);
    }
  });

  it("detecta ciclo indireto em cadeia longa", () => {
    const compositions = makeCompositions([
      { id: "a", components: [{ coefficient: "1", compositionId: "b" }] },
      { id: "b", components: [{ coefficient: "1", compositionId: "c" }] },
      { id: "c", components: [{ coefficient: "1", compositionId: "a" }] },
    ]);

    expect(() =>
      computeCompositionUnitCost("a", { compositions, inputs: new Map() }),
    ).toThrowError(/ciclica/i);
  });

  it("reporta insumo e composicao ausentes com codigo proprio", () => {
    const compositions = makeCompositions([
      { id: "a", components: [{ coefficient: "1", inputId: "fantasma" }] },
      { id: "b", components: [{ coefficient: "1", compositionId: "fantasma" }] },
    ]);

    expect(() => computeCompositionUnitCost("a", { compositions, inputs: new Map() })).toThrowError(
      expect.objectContaining({ code: "INSUMO_NAO_ENCONTRADO" }),
    );
    expect(() => computeCompositionUnitCost("b", { compositions, inputs: new Map() })).toThrowError(
      expect.objectContaining({ code: "COMPOSICAO_NAO_ENCONTRADA" }),
    );
    expect(() =>
      computeCompositionUnitCost("inexistente", { compositions, inputs: new Map() }),
    ).toThrowError(expect.objectContaining({ code: "COMPOSICAO_NAO_ENCONTRADA" }));
  });

  it("rejeita componente que aponta para insumo e composicao ao mesmo tempo", () => {
    const compositions = makeCompositions([
      { id: "a", components: [{ coefficient: "1", inputId: "x", compositionId: "y" }] },
      { id: "b", components: [{ coefficient: "1" }] },
    ]);

    expect(() => computeCompositionUnitCost("a", { compositions, inputs: new Map() })).toThrowError(
      expect.objectContaining({ code: "COMPONENTE_INVALIDO" }),
    );
    expect(() => computeCompositionUnitCost("b", { compositions, inputs: new Map() })).toThrowError(
      expect.objectContaining({ code: "COMPONENTE_INVALIDO" }),
    );
  });
});

describe("computeCompositionBreakdown", () => {
  it("devolve a memoria de calculo linha a linha", () => {
    const inputs = makeInputs([
      { id: "pedreiro", category: "MAO_DE_OBRA", laborRegime: "HORISTA", unitPrice: "20" },
      { id: "tijolo", category: "MATERIAL", unitPrice: "1.5" },
    ]);
    const compositions = makeCompositions([
      {
        id: "alvenaria",
        components: [
          { coefficient: "1.5", inputId: "pedreiro" },
          { coefficient: "10", inputId: "tijolo" },
        ],
      },
    ]);

    const result = computeCompositionBreakdown("alvenaria", {
      compositions,
      inputs,
      socialCharges: CHARGES,
    });

    expect(result.lines).toHaveLength(2);
    expect(result.lines[0]).toMatchObject({
      kind: "INPUT",
      refId: "pedreiro",
      unitPrice: "42.9",
      total: "64.35",
    });
    expect(result.lines[1]).toMatchObject({ refId: "tijolo", total: "15" });
    expect(result.unitCost).toBe("79.35");
  });
});
