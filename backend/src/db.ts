import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "./generated/prisma/client";
import { getEnv } from "./env";

/**
 * Cliente Prisma unico por processo.
 *
 * No Prisma 7 a conexao vem de um driver adapter, nao mais da URL no schema.
 * Em desenvolvimento o cliente e guardado no globalThis para o hot reload do
 * Next nao abrir um pool novo a cada recompilacao.
 */
function createPrismaClient() {
  const env = getEnv();

  const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

  return new PrismaClient({
    adapter,
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

type PrismaClientSingleton = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClientSingleton;
};

export const prisma: PrismaClientSingleton =
  globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
