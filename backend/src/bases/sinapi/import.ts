import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { basename } from "node:path";
import { pipeline } from "node:stream/promises";

import { prisma } from "../../db";
import { Prisma } from "../../generated/prisma/client";
import { classifyInput } from "./normalize";
import { parseComposicoes, parseInsumos } from "./parse";
import type {
  ImportOptions,
  ImportReport,
  ParsedComponent,
  ParsedComposition,
  ParsedInput,
} from "./types";

/**
 * Orquestracao do import de uma publicacao oficial.
 *
 * Pontos de projeto:
 *  - idempotencia: os precos da release sao apagados no inicio e regravados,
 *    entao reimportar o mesmo arquivo nao duplica nada;
 *  - checksum: o SHA-256 do arquivo fica na release; reimportar exatamente o
 *    mesmo arquivo e barrado, a nao ser com `force`;
 *  - escrita em lote via INSERT ... ON CONFLICT: o arquivo analitico tem mais
 *    de 100 mil linhas e um upsert por linha levaria horas.
 */

/** Linhas por statement. Acima disso o Postgres comeca a penalizar o plano. */
const TAMANHO_LOTE = 500;

export async function importarPublicacaoSinapi(
  options: ImportOptions & { force?: boolean },
): Promise<ImportReport> {
  const inicio = Date.now();
  const baseSlug = options.baseSlug ?? "sinapi";
  const avisos: string[] = [];

  const base = await prisma.priceBase.upsert({
    where: { slug: baseSlug },
    update: {},
    create: {
      slug: baseSlug,
      name: baseSlug.toUpperCase(),
      kind: baseSlug === "sinapi" ? "SINAPI" : "OUTRA",
      publisher: baseSlug === "sinapi" ? "Caixa Econômica Federal / IBGE" : null,
    },
  });

  const checksum = await hashArquivo(options.filePath);
  const referencia = `${options.referenceYear}-${String(options.referenceMonth).padStart(2, "0")}`;

  const releaseExistente = await prisma.priceBaseRelease.findUnique({
    where: {
      priceBaseId_uf_referenceYear_referenceMonth_desonerado: {
        priceBaseId: base.id,
        uf: options.uf,
        referenceYear: options.referenceYear,
        referenceMonth: options.referenceMonth,
        desonerado: options.desonerado,
      },
    },
  });

  if (releaseExistente?.sourceChecksum === checksum && !options.force && !options.dryRun) {
    return {
      releaseId: releaseExistente.id,
      base: base.slug,
      uf: options.uf,
      referencia,
      desonerado: options.desonerado,
      insumos: 0,
      composicoes: 0,
      componentes: 0,
      precos: 0,
      ignorados: 0,
      avisos: ["Arquivo idêntico ao já importado nesta referência. Nada a fazer."],
      duracaoMs: Date.now() - inicio,
      dryRun: Boolean(options.dryRun),
    };
  }

  if (options.dryRun) {
    const previa = await lerPrevia(options);
    return {
      releaseId: null,
      base: base.slug,
      uf: options.uf,
      referencia,
      desonerado: options.desonerado,
      ...previa,
      avisos,
      duracaoMs: Date.now() - inicio,
      dryRun: true,
    };
  }

  const release = await prisma.priceBaseRelease.upsert({
    where: {
      priceBaseId_uf_referenceYear_referenceMonth_desonerado: {
        priceBaseId: base.id,
        uf: options.uf,
        referenceYear: options.referenceYear,
        referenceMonth: options.referenceMonth,
        desonerado: options.desonerado,
      },
    },
    update: {
      importedAt: new Date(),
      sourceFileName: basename(options.filePath),
      sourceChecksum: checksum,
    },
    create: {
      priceBaseId: base.id,
      uf: options.uf,
      referenceYear: options.referenceYear,
      referenceMonth: options.referenceMonth,
      desonerado: options.desonerado,
      sourceFileName: basename(options.filePath),
      sourceChecksum: checksum,
    },
  });

  // Reimportar substitui os precos da release em vez de acumular.
  await prisma.price.deleteMany({ where: { releaseId: release.id } });

  const contadores =
    options.kind === "insumos"
      ? await importarInsumos(base.id, release.id, options)
      : await importarComposicoes(base.id, release.id, options, avisos);

  await prisma.priceBaseRelease.update({
    where: { id: release.id },
    data: { itemCount: contadores.precos },
  });

  return {
    releaseId: release.id,
    base: base.slug,
    uf: options.uf,
    referencia,
    desonerado: options.desonerado,
    ...contadores,
    avisos,
    duracaoMs: Date.now() - inicio,
    dryRun: false,
  };
}

