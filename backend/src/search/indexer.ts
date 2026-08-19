import { prisma } from "../db";
import { getSearchClient } from "./client";
import {
  INDEX_COMPOSICOES,
  INDEX_INSUMOS,
  SETTINGS_COMPOSICOES,
  SETTINGS_INSUMOS,
  type DocumentoComposicao,
  type DocumentoInsumo,
} from "./indexes";

/**
 * Sincronizacao Postgres -> Meilisearch.
 *
 * O Postgres continua sendo a fonte da verdade; o indice e descartavel e pode
 * ser reconstruido a qualquer momento com `npm run search:reindex`. Por isso
 * nenhuma escrita de dominio depende do indice estar no ar.
 *
 * A leitura e paginada por cursor: o catalogo do SINAPI passa de 100 mil
 * registros e um `findMany` sem limite carregaria tudo na memoria.
 */

const PAGINA = 1000;

export interface ReindexResult {
  composicoes: number;
  insumos: number;
  duracaoMs: number;
}

export interface ReindexOptions {
  /** Apaga os documentos antes de reindexar. Padrao: true. */
  limpar?: boolean;
  onProgress?: (info: { indice: string; enviados: number }) => void;
}

export async function garantirIndices(): Promise<void> {
  const client = getSearchClient();

  await client.createIndex(INDEX_COMPOSICOES, { primaryKey: "id" }).catch(ignorarIndiceExistente);
  await client.createIndex(INDEX_INSUMOS, { primaryKey: "id" }).catch(ignorarIndiceExistente);

  await client.index(INDEX_COMPOSICOES).updateSettings(SETTINGS_COMPOSICOES).waitTask();
  await client.index(INDEX_INSUMOS).updateSettings(SETTINGS_INSUMOS).waitTask();
}

function ignorarIndiceExistente(erro: unknown) {
  const codigo = (erro as { cause?: { code?: string } })?.cause?.code;
  if (codigo === "index_already_exists") return;
  throw erro;
}

export async function reindexarTudo(
  options: ReindexOptions = {},
): Promise<ReindexResult> {
  const inicio = Date.now();
  const client = getSearchClient();

  await garantirIndices();

  if (options.limpar !== false) {
    await client.index(INDEX_COMPOSICOES).deleteAllDocuments().waitTask();
    await client.index(INDEX_INSUMOS).deleteAllDocuments().waitTask();
  }

  const composicoes = await indexarComposicoes(options);
  const insumos = await indexarInsumos(options);

  return { composicoes, insumos, duracaoMs: Date.now() - inicio };
}

/**
 * Preco mais recente por item.
 *
 * Um insumo tem um preco por publicacao (release). No indice guardamos apenas
 * o da publicacao mais recente de cada base — a busca serve para ENCONTRAR o
 * item; o preco que entra no orcamento vem do banco, da release escolhida.
 */
async function releasesMaisRecentes(): Promise<Map<string, ReleaseInfo>> {
  const releases = await prisma.priceBaseRelease.findMany({
    orderBy: [{ referenceYear: "desc" }, { referenceMonth: "desc" }],
    select: {
      id: true,
      priceBaseId: true,
      uf: true,
      referenceYear: true,
      referenceMonth: true,
      desonerado: true,
    },
  });

  const porBase = new Map<string, ReleaseInfo>();
  for (const release of releases) {
    if (porBase.has(release.priceBaseId)) continue;
    porBase.set(release.priceBaseId, {
      id: release.id,
      uf: release.uf,
      desonerado: release.desonerado,
      referencia: `${release.referenceYear}-${String(release.referenceMonth).padStart(2, "0")}`,
    });
  }

  return porBase;
}

interface ReleaseInfo {
  id: string;
  uf: string | null;
  desonerado: boolean;
  referencia: string;
}

