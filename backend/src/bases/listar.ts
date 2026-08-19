import { prisma } from "../db";

/**
 * Leitura das publicacoes ja importadas.
 *
 * A base e compartilhada entre todas as organizacoes: SINAPI e dado publico e
 * duplicar 100 mil linhas por cliente nao traria beneficio nenhum. O que e
 * privado sao as composicoes proprias, que carregam organizationId.
 */
export interface PublicacaoDTO {
  id: string;
  baseSlug: string;
  baseNome: string;
  uf: string;
  referencia: string;
  desonerado: boolean;
  itens: number;
  importadoEm: string;
}

export async function listarPublicacoes(): Promise<PublicacaoDTO[]> {
  const releases = await prisma.priceBaseRelease.findMany({
    orderBy: [
      { referenceYear: "desc" },
      { referenceMonth: "desc" },
      { uf: "asc" },
    ],
    select: {
      id: true,
      uf: true,
      referenceYear: true,
      referenceMonth: true,
      desonerado: true,
      itemCount: true,
      importedAt: true,
      priceBase: { select: { slug: true, name: true } },
    },
  });

  return releases.map((release) => ({
    id: release.id,
    baseSlug: release.priceBase.slug,
    baseNome: release.priceBase.name,
    uf: release.uf,
    referencia: `${String(release.referenceMonth).padStart(2, "0")}/${release.referenceYear}`,
    desonerado: release.desonerado,
    itens: release.itemCount,
    importadoEm: release.importedAt.toISOString(),
  }));
}
