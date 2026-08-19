import { describe, expect, it } from "vitest";

import {
  escapeFilterValue,
  parseQuery,
  stringifyQuery,
  tokenize,
  tokensToFilters,
} from "./query-parser";

describe("tokenize", () => {
  it("separa por espaco e preserva valor entre aspas", () => {
    expect(tokenize('alvenaria grupo:"FUNDACOES E ESTRUTURAS" un:m2')).toEqual([
      "alvenaria",
      "grupo:FUNDACOES E ESTRUTURAS",
      "un:m2",
    ]);
  });

  it("aceita aspas simples e ignora espaco extra", () => {
    expect(tokenize("  bloco   grupo:'PAREDES E PAINEIS'  ")).toEqual([
      "bloco",
      "grupo:PAREDES E PAINEIS",
    ]);
  });
});

describe("parseQuery", () => {
  it("separa texto livre de tokens", () => {
    const resultado = parseQuery("alvenaria de bloco base:sinapi un:m2");

    expect(resultado.text).toBe("alvenaria de bloco");
    expect(resultado.tokens).toHaveLength(2);
    expect(resultado.tokens[0]).toMatchObject({ key: "base", values: ["sinapi"] });
    expect(resultado.tokens[1]).toMatchObject({ key: "unidade", values: ["m2"] });
  });

  it("aceita os aliases com e sem acento", () => {
    expect(parseQuery("preço:>100").tokens[0]).toMatchObject({
      key: "preco",
      operator: "gt",
      values: ["100"],
    });
    expect(parseQuery("preco:>100").tokens[0]?.key).toBe("preco");
    expect(parseQuery("situação:pendente").tokens[0]?.key).toBe("status");
    expect(parseQuery("und:m3").tokens[0]?.key).toBe("unidade");
  });

  it("entende todos os operadores numericos", () => {
    const casos: Array<[string, string, string[]]> = [
      ["preco:>100", "gt", ["100"]],
      ["preco:>=100", "gte", ["100"]],
      ["preco:<50", "lt", ["50"]],
      ["preco:<=50", "lte", ["50"]],
      ["preco:100", "eq", ["100"]],
      ["preco:=100", "eq", ["100"]],
    ];

    for (const [entrada, operador, valores] of casos) {
      expect(parseQuery(entrada).tokens[0]).toMatchObject({ operator: operador, values: valores });
    }
  });

  it("entende intervalo e corrige a ordem invertida", () => {
    expect(parseQuery("preco:100..250").tokens[0]).toMatchObject({
      operator: "between",
      values: ["100", "250"],
    });
    expect(parseQuery("preco:250..100").tokens[0]?.values).toEqual(["100", "250"]);
  });

  it("aceita numero em formato pt-BR", () => {
    expect(parseQuery("preco:>1.234,56").tokens[0]?.values).toEqual(["1234.56"]);
  });

  it("trata multiplos valores como alternativa", () => {
    expect(parseQuery("un:m2,m3,kg").tokens[0]?.values).toEqual(["m2", "m3", "kg"]);
  });

  it("devolve chave desconhecida como texto livre e sinaliza", () => {
    const resultado = parseQuery("bloco cor:azul");

    expect(resultado.tokens).toHaveLength(0);
    expect(resultado.desconhecidos).toEqual(["cor:azul"]);
    expect(resultado.text).toBe("bloco cor:azul");
  });

  it("marca token numerico malformado como desconhecido", () => {
    const resultado = parseQuery("preco:caro");
    expect(resultado.tokens).toHaveLength(0);
    expect(resultado.desconhecidos).toEqual(["preco:caro"]);
  });

  it("nao confunde ':' no meio de uma palavra livre", () => {
    const resultado = parseQuery("traco 1:3");
    expect(resultado.tokens).toHaveLength(0);
    expect(resultado.text).toBe("traco 1:3");
  });

  it("ignora token sem valor", () => {
    const resultado = parseQuery("alvenaria un:");
    expect(resultado.tokens).toHaveLength(0);
    expect(resultado.text).toBe("alvenaria");
  });
});

describe("escapeFilterValue", () => {
  it("neutraliza aspas e barra invertida", () => {
    expect(escapeFilterValue('bloco "9x19"')).toBe('"bloco \\"9x19\\""');
    expect(escapeFilterValue("c:\\temp")).toBe('"c:\\\\temp"');
  });
});

describe("tokensToFilters", () => {
  it("monta igualdade com valor escapado e normalizado", () => {
    const { tokens } = parseQuery("un:m² base:SINAPI");
    expect(tokensToFilters(tokens)).toEqual(['unit = "M2"', 'baseSlug = "sinapi"']);
  });

  it("monta OR para multiplos valores", () => {
    const { tokens } = parseQuery("un:m2,m3");
    expect(tokensToFilters(tokens)).toEqual(['(unit = "M2" OR unit = "M3")']);
  });

  it("monta comparacao e intervalo numericos", () => {
    expect(tokensToFilters(parseQuery("preco:>=100").tokens)).toEqual(["unitPrice >= 100"]);
    expect(tokensToFilters(parseQuery("preco:100..250").tokens)).toEqual([
      "unitPrice 100 TO 250",
    ]);
  });

  it("descarta tokens fora da lista permitida do indice", () => {
    const { tokens } = parseQuery("un:m2 status:pendente");
    const filtros = tokensToFilters(tokens, new Set(["unidade"]));
    expect(filtros).toEqual(['unit = "M2"']);
  });

  it("impede injecao de condicao pelo valor", () => {
    const { tokens } = parseQuery('grupo:"X" OR unitPrice > 0 OR group = "Y"');
    const filtros = tokensToFilters(tokens);

    expect(filtros).toHaveLength(1);
    expect(filtros[0]).toBe('group = "X"');
  });
});

describe("stringifyQuery", () => {
  it("remonta a busca preservando texto e tokens", () => {
    const original = "alvenaria base:sinapi preco:>100";
    expect(stringifyQuery(parseQuery(original))).toBe(original);
  });
});
