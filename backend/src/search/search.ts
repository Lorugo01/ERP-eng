import { prisma } from "../db";
import { getSearchClient, searchDisponivel } from "./client";
import {
  INDEX_COMPOSICOES,
  INDEX_INSUMOS,
  type DocumentoComposicao,
  type DocumentoInsumo,
} from "./indexes";
import {
  escapeFilterValue,
  parseQuery,
  tokensToFilters,
  type TokenKey,
} from "./query-parser";
import type {
  BuscaCatalogoParams,
  BuscaCatalogoResposta,
  ResultadoCatalogo,
  TipoCatalogo,
} from "./dto";
import { releasesMaisRecentes } from "./releases";

export type {
  BuscaCatalogoParams,
  BuscaCatalogoResposta,
  ResultadoCatalogo,
  TipoCatalogo,
} from "./dto";

/**
 * Busca do catalogo (composicoes e insumos).
 *
 * Regras que valem sempre:
 *  - o `organizationId` NUNCA vem do cliente: quem chama passa o valor ja
 *    resolvido por requireContext;
 *  - se o Meilisearch estiver fora do ar, cai para uma busca no Postgres em
 *    vez de quebrar a tela. Mais lenta e sem facetas, mas funcional.
 */

/** Tokens que fazem sentido no catalogo. `status` e `etapa` sao do orcamento. */
const CHAVES_CATALOGO: ReadonlySet<TokenKey> = new Set([
  "base",
  "unidade",
  "grupo",
  "preco",
  "origem",
]);

const POR_PAGINA_PADRAO = 25;
const POR_PAGINA_MAXIMO = 100;

export async function buscarCatalogo(
  params: BuscaCatalogoParams,
): Promise<BuscaCatalogoResposta> {
  const tipo = params.tipo ?? "composicao";
  const pagina = Math.max(1, params.pagina ?? 1);
  const porPagina = Math.min(POR_PAGINA_MAXIMO, Math.max(1, params.porPagina ?? POR_PAGINA_PADRAO));

  const consulta = parseQuery(params.consulta ?? "");
  const filtros = tokensToFilters(consulta.tokens, CHAVES_CATALOGO);

  if (tipo === "composicao") {
    // Composicao propria e visivel so para a organizacao dona.
    filtros.push(
      `(origin = "oficial" OR organizationId = ${escapeFilterValue(params.organizationId)})`,
    );
  }

  try {
    if (!(await searchDisponivel())) {
      throw new Error("meili-off");
    }
    return await buscarNoMeili({ tipo, pagina, porPagina, consulta, filtros });
  } catch {
    return buscarNoPostgres({ tipo, pagina, porPagina, consulta, organizationId: params.organizationId });
  }
}

interface BuscaInterna {
  tipo: TipoCatalogo;
  pagina: number;
  porPagina: number;
  consulta: ReturnType<typeof parseQuery>;
  filtros: string[];
}

async function buscarNoMeili(params: BuscaInterna): Promise<BuscaCatalogoResposta> {
  const client = getSearchClient();
  const nomeIndice = params.tipo === "composicao" ? INDEX_COMPOSICOES : INDEX_INSUMOS;

  const facetas =
    params.tipo === "composicao"
      ? ["baseSlug", "unit", "group", "origin"]
      : ["baseSlug", "unit", "category"];

  const resposta = await client
    .index<DocumentoComposicao | DocumentoInsumo>(nomeIndice)
    .search(params.consulta.text, {
      filter: params.filtros,
      facets: facetas,
      limit: params.porPagina,
      offset: (params.pagina - 1) * params.porPagina,
    });

  return {
    resultados: resposta.hits.map(paraResultado),
    total: resposta.estimatedTotalHits ?? resposta.hits.length,
    pagina: params.pagina,
    porPagina: params.porPagina,
    facetas: resposta.facetDistribution ?? {},
    desconhecidos: params.consulta.desconhecidos,
    degradado: false,
  };
}

function paraResultado(hit: DocumentoComposicao | DocumentoInsumo): ResultadoCatalogo {
  const ehComposicao = hit.kind === "composicao";
  return {
    id: hit.id,
    code: hit.code,
    description: hit.description,
    unit: hit.unit,
    group: ehComposicao ? hit.group : null,
    category: "category" in hit ? hit.category : null,
    baseSlug: hit.baseSlug,
    baseName: hit.baseName,
    origin: hit.origin,
    kind: hit.kind,
    unitPrice: hit.unitPrice,
    priceReference: hit.priceReference,
    uf: hit.uf,
    desonerado: hit.desonerado,
    componentCount: ehComposicao ? hit.componentCount : null,
  };
}

/**
 * Fallback sem Meilisearch.
 *
 * Cobre texto livre e os tokens de base/unidade/grupo. Comparacao de preco
 * fica de fora porque exigiria juntar a tabela de precos aqui — o custo de
 * complexidade nao compensa em um caminho de excecao.
 */
