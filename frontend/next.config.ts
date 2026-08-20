import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import type { NextConfig } from "next";

loadEnv({ path: resolve(import.meta.dirname, "../backend/.env"), quiet: true });
loadEnv({ path: resolve(import.meta.dirname, ".env"), quiet: true });
loadEnv({ path: resolve(import.meta.dirname, "../.env"), quiet: true });

const nextConfig: NextConfig = {
  // O pacote @orcaeng/backend e distribuido como TypeScript puro (sem build
  // intermediario), entao o Next precisa compila-lo junto com a aplicacao.
  transpilePackages: ["@orcaeng/backend"],

  // Modulos com binario nativo ou leitura de arquivo em streaming precisam
  // rodar fora do bundle do servidor.
  serverExternalPackages: ["pg", "@prisma/adapter-pg", "exceljs"],

  typedRoutes: true,
};

export default nextConfig;
