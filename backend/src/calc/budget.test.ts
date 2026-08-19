import { describe, expect, it } from "vitest";

import { computeBudgetTotals } from "./budget";
import { CalcError } from "./decimal";
import type { CalcNode } from "./types";

/**
 * Arvore usada na maioria dos casos:
 *
 *   1 Fundacoes            (GROUP)
 *     1.1 Escavacao        (ITEM)  10 x 50,00   =    500,00
 *     1.2 Concreto         (GROUP)
 *       1.2.1 Lastro       (ITEM)   5 x 120,00  =    600,00
 *       1.2.2 Sapata       (ITEM)   2 x 1.000,00 =  2.000,00
 *   2 Alvenaria            (GROUP)
 *     2.1 Bloco            (ITEM) 100 x 35,50   =  3.550,00
 */
const TREE: CalcNode[] = [
  { id: "g1", parentId: null, kind: "GROUP", sortIndex: 0 },
  { id: "i1", parentId: "g1", kind: "ITEM", sortIndex: 0, quantity: "10", unitCost: "50" },
  { id: "g11", parentId: "g1", kind: "GROUP", sortIndex: 1 },
  { id: "i2", parentId: "g11", kind: "ITEM", sortIndex: 0, quantity: "5", unitCost: "120" },
  { id: "i3", parentId: "g11", kind: "ITEM", sortIndex: 1, quantity: "2", unitCost: "1000" },
  { id: "g2", parentId: null, kind: "GROUP", sortIndex: 1 },
  { id: "i4", parentId: "g2", kind: "ITEM", sortIndex: 0, quantity: "100", unitCost: "35.50" },
];

