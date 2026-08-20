import { Meilisearch } from "meilisearch";

import { getEnv } from "../env";

/**
 * Cliente unico do Meilisearch.
 *
 * A chave mestra so existe no servidor. O frontend nunca fala com o
 * Meilisearch direto: toda busca passa por uma rota nossa, que aplica o filtro
 * de organizacao antes de consultar. Expor a chave no navegador permitiria ler
 * dados de outras organizacoes.
 */
let cliente: Meilisearch | null = null;

export function getSearchClient(): Meilisearch {
  if (cliente) return cliente;

  const env = getEnv();
  if (!env.MEILI_HOST || !env.MEILI_MASTER_KEY) {
    throw new Error("Meilisearch nao configurado (MEILI_HOST / MEILI_MASTER_KEY).");
  }

  cliente = new Meilisearch({
    host: env.MEILI_HOST,
    apiKey: env.MEILI_MASTER_KEY,
  });

  return cliente;
}

/** Informa se o servico esta no ar, sem derrubar a pagina se nao estiver. */
export async function searchDisponivel(): Promise<boolean> {
  const env = getEnv();
  if (!env.MEILI_HOST || !env.MEILI_MASTER_KEY) {
    return false;
  }

  try {
    await getSearchClient().health();
    return true;
  } catch {
    return false;
  }
}
