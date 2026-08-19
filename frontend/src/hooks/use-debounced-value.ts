"use client";

import { useEffect, useState } from "react";

/**
 * Atrasa a propagacao de um valor que muda a cada tecla.
 *
 * Usado na busca do catalogo: sem isso, digitar "alvenaria" dispararia nove
 * requisicoes, e as respostas poderiam chegar fora de ordem.
 */
export function useDebouncedValue<T>(valor: T, atrasoMs = 250): T {
  const [atrasado, setAtrasado] = useState(valor);

  useEffect(() => {
    const temporizador = setTimeout(() => setAtrasado(valor), atrasoMs);
    return () => clearTimeout(temporizador);
  }, [valor, atrasoMs]);

  return atrasado;
}
