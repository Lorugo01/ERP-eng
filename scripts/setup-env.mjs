/**
 * Gera backend/.env e frontend/.env a partir dos .env.example, com o mesmo
 * BETTER_AUTH_SECRET nos dois arquivos (sessoes quebram se os valores divergirem).
 *
 * Uso: npm run setup:env
 * Nunca sobrescreve .env existente sem -- --force.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const SECRET_KEYS = ["BETTER_AUTH_SECRET"];

const alvos = [
  {
    example: resolve(ROOT, "backend/.env.example"),
    dest: resolve(ROOT, "backend/.env"),
    rotulo: "backend/.env",
  },
  {
    example: resolve(ROOT, "frontend/.env.example"),
    dest: resolve(ROOT, "frontend/.env"),
    rotulo: "frontend/.env",
  },
];

const secret = () => randomBytes(32).toString("base64");

function aplicarTemplate(template, secrets) {
  return template
    .split(/\r?\n/)
    .map((line) => {
      const match = /^([A-Z0-9_]+)=/.exec(line);
      if (!match || !SECRET_KEYS.includes(match[1])) return line;
      const valor = secrets[match[1]] ?? secret();
      secrets[match[1]] = valor;
      return `${match[1]}=${valor}`;
    })
    .join("\n");
}

async function main() {
  const force = process.argv.includes("--force");
  const secrets = {};

  let criados = 0;
  for (const alvo of alvos) {
    if (!existsSync(alvo.example)) {
      throw new Error(`${alvo.example} nao encontrado.`);
    }
    if (existsSync(alvo.dest) && !force) {
      console.log(`${alvo.rotulo} ja existe. Use \`npm run setup:env -- --force\` para recriar.`);
      continue;
    }

    const template = await readFile(alvo.example, "utf8");
    const output = aplicarTemplate(template, secrets);
    await writeFile(alvo.dest, output, { encoding: "utf8", mode: 0o600 });
    console.log(`${alvo.rotulo} criado.`);
    criados += 1;
  }

  if (criados === 0) {
    return;
  }

  console.log("Segredos alinhados nos dois arquivos. Ajuste DATABASE_URL se o Postgres local nao usar postgres/postgres.");
}

main().catch((error) => {
  console.error("Falha ao gerar o .env:", error.message);
  process.exitCode = 1;
});
