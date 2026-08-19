import type { Route } from "next";

/**
 * Construtores das rotas dinamicas.
 *
 * Com `typedRoutes` ligado, o Next valida hrefs literais em tempo de
 * compilacao, mas nao consegue provar que uma template string monta um caminho
 * valido. A conversao fica isolada aqui: se um caminho mudar, o compilador
 * aponta este arquivo em vez de espalhar `as Route` pela aplicacao.
 */
export const rotaProjeto = (projetoId: string) =>
  `/projetos/${projetoId}` as Route;

export const rotaOrcamento = (orcamentoId: string) =>
  `/orcamentos/${orcamentoId}` as Route;
