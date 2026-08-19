import { describe, expect, it } from "vitest";

import { CalcError, percentToFactor, round, toDecimal } from "./decimal";

describe("toDecimal", () => {
  it("aceita numero, string e Decimal", () => {
    expect(toDecimal(12.5).toString()).toBe("12.5");
    expect(toDecimal("12.5").toString()).toBe("12.5");
    expect(toDecimal(toDecimal("12.5")).toString()).toBe("12.5");
  });

  it("trata vazio e nulo como zero", () => {
    expect(toDecimal(null).toString()).toBe("0");
    expect(toDecimal(undefined).toString()).toBe("0");
    expect(toDecimal("").toString()).toBe("0");
    expect(toDecimal("   ").toString()).toBe("0");
  });

  it("interpreta o formato pt-BR colado de planilha", () => {
    expect(toDecimal("1.234,56").toString()).toBe("1234.56");
    expect(toDecimal("R$ 1.234,56").toString()).toBe("1234.56");
    expect(toDecimal("0,75").toString()).toBe("0.75");
  });

  it("interpreta o formato en-US sem confundir com pt-BR", () => {
    expect(toDecimal("1,234.56").toString()).toBe("1234.56");
    expect(toDecimal("1234.56").toString()).toBe("1234.56");
  });

  it("nao perde precisao em valor que estouraria um float", () => {
    expect(toDecimal("0.1").plus(toDecimal("0.2")).toString()).toBe("0.3");
  });

  it("rejeita entrada nao numerica", () => {
    expect(() => toDecimal("abc")).toThrowError(CalcError);
    expect(() => toDecimal(Number.NaN)).toThrowError(CalcError);
    expect(() => toDecimal(Number.POSITIVE_INFINITY)).toThrowError(CalcError);
  });
});

describe("round", () => {
  it("aplica HALF_UP por padrao", () => {
    expect(round(toDecimal("2.345")).toString()).toBe("2.35");
    expect(round(toDecimal("2.344")).toString()).toBe("2.34");
  });

  it("difere de HALF_EVEN no caso de empate", () => {
    expect(round(toDecimal("2.345"), { mode: "HALF_UP", scale: 2 }).toString()).toBe("2.35");
    expect(round(toDecimal("2.345"), { mode: "HALF_EVEN", scale: 2 }).toString()).toBe("2.34");
  });

  it("suporta truncar e arredondar sempre para cima", () => {
    expect(round(toDecimal("2.349"), { mode: "DOWN", scale: 2 }).toString()).toBe("2.34");
    expect(round(toDecimal("2.341"), { mode: "UP", scale: 2 }).toString()).toBe("2.35");
  });

  it("rejeita escala invalida em vez de arredondar errado em silencio", () => {
    expect(() => round(toDecimal("1"), { mode: "HALF_UP", scale: -1 })).toThrowError(CalcError);
    expect(() => round(toDecimal("1"), { mode: "HALF_UP", scale: 1.5 })).toThrowError(CalcError);
  });
});

describe("percentToFactor", () => {
  it("converte percentual em fator multiplicador", () => {
    expect(percentToFactor(25).toString()).toBe("1.25");
    expect(percentToFactor("114.5").toString()).toBe("2.145");
    expect(percentToFactor(0).toString()).toBe("1");
  });
});