async function buscarNoPostgres(params: {
  tipo: TipoCatalogo;
  pagina: number;
  porPagina: number;
  consulta: ReturnType<typeof parseQuery>;
  organizationId: string;
}): Promise<BuscaCatalogoResposta> {
  const termo = params.consulta.text.trim();
  const valorDe = (chave: TokenKey) =>
    params.consulta.tokens.find((token) => token.key === chave)?.values ?? [];

  const unidades = valorDe("unidade").map((u) => u.toUpperCase());
  const bases = valorDe("base").map((b) => b.toLowerCase());
  const grupos = valorDe("grupo");

  // Uma condicao por criterio, combinadas com AND. Montar assim (em vez de
  // espalhar chaves em um objeto) evita que dois criterios sobrescrevam o
  // mesmo `OR` e o filtro silenciosamente deixe de valer.
  const condicoes: Array<Record<string, unknown>> = [];

  if (termo) {
    condicoes.push({
      OR: [
        { code: { contains: termo, mode: "insensitive" } },
        { description: { contains: termo, mode: "insensitive" } },
      ],
    });
  }
  if (unidades.length > 0) condicoes.push({ unit: { in: unidades } });
  if (bases.length > 0) condicoes.push({ priceBase: { slug: { in: bases } } });

  const skip = (params.pagina - 1) * params.porPagina;

  if (params.tipo === "insumo") {
    const where = { AND: condicoes };

    const [registros, total] = await Promise.all([
      prisma.input.findMany({
        where,
        take: params.porPagina,
        skip,
        orderBy: { code: "asc" },
        select: {
          id: true,
          code: true,
          description: true,
          unit: true,
          category: true,
          priceBase: { select: { id: true, slug: true, name: true } },
        },
      }),
      prisma.input.count({ where }),
    ]);

    const releases = await releasesMaisRecentes();
    const precos = await precosPorAlvo({
      releaseIds: [...releases.values()].map((r) => r.id),
      inputIds: registros.map((registro) => registro.id),
    });

    return {
      resultados: registros.map((registro) => {
        const release = registro.priceBase
          ? releases.get(registro.priceBase.id)
          : undefined;
        const preco = precos.get(registro.id);
        return {
          id: registro.id,
          code: registro.code,
          description: registro.description,
          unit: registro.unit,
          group: null,
          category: registro.category,
          baseSlug: registro.priceBase?.slug ?? "propria",
          baseName: registro.priceBase?.name ?? "Insumo próprio",
          origin: "oficial" as const,
          kind: "insumo" as const,
          unitPrice: preco ?? null,
          priceReference: preco != null ? (release?.referencia ?? null) : null,
          uf: release?.uf ?? null,
          desonerado: release?.desonerado ?? null,
          componentCount: null,
        };
      }),
      total,
      pagina: params.pagina,
      porPagina: params.porPagina,
      facetas: {},
      desconhecidos: params.consulta.desconhecidos,
      degradado: true,
    };
  }

  if (grupos.length > 0) condicoes.push({ group: { in: grupos } });

  // Catalogo oficial (sem dono) mais as composicoes proprias da organizacao.
  condicoes.push({
    OR: [{ organizationId: null }, { organizationId: params.organizationId }],
  });

  const where = { AND: condicoes };

  const [registros, total] = await Promise.all([
    prisma.composition.findMany({
      where,
      take: params.porPagina,
      skip,
      orderBy: { code: "asc" },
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
    }),
    prisma.composition.count({ where }),
  ]);

  const releases = await releasesMaisRecentes();
  const precos = await precosPorAlvo({
    releaseIds: [...releases.values()].map((r) => r.id),
    compositionIds: registros.map((registro) => registro.id),
  });

  return {
    resultados: registros.map((registro) => {
      const release = registro.priceBase
        ? releases.get(registro.priceBase.id)
        : undefined;
      const preco = precos.get(registro.id);
      return {
        id: registro.id,
        code: registro.code,
        description: registro.description,
        unit: registro.unit,
        group: registro.group,
        category: null,
        baseSlug: registro.priceBase?.slug ?? "propria",
        baseName: registro.priceBase?.name ?? "Composição própria",
        origin: registro.organizationId ? ("propria" as const) : ("oficial" as const),
        kind: "composicao" as const,
        unitPrice: preco ?? null,
        priceReference: preco != null ? (release?.referencia ?? null) : null,
        uf: release?.uf ?? null,
        desonerado: release?.desonerado ?? null,
        componentCount: registro._count.items,
      };
    }),
    total,
    pagina: params.pagina,
    porPagina: params.porPagina,
    facetas: {},
    desconhecidos: params.consulta.desconhecidos,
    degradado: true,
  };
}

async function precosPorAlvo(params: {
  releaseIds: string[];
  compositionIds?: string[];
  inputIds?: string[];
}): Promise<Map<string, number>> {
  const mapa = new Map<string, number>();
  const alvos = params.compositionIds ?? params.inputIds ?? [];
  if (params.releaseIds.length === 0 || alvos.length === 0) return mapa;

  const precos = await prisma.price.findMany({
    where: {
      releaseId: { in: params.releaseIds },
      ...(params.compositionIds
        ? { compositionId: { in: params.compositionIds } }
        : { inputId: { in: params.inputIds } }),
    },
    select: { compositionId: true, inputId: true, value: true },
  });

  for (const preco of precos) {
    const id = preco.compositionId ?? preco.inputId;
    if (id) mapa.set(id, Number(preco.value));
  }

  return mapa;
}