interface Contadores {
  insumos: number;
  composicoes: number;
  componentes: number;
  precos: number;
  ignorados: number;
}

async function importarInsumos(
  priceBaseId: string,
  releaseId: string,
  options: ImportOptions,
): Promise<Contadores> {
  const contadores: Contadores = {
    insumos: 0,
    composicoes: 0,
    componentes: 0,
    precos: 0,
    ignorados: 0,
  };

  let lote: ParsedInput[] = [];

  const descarregar = async () => {
    if (lote.length === 0) return;

    await upsertInputs(priceBaseId, lote);

    const comPreco = lote.filter((item) => item.price !== null);
    if (comPreco.length > 0) {
      const ids = await mapearIds("input", priceBaseId, comPreco.map((i) => i.code));
      const precos = comPreco
        .map((item) => ({ refId: ids.get(item.code), value: item.price! }))
        .filter((p): p is { refId: string; value: string } => Boolean(p.refId));

      await inserirPrecos(releaseId, "inputId", precos);
      contadores.precos += precos.length;
    }

    contadores.insumos += lote.length;
    options.onProgress?.({ fase: "gravando", processados: contadores.insumos });
    lote = [];
  };

  for await (const insumo of parseInsumos(options.filePath, options.limit)) {
    lote.push(insumo);
    if (lote.length >= TAMANHO_LOTE) await descarregar();
  }
  await descarregar();

  return contadores;
}

async function importarComposicoes(
  priceBaseId: string,
  releaseId: string,
  options: ImportOptions,
  avisos: string[],
): Promise<Contadores> {
  const contadores: Contadores = {
    insumos: 0,
    composicoes: 0,
    componentes: 0,
    precos: 0,
    ignorados: 0,
  };

  let lote: ParsedComposition[] = [];

  const descarregar = async () => {
    if (lote.length === 0) return;

    // 1. As proprias composicoes do lote.
    await upsertCompositions(priceBaseId, lote);

    // 2. Os insumos citados como componentes. O arquivo analitico traz
    //    descricao, unidade e preco deles, entao da para importar composicoes
    //    sem depender do arquivo de insumos ter sido carregado antes.
    const insumosCitados = coletarInsumos(lote);
    if (insumosCitados.length > 0) {
      await upsertInputs(priceBaseId, insumosCitados);
    }

    // 3. Subcomposicoes citadas que ainda nao existem: criadas como esqueleto
    //    e completadas quando o lote delas for lido.
    const subcomposicoes = coletarSubcomposicoes(lote);
    if (subcomposicoes.length > 0) {
      await upsertCompositions(priceBaseId, subcomposicoes);
    }

    const codigosComposicao = [
      ...lote.map((c) => c.code),
      ...subcomposicoes.map((c) => c.code),
    ];
    const idsComposicao = await mapearIds("composition", priceBaseId, codigosComposicao);
    const idsInsumo = await mapearIds(
      "input",
      priceBaseId,
      insumosCitados.map((i) => i.code),
    );

    // 4. Componentes: substituidos por completo, porque coeficiente muda
    //    entre publicacoes.
    const idsDoLote = lote
      .map((c) => idsComposicao.get(c.code))
      .filter((id): id is string => Boolean(id));

    await prisma.compositionItem.deleteMany({
      where: { compositionId: { in: idsDoLote } },
    });

    const componentes: Array<{
      compositionId: string;
      childInputId: string | null;
      childCompositionId: string | null;
      coefficient: string;
      sortIndex: number;
    }> = [];

    for (const composicao of lote) {
      const compositionId = idsComposicao.get(composicao.code);
      if (!compositionId) continue;

      composicao.components.forEach((componente, indice) => {
        const childId =
          componente.type === "INSUMO"
            ? idsInsumo.get(componente.code)
            : idsComposicao.get(componente.code);

        if (!childId) {
          contadores.ignorados += 1;
          return;
        }

        componentes.push({
          compositionId,
          childInputId: componente.type === "INSUMO" ? childId : null,
          childCompositionId: componente.type === "COMPOSICAO" ? childId : null,
          coefficient: componente.coefficient,
          sortIndex: indice,
        });
      });
    }

    if (componentes.length > 0) {
      await inserirComponentes(componentes);
      contadores.componentes += componentes.length;
    }

    // 5. Precos: da composicao (custo total) e dos insumos citados.
    const precosComposicao = lote
      .filter((c) => c.totalCost !== null)
      .map((c) => ({ refId: idsComposicao.get(c.code), value: c.totalCost! }))
      .filter((p): p is { refId: string; value: string } => Boolean(p.refId));

    const precosInsumo = insumosCitados
      .filter((i) => i.price !== null)
      .map((i) => ({ refId: idsInsumo.get(i.code), value: i.price! }))
      .filter((p): p is { refId: string; value: string } => Boolean(p.refId));

    await inserirPrecos(releaseId, "compositionId", precosComposicao);
    await inserirPrecos(releaseId, "inputId", precosInsumo);

    contadores.precos += precosComposicao.length + precosInsumo.length;
    contadores.composicoes += lote.length;
    contadores.insumos += insumosCitados.length;

    options.onProgress?.({ fase: "gravando", processados: contadores.composicoes });
    lote = [];
  };

  for await (const composicao of parseComposicoes(options.filePath, options.limit)) {
    lote.push(composicao);
    if (lote.length >= 50) await descarregar();
  }
  await descarregar();

  if (contadores.ignorados > 0) {
    avisos.push(
      `${contadores.ignorados} componente(s) referenciam códigos ausentes do arquivo e foram ignorados.`,
    );
  }

  return contadores;
}

