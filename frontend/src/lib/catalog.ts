// Tipo importado do backend, nao redeclarado: assim uma mudanca no formato da
// resposta quebra a compilacao aqui em vez de virar campo undefined em runtime.
// `import type` some no bundle, entao nada do servidor vaza para o cliente.
import type {
  BuscaCatalogoResposta,
  ResultadoCatalogo,
} from "@orcaeng/backend/search/dto";

export type { ResultadoCatalogo };
export type RespostaCatalogo = BuscaCatalogoResposta;

export const CATALOGO_VAZIO: RespostaCatalogo = {
  resultados: [],
  total: 0,
  pagina: 1,
  porPagina: 25,
  facetas: {},
  desconhecidos: [],
  degradado: false,
};

/**
 * Consulta o catalogo.
 *
 * `signal` permite cancelar a requisicao anterior quando o usuario continua
 * digitando — sem isso, uma resposta lenta pode sobrescrever uma mais recente.
 */
export async function buscarCatalogo(
  consulta: string,
  opcoes: {
    tipo?: "composicao" | "insumo";
    pagina?: number;
    porPagina?: number;
    signal?: AbortSignal;
  } = {},
): Promise<RespostaCatalogo> {
  const params = new URLSearchParams({
    q: consulta,
    tipo: opcoes.tipo ?? "composicao",
    pagina: String(opcoes.pagina ?? 1),
    porPagina: String(opcoes.porPagina ?? 25),
  });

  const resposta = await fetch(`/api/busca?${params}`, {
    signal: opcoes.signal,
    headers: { Accept: "application/json" },
  });

  if (!resposta.ok) {
    throw new Error(
      resposta.status === 401
        ? "Sua sessão expirou. Entre novamente."
        : "Não foi possível consultar o catálogo.",
    );
  }

  return (await resposta.json()) as RespostaCatalogo;
}
