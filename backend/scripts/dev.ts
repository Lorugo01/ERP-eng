/**
 * Processo de desenvolvimento do dominio: valida o .env e espera o Postgres
 * local ficar acessivel. O HTTP da aplicacao sobe no workspace frontend.
 */
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import { Client } from "pg";

loadEnv({ path: resolve(import.meta.dirname, "../.env"), quiet: true });
loadEnv({ path: resolve(import.meta.dirname, "../../.env"), quiet: true });

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL ausente. Rode `npm run setup:env` na raiz.");
  process.exit(1);
}

async function pingar(): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query("select 1");
  await client.end();
}

async function aguardarPostgres(): Promise<void> {
  for (;;) {
    try {
      await pingar();
      console.log("[backend] PostgreSQL local ok.");
      console.log("[backend] Dominio pronto. Interface em http://localhost:3000");
      return;
    } catch (error) {
      const detalhe = error instanceof Error ? error.message : String(error);
      console.error(`[backend] Aguardando PostgreSQL... ${detalhe}`);
      await new Promise((resolveTimer) => setTimeout(resolveTimer, 2000));
    }
  }
}

await aguardarPostgres();

// Intervalo vivo: o tsx encerra se o script terminar ou se ficar um await eterno.
setInterval(() => undefined, 60_000);
