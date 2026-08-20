/**
 * Reconstroi os indices de busca a partir do Postgres.
 *
 * Uso: npm run search:reindex
 *
 * Rode depois de cada importacao de base. O indice e descartavel: se ficar
 * inconsistente, apagar e rodar de novo resolve.
 */
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";

loadEnv({ path: resolve(import.meta.dirname, "../.env"), quiet: true });
loadEnv({ path: resolve(import.meta.dirname, "../../.env"), quiet: true });

const { reindexarTudo } = await import("../src/search/indexer");
const { searchDisponivel } = await import("../src/search/client");

async function main() {
  if (!(await searchDisponivel())) {
    console.error(
      "Meilisearch nao configurado ou fora do ar. A busca do catalogo usa o Postgres.",
    );
    process.exitCode = 1;
    return;
  }

  console.log("Reindexando...");

  let ultimoAviso = 0;
  const resultado = await reindexarTudo({
    onProgress: ({ indice, enviados }) => {
      const agora = Date.now();
      if (agora - ultimoAviso < 2000) return;
      ultimoAviso = agora;
      console.log(`  ${indice}: ${enviados.toLocaleString("pt-BR")}`);
    },
  });

  console.log(
    `\nConcluído em ${(resultado.duracaoMs / 1000).toFixed(1)}s · ` +
      `${resultado.composicoes} composições · ${resultado.insumos} insumos`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(
      `Falha na reindexação: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    const { prisma } = await import("../src/db");
    await prisma.$disconnect();
  });