function coletarInsumos(composicoes: readonly ParsedComposition[]): ParsedInput[] {
  const porCodigo = new Map<string, ParsedInput>();

  for (const composicao of composicoes) {
    for (const componente of composicao.components) {
      if (componente.type !== "INSUMO") continue;
      if (porCodigo.has(componente.code)) continue;
      porCodigo.set(componente.code, componenteParaInsumo(componente));
    }
  }

  return [...porCodigo.values()];
}

function componenteParaInsumo(componente: ParsedComponent): ParsedInput {
  // Reaproveita a mesma heuristica de categoria usada no arquivo de insumos.
  const { category, laborRegime } = classifyInput(componente.description, componente.unit);

  return {
    code: componente.code,
    description: componente.description,
    unit: componente.unit,
    category,
    laborRegime,
    price: componente.unitPrice,
  };
}

function coletarSubcomposicoes(
  composicoes: readonly ParsedComposition[],
): ParsedComposition[] {
  const porCodigo = new Map<string, ParsedComposition>();
  const proprias = new Set(composicoes.map((c) => c.code));

  for (const composicao of composicoes) {
    for (const componente of composicao.components) {
      if (componente.type !== "COMPOSICAO") continue;
      if (proprias.has(componente.code) || porCodigo.has(componente.code)) continue;

      porCodigo.set(componente.code, {
        code: componente.code,
        description: componente.description,
        unit: componente.unit,
        group: null,
        totalCost: null,
        components: [],
      });
    }
  }

  return [...porCodigo.values()];
}

/**
 * INSERT ... ON CONFLICT nos insumos.
 *
 * `DO UPDATE` mantem descricao e unidade em dia quando a base republica o
 * mesmo codigo com texto alterado, sem apagar vinculos existentes.
 */
async function upsertInputs(priceBaseId: string, itens: readonly ParsedInput[]) {
  if (itens.length === 0) return;

  const valores = itens.map(
    (item) => Prisma.sql`(
      ${randomUUID()},
      ${item.code},
      ${item.description},
      ${item.unit},
      ${item.category}::"InputCategory",
      ${item.laborRegime}::"LaborRegime",
      ${priceBaseId},
      NOW(),
      NOW()
    )`,
  );

  await prisma.$executeRaw`
    INSERT INTO "input" (
      "id", "code", "description", "unit", "category", "laborRegime",
      "priceBaseId", "createdAt", "updatedAt"
    )
    VALUES ${Prisma.join(valores)}
    ON CONFLICT ("priceBaseId", "code") DO UPDATE SET
      "description" = EXCLUDED."description",
      "unit"        = EXCLUDED."unit",
      "category"    = EXCLUDED."category",
      "laborRegime" = EXCLUDED."laborRegime",
      "updatedAt"   = NOW()
  `;
}

