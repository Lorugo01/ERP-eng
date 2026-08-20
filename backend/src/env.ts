import "server-only";

import { z } from "zod";

/**
 * Validacao das variaveis de ambiente do servidor.
 *
 * Falhar aqui, no boot, e melhor do que falhar em runtime no meio de um
 * calculo de orcamento. As mensagens listam apenas o NOME da variavel
 * ausente/invalida — nunca o valor — para nao vazar segredo em log.
 */
const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  DATABASE_URL: z
    .string()
    .min(1, "obrigatoria")
    .refine(
      (value) => value.startsWith("postgres://") || value.startsWith("postgresql://"),
      "deve ser uma connection string PostgreSQL",
    ),

  MEILI_HOST: z.preprocess(
    (value) => (value === "" || value == null ? undefined : value),
    z.url().optional(),
  ),
  MEILI_MASTER_KEY: z.preprocess(
    (value) => (value === "" || value == null ? undefined : value),
    z.string().min(1).optional(),
  ),

  BETTER_AUTH_SECRET: z
    .string()
    .min(32, "precisa de pelo menos 32 caracteres — rode `npm run setup:env`"),
  BETTER_AUTH_URL: z.url().default("http://localhost:3000"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (cached) return cached;

  const parsed = serverEnvSchema.safeParse(process.env);

  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("\n  ");
    throw new Error(
      `Variaveis de ambiente invalidas:\n  ${missing}\n\nCopie o .env.example ou rode \`npm run setup:env\`.`,
    );
  }

  cached = parsed.data;
  return cached;
}
