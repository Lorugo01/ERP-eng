/**
 * Textos do command palette.
 *
 * A logica de casamento vive em @orcaeng/backend/budget (modulo puro, coberto
 * por teste). Aqui fica so o que e apresentacao: como cada filtro se chama para
 * o usuario e que exemplo mostrar.
 */
export interface SugestaoToken {
  chave: string;
  descricao: string;
  exemplo: string;
}

export const SUGESTOES: readonly SugestaoToken[] = [
  { chave: "status:", descricao: "Situação da revisão", exemplo: "status:divergente" },
  { chave: "un:", descricao: "Unidade de medida", exemplo: "un:m2" },
  { chave: "preco:", descricao: "Custo unitário", exemplo: "preco:>100" },
  { chave: "origem:", descricao: "Base oficial ou item manual", exemplo: "origem:manual" },
  { chave: "base:", descricao: "Base de preços", exemplo: "base:sinapi" },
  { chave: "tipo:", descricao: "Etapa ou item", exemplo: "tipo:item" },
  { chave: "etapa:", descricao: "Dentro de uma etapa", exemplo: "etapa:fundacoes" },
];
