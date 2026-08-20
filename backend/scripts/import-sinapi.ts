/**
 * CLI de importacao de publicacao oficial.
 *
 * Exemplos:
 *
 *   npm run import:sinapi -- \
 *     --file ./data/SINAPI_Custo_Ref_Composicoes_Analitico_SP_072026_NaoDesonerado.xlsx \
 *     --tipo composicoes --uf SP --ref 2026-07 --desonerado false
 *
 *   npm run import:sinapi -- --file ./data/insumos.xlsx --tipo insumos \
 *     --uf SP --ref 2026-07 --desonerado false --dry-run
 *
 * Flags:
 *   --file         caminho do .xlsx (obrigatorio)
 *   --tipo         insumos | composicoes (obrigatorio)
 *   --uf           sigla da UF (obrigatorio)
 *   --ref          referencia AAAA-MM (obrigatorio)
 *   --desonerado   true | false (padrao: false)
 *   --base         slug da base (padrao: sinapi)
 *   --dry-run      le e valida sem gravar
 *   --force        reimporta mesmo se o checksum for identico
 *   --limit        para apos N registros (inspecao de arquivo novo)
 */
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";

loadEnv({ path: resolve(import.meta.dirname, "../.env"), quiet: true });
loadEnv({ path: resolve(import.meta.dirname, "../../.env"), quiet: true });

const { importarPublicacaoSinapi } = await import("../src/bases/sinapi/import");
const { parseReference, parseUf } = await import("../src/bases/sinapi/normalize");

function falhar(mensagem: string): never {
  console.error(`\nErro: ${mensagem}\n`);
  console.error("Use --help para ver os parâmetros disponíveis.");
  process.exit(1);
}

async function main() {
  const { values } = parseArgs({
    options: {
      file: { type: "string" },
      tipo: { type: "string" },
      uf: { type: "string" },
      ref: { type: "string" },
      desonerado: { type: "string", default: "false" },
      base: { type: "string", default: "sinapi" },
      "dry-run": { type: "boolean", default: false },
      force: { type: "boolean", default: false },
      limit: { type: "string" },
      help: { type: "boolean", default: false },
    },
    allowPositionals: false,
  });

  if (values.help) {
    console.log(
      [
        "npm run import:sinapi -- --file <arquivo.xlsx> --tipo <insumos|composicoes>",
        "                        --uf <UF> --ref <AAAA-MM> [--desonerado true|false]",
        "                        [--base sinapi] [--dry-run] [--force] [--limit N]",
      ].join("\n"),
    );
    return;
  }

  if (!values.file) falhar("informe --file com o caminho da planilha.");
  if (values.tipo !== "insumos" && values.tipo !== "composicoes") {
    falhar('--tipo deve ser "insumos" ou "composicoes".');
  }
  if (!values.uf) falhar("informe --uf (ex.: SP).");
  if (!values.ref) falhar("informe --ref no formato AAAA-MM (ex.: 2026-07).");

  const uf = parseUf(values.uf);
  const { year, month } = parseReference(values.ref);
  const limite = values.limit ? Number(values.limit) : undefined;

  if (limite !== undefined && (!Number.isInteger(limite) || limite <= 0)) {
    falhar("--limit deve ser um inteiro positivo.");
  }

  const desonerado = values.desonerado === "true";

  console.log(
    `Importando ${values.tipo} · ${values.base?.toUpperCase()} · ${uf} · ${values.ref} · ` +
      `${desonerado ? "desonerado" : "não desonerado"}${values["dry-run"] ? " · SIMULAÇÃO" : ""}`,
  );

  let ultimoAviso = 0;

  const relatorio = await importarPublicacaoSinapi({
    filePath: resolve(process.cwd(), values.file),
    kind: values.tipo,
    uf,
    referenceYear: year,
    referenceMonth: month,
    desonerado,
    baseSlug: values.base,
    dryRun: values["dry-run"],
    force: values.force,
    limit: limite,
    onProgress: ({ processados }) => {
      // Reporta no maximo a cada 2 segundos: o import roda por minutos e um
      // log por lote polui o terminal sem informar mais nada.
      const agora = Date.now();
      if (agora - ultimoAviso < 2000) return;
      ultimoAviso = agora;
      console.log(`  ... ${processados.toLocaleString("pt-BR")} registros`);
    },
  });

  console.log("\nConcluído:");
  console.table({
    release: relatorio.releaseId ?? "(simulação)",
    insumos: relatorio.insumos,
    composições: relatorio.composicoes,
    componentes: relatorio.componentes,
    preços: relatorio.precos,
    ignorados: relatorio.ignorados,
    "duração (s)": (relatorio.duracaoMs / 1000).toFixed(1),
  });

  for (const aviso of relatorio.avisos) console.warn(`Aviso: ${aviso}`);

  if (!relatorio.dryRun) {
    console.log("\nPróximo passo: npm run search:reindex");
  }
}

main()
  .catch((error: unknown) => {
    console.error(
      `\nFalha na importação: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    const { prisma } = await import("../src/db");
    await prisma.$disconnect();
  });
