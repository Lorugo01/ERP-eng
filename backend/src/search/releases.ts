import { prisma } from "../db";

export interface ReleaseInfo {
  id: string;
  uf: string | null;
  desonerado: boolean;
  referencia: string;
}

/**
 * Publicacao mais recente de cada base de precos.
 *
 * Usada no indice e no fallback Postgres: a busca mostra um preco de
 * referencia; o valor que entra no orcamento continua vindo da release
 * escolhida na obra.
 */
export async function releasesMaisRecentes(): Promise<Map<string, ReleaseInfo>> {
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
