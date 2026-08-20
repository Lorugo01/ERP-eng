/**
 * Cria o banco `orcaeng` no PostgreSQL local se ainda nao existir.
 * Usa DATABASE_URL de backend/.env (ou da raiz).
 */
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";

const require = createRequire(import.meta.url);
const { Client } = require("pg");

const ROOT = resolve(import.meta.dirname, "..");
loadEnv({ path: resolve(ROOT, "backend/.env"), quiet: true });
loadEnv({ path: resolve(ROOT, ".env"), quiet: true });

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL ausente. Rode `npm run setup:env`.");
  process.exit(1);
}

const parsed = new URL(url);
const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, "")).split("?")[0];
if (!dbName) {
  console.error("DATABASE_URL sem nome de banco.");
  process.exit(1);
}

parsed.pathname = "/postgres";
const adminUrl = parsed.toString();

const client = new Client({ connectionString: adminUrl });

try {
  await client.connect();
  const existente = await client.query("select 1 from pg_database where datname = $1", [dbName]);
  if (existente.rowCount === 0) {
    await client.query(`CREATE DATABASE "${dbName.replaceAll('"', "")}"`);
    console.log(`Banco "${dbName}" criado.`);
  } else {
    console.log(`Banco "${dbName}" ja existe.`);
  }
} catch (error) {
  const detalhe = error instanceof Error ? error.message : String(error);
  console.error("Nao foi possivel criar/verificar o banco local.");
  console.error(detalhe);
  console.error("Ajuste usuario e senha em backend/.env e frontend/.env (POSTGRES / DATABASE_URL).");
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}