async function upsertCompositions(
  priceBaseId: string,
  itens: readonly ParsedComposition[],
) {
  if (itens.length === 0) return;

  const valores = itens.map(
    (item) => Prisma.sql`(
      ${randomUUID()},
      ${item.code},
      ${item.description},
      ${item.unit},
      ${item.group},
      ${priceBaseId},
      NOW(),
      NOW()
    )`,
  );

  await prisma.$executeRaw`
    INSERT INTO "composition" (
      "id", "code", "description", "unit", "group", "priceBaseId",
      "createdAt", "updatedAt"
    )
    VALUES ${Prisma.join(valores)}
    ON CONFLICT ("priceBaseId", "code") DO UPDATE SET
      "description" = EXCLUDED."description",
      "unit"        = EXCLUDED."unit",
      -- Esqueleto de subcomposicao entra sem grupo; nao apagar o ja gravado.
      "group"       = COALESCE(EXCLUDED."group", "composition"."group"),
      "updatedAt"   = NOW()
  `;
}

async function inserirComponentes(
  componentes: ReadonlyArray<{
    compositionId: string;
    childInputId: string | null;
    childCompositionId: string | null;
    coefficient: string;
    sortIndex: number;
  }>,
) {
  for (let i = 0; i < componentes.length; i += TAMANHO_LOTE) {
    const fatia = componentes.slice(i, i + TAMANHO_LOTE);

    await prisma.compositionItem.createMany({
      data: fatia.map((componente) => ({
        compositionId: componente.compositionId,
        childInputId: componente.childInputId,
        childCompositionId: componente.childCompositionId,
        coefficient: componente.coefficient,
        sortIndex: componente.sortIndex,
      })),
    });
  }
}

async function inserirPrecos(
  releaseId: string,
  coluna: "inputId" | "compositionId",
  precos: ReadonlyArray<{ refId: string; value: string }>,
) {
  if (precos.length === 0) return;

  for (let i = 0; i < precos.length; i += TAMANHO_LOTE) {
    const fatia = precos.slice(i, i + TAMANHO_LOTE);

    await prisma.price.createMany({
      data: fatia.map((preco) => ({
        releaseId,
        [coluna]: preco.refId,
        value: preco.value,
      })),
      skipDuplicates: true,
    });
  }
}

/** Codigo -> id, para os registros da base informada. */
async function mapearIds(
  entidade: "input" | "composition",
  priceBaseId: string,
  codigos: readonly string[],
): Promise<Map<string, string>> {
  if (codigos.length === 0) return new Map();

  const unicos = [...new Set(codigos)];

  const registros =
    entidade === "input"
      ? await prisma.input.findMany({
          where: { priceBaseId, code: { in: unicos } },
          select: { id: true, code: true },
        })
      : await prisma.composition.findMany({
          where: { priceBaseId, code: { in: unicos } },
          select: { id: true, code: true },
        });

  return new Map(registros.map((registro) => [registro.code, registro.id]));
}

/** Passada de leitura sem gravar, para conferir um arquivo novo. */
async function lerPrevia(options: ImportOptions): Promise<Contadores> {
  const contadores: Contadores = {
    insumos: 0,
    composicoes: 0,
    componentes: 0,
    precos: 0,
    ignorados: 0,
  };

  if (options.kind === "insumos") {
    for await (const insumo of parseInsumos(options.filePath, options.limit)) {
      contadores.insumos += 1;
      if (insumo.price !== null) contadores.precos += 1;
    }
    return contadores;
  }

  for await (const composicao of parseComposicoes(options.filePath, options.limit)) {
    contadores.composicoes += 1;
    contadores.componentes += composicao.components.length;
    if (composicao.totalCost !== null) contadores.precos += 1;
  }

  return contadores;
}

async function hashArquivo(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(filePath), hash);
  return hash.digest("hex");
}
