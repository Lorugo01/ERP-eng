/**
 * Gera o arquivo .env local a partir do .env.example, substituindo os
 * placeholders de segredo por valores aleatorios de 32 bytes.
 *
 * Uso: npm run setup:env
 *
 * Nunca sobrescreve um .env existente sem a flag --force, para nao
 * invalidar sessoes e chaves de busca ja em uso no ambiente local.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const EXAMPLE_PATH = resolve(ROOT, ".env.example");
const ENV_PATH = resolve(ROOT, ".env");

/** Chaves cujo valor sempre e regerado, mesmo se preenchido no exemplo. */
const SECRET_KEYS = ["BETTER_AUTH_SECRET", "MEILI_MASTER_KEY"];

const secret = () => randomBytes(32).toString("base64");

async function main() {
  const force = process.argv.includes("--force");

  if (existsSync(ENV_PATH) && !force) {
    console.log(".env ja existe. Use `npm run setup:env -- --force` para recriar.");
    return;
  }

  if (!existsSync(EXAMPLE_PATH)) {
    throw new Error(".env.example nao encontrado na raiz do projeto.");
  }

  const template = await readFile(EXAMPLE_PATH, "utf8");

  const output = template
    .split(/\r?\n/)
    .map((line) => {
      const match = /^([A-Z0-9_]+)=/.exec(line);
      if (!match || !SECRET_KEYS.includes(match[1])) return line;
      return `${match[1]}=${secret()}`;
    })
    .join("\n");

  await writeFile(ENV_PATH, output, { encoding: "utf8", mode: 0o600 });

  console.log(".env criado. Segredos gerados para: " + SECRET_KEYS.join(", "));
  console.log("Lembre-se: o .env esta no .gitignore e nao deve ser versionado.");
}

main().catch((error) => {
  console.error("Falha ao gerar o .env:", error.message);
  process.exitCode = 1;
});