async function indexarComposicoes(options: ReindexOptions): Promise<number> {
  const client = getSearchClient();
  const releases = await releasesMaisRecentes();
  const indice = client.index<DocumentoComposicao>(INDEX_COMPOSICOES);

  let cursor: string | undefined;
  let enviados = 0;

  for (;;) {
    const pagina = await prisma.composition.findMany({
      take: PAGINA,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: "asc" },
      select: {
        id: true,
        code: true,
        description: true,
        unit: true,
        group: true,
        organizationId: true,
        priceBase: { select: { id: true, slug: true, name: true } },
        _count: { select: { items: true } },
      },
    });

    if (pagina.length === 0) break;

    const releaseIds = [...new Set([...releases.values()].map((r) => r.id))];
    const precos = await prisma.price.findMany({
      where: {
        releaseId: { in: releaseIds },
        compositionId: { in: pagina.map((c) => c.id) },
      },
      select: { compositionId: true, releaseId: true, value: true },
    });

    const precoPorComposicao = new Map(
      precos
        .filter((preco) => preco.compositionId !== null)
        .map((preco) => [preco.compositionId!, preco]),
    );

    const documentos: DocumentoComposicao[] = pagina.map((composicao) => {
      const base = composicao.priceBase;
      const release = base ? releases.get(base.id) : undefined;
      const preco = precoPorComposicao.get(composicao.id);

      return {
        id: composicao.id,
        code: composicao.code,
        description: composicao.description,
        unit: composicao.unit,
        group: composicao.group,
        baseSlug: base?.slug ?? "propria",
        baseName: base?.name ?? "Composição própria",
        origin: composicao.organizationId ? "propria" : "oficial",
        organizationId: composicao.organizationId,
        kind: "composicao",
        unitPrice: preco ? Number(preco.value) : null,
        priceReference: preco ? (release?.referencia ?? null) : null,
        uf: release?.uf ?? null,
        desonerado: release?.desonerado ?? null,
        componentCount: composicao._count.items,
      };
    });

    await indice.addDocuments(documentos).waitTask();

    enviados += documentos.length;
    options.onProgress?.({ indice: INDEX_COMPOSICOES, enviados });

    if (pagina.length < PAGINA) break;
    cursor = pagina[pagina.length - 1]!.id;
  }

  return enviados;
}

async function indexarInsumos(options: ReindexOptions): Promise<number> {
  const client = getSearchClient();
  const releases = await releasesMaisRecentes();
  const indice = client.index<DocumentoInsumo>(INDEX_INSUMOS);

  let cursor: string | undefined;
  let enviados = 0;

  for (;;) {
    const pagina = await prisma.input.findMany({
      take: PAGINA,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: "asc" },
      select: {
        id: true,
        code: true,
        description: true,
        unit: true,
        category: true,
        priceBase: { select: { id: true, slug: true, name: true } },
      },
    });

    if (pagina.length === 0) break;

    const releaseIds = [...new Set([...releases.values()].map((r) => r.id))];
    const precos = await prisma.price.findMany({
      where: {
        releaseId: { in: releaseIds },
        inputId: { in: pagina.map((i) => i.id) },
      },
      select: { inputId: true, releaseId: true, value: true },
    });

    const precoPorInsumo = new Map(
      precos.filter((preco) => preco.inputId !== null).map((preco) => [preco.inputId!, preco]),
    );

    const documentos: DocumentoInsumo[] = pagina.map((insumo) => {
      const base = insumo.priceBase;
      const release = base ? releases.get(base.id) : undefined;
      const preco = precoPorInsumo.get(insumo.id);

      return {
        id: insumo.id,
        code: insumo.code,
        description: insumo.description,
        unit: insumo.unit,
        category: insumo.category,
        baseSlug: base?.slug ?? "propria",
        baseName: base?.name ?? "Insumo próprio",
        origin: "oficial",
        kind: "insumo",
        unitPrice: preco ? Number(preco.value) : null,
        priceReference: preco ? (release?.referencia ?? null) : null,
        uf: release?.uf ?? null,
        desonerado: release?.desonerado ?? null,
      };
    });

    await indice.addDocuments(documentos).waitTask();

    enviados += documentos.length;
    options.onProgress?.({ indice: INDEX_INSUMOS, enviados });

    if (pagina.length < PAGINA) break;
    cursor = pagina[pagina.length - 1]!.id;
  }

  return enviados;
}
