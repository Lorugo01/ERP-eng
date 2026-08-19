import { describe, expect, it } from "vitest";

import { construirFiltro } from "./filter";
import type { BudgetNodeDTO } from "./types";

function no(parcial: Partial<BudgetNodeDTO> & { id: string }): BudgetNodeDTO {
  return {
    parentId: null,
    kind: "ITEM",
    path: parcial.id,
    depth: 0,
    sortIndex: 0,
    code: null,
    description: "",
    unit: null,
    quantity: "1",
    unitCost: "0",
    bdiPercentOverride: null,
    reviewStatus: "PENDENTE",
    source: "MANUAL",
    compositionId: null,
    compositionCode: null,
    baseSlug: null,
    priceReference: null,
    ...parcial,
  };
}

/** Arvore de duas etapas, ordenada por path como vem do banco. */
const ARVORE: BudgetNodeDTO[] = [
  no({ id: "g1", kind: "GROUP", path: "001", description: "Fundações" }),
  no({
    id: "i1",
    parentId: "g1",
    path: "001.001",
    description: "Concreto usinado FCK 25",
    unit: "M3",
    unitCost: "480.50",
    reviewStatus: "APROVADO",
    source: "COMPOSITION",
    compositionCode: "94965",
    baseSlug: "sinapi",
  }),
  no({
    id: "i2",
    parentId: "g1",
    path: "001.002",
    description: "Escavação manual",
    unit: "M3",
    unitCost: "62.00",
    reviewStatus: "DIVERGENTE",
  }),
  no({ id: "g2", kind: "GROUP", path: "002", description: "Alvenaria" }),
  no({
    id: "i3",
    parentId: "g2",
    path: "002.001",
    description: "Alvenaria de bloco cerâmico",
    unit: "M2",
    unitCost: "98.75",
    source: "COMPOSITION",
    baseSlug: "sinapi",
  }),
];

function idsQueCasam(consulta: string): string[] {
  const filtro = construirFiltro(consulta, ARVORE);
  if (!filtro.predicado) return ARVORE.map((item) => item.id);
  return ARVORE.filter(filtro.predicado).map((item) => item.id);
}

describe("construirFiltro", () => {
  it("fica inativo com entrada vazia", () => {
    expect(construirFiltro("", ARVORE).ativo).toBe(false);
    expect(construirFiltro("   ", ARVORE).ativo).toBe(false);
  });

  it("casa texto livre ignorando acento e caixa", () => {
    expect(idsQueCasam("ESCAVACAO")).toEqual(["i2"]);
    expect(idsQueCasam("cerâmico")).toEqual(["i3"]);
  });

  it("exige todos os termos do texto livre", () => {
    expect(idsQueCasam("alvenaria bloco")).toEqual(["i3"]);
    expect(idsQueCasam("alvenaria concreto")).toEqual([]);
  });

  it("busca pelo código da composição", () => {
    expect(idsQueCasam("94965")).toEqual(["i1"]);
  });

  it("filtra por unidade tratando m² como M2", () => {
    expect(idsQueCasam("un:m3")).toEqual(["i1", "i2"]);
    expect(idsQueCasam("un:m²")).toEqual(["i3"]);
  });

  it("aceita vários valores no mesmo token como OU", () => {
    expect(idsQueCasam("un:m2,m3")).toEqual(["i1", "i2", "i3"]);
  });

  it("combina tokens diferentes como E", () => {
    expect(idsQueCasam("un:m3 status:aprovado")).toEqual(["i1"]);
  });

  it("aceita status por prefixo", () => {
    expect(idsQueCasam("status:diverg")).toEqual(["i2"]);
  });

  it("compara custo unitário com operadores", () => {
    expect(idsQueCasam("preco:>100")).toEqual(["i1"]);
    expect(idsQueCasam("preco:<100")).toEqual(["i2", "i3"]);
    expect(idsQueCasam("preco:60..100")).toEqual(["i2", "i3"]);
  });

  it("não deixa grupo passar em comparação de preço", () => {
    expect(idsQueCasam("preco:>0")).not.toContain("g1");
  });

  it("distingue item de base e item manual", () => {
    expect(idsQueCasam("origem:manual")).toEqual(["i2"]);
    expect(idsQueCasam("origem:oficial")).toEqual(["i1", "i3"]);
  });

  it("filtra por tipo de nó", () => {
    expect(idsQueCasam("tipo:etapa")).toEqual(["g1", "g2"]);
  });

  it("traz os itens de dentro da etapa, não só a linha da etapa", () => {
    expect(idsQueCasam("etapa:fundacoes")).toEqual(["g1", "i1", "i2"]);
  });

  it("reporta token que não se aplica a um orçamento", () => {
    const filtro = construirFiltro("concreto grupo:qualquer", ARVORE);

    expect(filtro.ignorados).toEqual(["grupo:qualquer"]);
    expect(filtro.ativo).toBe(true);
  });

  it("trata chave desconhecida como texto livre", () => {
    const filtro = construirFiltro("xpto:1", ARVORE);

    expect(filtro.consulta.desconhecidos).toEqual(["xpto:1"]);
    expect(ARVORE.filter(filtro.predicado!)).toEqual([]);
  });
});