describe("computeBudgetTotals", () => {
  it("soma itens e propaga para os grupos ate a raiz", () => {
    const result = computeBudgetTotals(TREE, { bdiMode: "GLOBAL", bdiPercent: 0 });

    expect(result.nodes.get("i1")?.directTotal).toBe("500");
    expect(result.nodes.get("g11")?.directTotal).toBe("2600");
    expect(result.nodes.get("g1")?.directTotal).toBe("3100");
    expect(result.nodes.get("g2")?.directTotal).toBe("3550");
    expect(result.totalDirectCost).toBe("6650");
  });

  it("devolve as raizes na ordem de exibicao", () => {
    const embaralhado = [...TREE].reverse();
    const result = computeBudgetTotals(embaralhado, { bdiMode: "GLOBAL", bdiPercent: 0 });
    expect(result.rootIds).toEqual(["g1", "g2"]);
  });

  it("aplica BDI global em todos os itens", () => {
    const result = computeBudgetTotals(TREE, { bdiMode: "GLOBAL", bdiPercent: 25 });

    expect(result.nodes.get("i1")?.totalWithBdi).toBe("625");
    expect(result.totalDirectCost).toBe("6650");
    expect(result.totalWithBdi).toBe("8312.5");
  });

  it("ignora o override quando o modo e GLOBAL", () => {
    const comOverride: CalcNode[] = TREE.map((node) =>
      node.id === "i1" ? { ...node, bdiPercentOverride: "50" } : node,
    );

    const result = computeBudgetTotals(comOverride, { bdiMode: "GLOBAL", bdiPercent: 25 });
    expect(result.nodes.get("i1")?.totalWithBdi).toBe("625");
  });

  it("respeita o override no modo POR_ITEM e cai no padrao quando ausente", () => {
    const comOverride: CalcNode[] = TREE.map((node) =>
      node.id === "i1" ? { ...node, bdiPercentOverride: "50" } : node,
    );

    const result = computeBudgetTotals(comOverride, { bdiMode: "POR_ITEM", bdiPercent: 25 });

    expect(result.nodes.get("i1")?.totalWithBdi).toBe("750");
    expect(result.nodes.get("i4")?.totalWithBdi).toBe("4437.5");
  });

  it("calcula o BDI medio de um grupo com itens de percentuais diferentes", () => {
    const nodes: CalcNode[] = [
      { id: "g", parentId: null, kind: "GROUP" },
      {
        id: "a",
        parentId: "g",
        kind: "ITEM",
        quantity: "1",
        unitCost: "100",
        bdiPercentOverride: "20",
      },
      {
        id: "b",
        parentId: "g",
        kind: "ITEM",
        quantity: "1",
        unitCost: "100",
        bdiPercentOverride: "30",
      },
    ];

    const result = computeBudgetTotals(nodes, { bdiMode: "POR_ITEM", bdiPercent: 0 });

    expect(result.nodes.get("g")?.directTotal).toBe("200");
    expect(result.nodes.get("g")?.totalWithBdi).toBe("250");
    expect(result.nodes.get("g")?.appliedBdiPercent).toBe("25");
  });

  it("calcula a participacao de cada no no custo direto", () => {
    const result = computeBudgetTotals(TREE, { bdiMode: "GLOBAL", bdiPercent: 0 });

    // 3.550 / 6.650 = 53,3835%
    expect(result.nodes.get("g2")?.sharePercent).toBe("53.3835");
    expect(result.nodes.get("i1")?.sharePercent).toBe("7.5188");
  });

  it("arredonda cada item antes de somar, e a soma e estavel", () => {
    // 3 itens de 0,015 cada: HALF_UP arredonda cada um para 0,02 -> 0,06.
    const nodes: CalcNode[] = [
      { id: "g", parentId: null, kind: "GROUP" },
      { id: "a", parentId: "g", kind: "ITEM", quantity: "1", unitCost: "0.015" },
      { id: "b", parentId: "g", kind: "ITEM", quantity: "1", unitCost: "0.015" },
      { id: "c", parentId: "g", kind: "ITEM", quantity: "1", unitCost: "0.015" },
    ];

    const result = computeBudgetTotals(nodes, { bdiMode: "GLOBAL", bdiPercent: 0 });
    expect(result.totalDirectCost).toBe("0.06");
  });

  it("respeita uma politica de arredondamento diferente", () => {
    const nodes: CalcNode[] = [
      { id: "i", parentId: null, kind: "ITEM", quantity: "3", unitCost: "1.005" },
    ];

    const halfUp = computeBudgetTotals(nodes, {
      bdiMode: "GLOBAL",
      bdiPercent: 0,
      rounding: { mode: "HALF_UP", scale: 2 },
    });
    const truncado = computeBudgetTotals(nodes, {
      bdiMode: "GLOBAL",
      bdiPercent: 0,
      rounding: { mode: "DOWN", scale: 2 },
    });

    expect(halfUp.totalDirectCost).toBe("3.02");
    expect(truncado.totalDirectCost).toBe("3.01");
  });

  it("trata quantidade ou custo ausente como zero", () => {
    const nodes: CalcNode[] = [
      { id: "g", parentId: null, kind: "GROUP" },
      { id: "a", parentId: "g", kind: "ITEM", quantity: null, unitCost: "100" },
      { id: "b", parentId: "g", kind: "ITEM", quantity: "10", unitCost: null },
    ];

    const result = computeBudgetTotals(nodes, { bdiMode: "GLOBAL", bdiPercent: 10 });
    expect(result.totalDirectCost).toBe("0");
    expect(result.totalWithBdi).toBe("0");
  });

  it("rejeita quantidade negativa", () => {
    const nodes: CalcNode[] = [
      { id: "i", parentId: null, kind: "ITEM", quantity: "-1", unitCost: "10" },
    ];

    expect(() => computeBudgetTotals(nodes, { bdiMode: "GLOBAL", bdiPercent: 0 })).toThrowError(
      expect.objectContaining({ code: "VALOR_INVALIDO" }),
    );
  });

  it("rejeita no orfao", () => {
    const nodes: CalcNode[] = [
      { id: "a", parentId: "fantasma", kind: "ITEM", quantity: "1", unitCost: "1" },
    ];

    expect(() => computeBudgetTotals(nodes, { bdiMode: "GLOBAL", bdiPercent: 0 })).toThrowError(
      expect.objectContaining({ code: "NO_ORFAO" }),
    );
  });

  it("detecta ciclo na arvore em vez de estourar a pilha", () => {
    const nodes: CalcNode[] = [
      { id: "a", parentId: "b", kind: "GROUP" },
      { id: "b", parentId: "a", kind: "GROUP" },
    ];

    try {
      computeBudgetTotals(nodes, { bdiMode: "GLOBAL", bdiPercent: 0 });
      expect.unreachable("deveria ter lancado CalcError");
    } catch (error) {
      expect(error).toBeInstanceOf(CalcError);
      expect((error as CalcError).code).toBe("CICLO_ARVORE");
    }
  });

  it("aguenta uma arvore profunda sem recursao", () => {
    const nodes: CalcNode[] = [{ id: "n0", parentId: null, kind: "GROUP" }];
    for (let i = 1; i < 5000; i += 1) {
      nodes.push({ id: `n${i}`, parentId: `n${i - 1}`, kind: "GROUP" });
    }
    nodes.push({ id: "folha", parentId: "n4999", kind: "ITEM", quantity: "2", unitCost: "3" });

    const result = computeBudgetTotals(nodes, { bdiMode: "GLOBAL", bdiPercent: 0 });
    expect(result.totalDirectCost).toBe("6");
    expect(result.nodes.get("n0")?.directTotal).toBe("6");
  });

  it("devolve zero em orcamento vazio, sem dividir por zero na participacao", () => {
    const result = computeBudgetTotals([], { bdiMode: "GLOBAL", bdiPercent: 25 });
    expect(result.totalDirectCost).toBe("0");
    expect(result.totalWithBdi).toBe("0");
    expect(result.rootIds).toEqual([]);
  });
});
